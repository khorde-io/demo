/**
 * A minimal client for the hub's GraphQL API, with Node built-ins only:
 * queries over HTTP, one subscription over a `graphql-transport-ws` socket,
 * and an access token either given as is or obtained from a Zitadel
 * service-account key (JWT bearer grant). Enough for the load test; the HMI
 * has its own, fuller client in hmi-core.
 */

import { createSign } from "node:crypto";
import { readFile } from "node:fs/promises";

export type TokenSource = () => Promise<string>;

export interface HubClient {
  query<T>(query: string, variables?: Record<string, unknown>): Promise<T>;
  /** Resolves once the hub acknowledged the connection; `onData` gets each result. */
  subscribe<T>(query: string, variables: Record<string, unknown>, onData: (data: T) => void, onError: (err: Error) => void): Promise<() => void>;
}

export function createHubClient({ http, ws, token }: { http: string; ws: string; token: TokenSource }): HubClient {
  return {
    async query<T>(query: string, variables?: Record<string, unknown>) {
      const res = await fetch(http, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await token()}` },
        body: JSON.stringify({ query, variables }),
      });
      const body = (await res.json().catch(() => ({}))) as { data?: T; errors?: { message: string }[] };
      if (body.errors?.length) throw new Error(body.errors.map((e) => e.message).join("\n"));
      if (!res.ok || body.data === undefined) throw new Error(`HTTP ${res.status}`);
      return body.data;
    },

    async subscribe<T>(query: string, variables: Record<string, unknown>, onData: (data: T) => void, onError: (err: Error) => void) {
      // The token first: the socket may open before an await returns, and its handlers must be set by then.
      const params = { token: await token() };
      const socket = new WebSocket(ws, "graphql-transport-ws");
      await new Promise<void>((resolve, reject) => {
        socket.onopen = () => socket.send(JSON.stringify({ type: "connection_init", payload: params }));
        socket.onerror = () => reject(new Error(`Can't connect to ${ws}`));
        socket.onclose = (e) => reject(new Error(`The hub closed the socket: ${e.code} ${e.reason}`));
        socket.onmessage = (e) => {
          const msg = JSON.parse(String(e.data)) as { type: string };
          if (msg.type !== "connection_ack") return;
          socket.send(JSON.stringify({ id: "1", type: "subscribe", payload: { query, variables } }));
          resolve();
        };
      });
      socket.onclose = (e) => onError(new Error(`The hub closed the socket: ${e.code} ${e.reason}`));
      socket.onmessage = (e) => {
        const msg = JSON.parse(String(e.data)) as { type: string; payload?: { data?: T; errors?: { message: string }[] } | { message: string }[] };
        if (msg.type === "ping") socket.send(JSON.stringify({ type: "pong" }));
        else if (msg.type === "next" && msg.payload && !Array.isArray(msg.payload)) {
          if (msg.payload.errors?.length) onError(new Error(msg.payload.errors.map((x) => x.message).join("\n")));
          else if (msg.payload.data) onData(msg.payload.data);
        } else if (msg.type === "error") onError(new Error(JSON.stringify(msg.payload)));
        else if (msg.type === "complete") onError(new Error("The hub ended the subscription"));
      };
      return () => {
        socket.onclose = null;
        socket.close();
      };
    },
  };
}

/** The scopes the SCADA API needs, as the HMI asks for them. */
export const scopes = (projectId: string) => ["openid", "profile", `urn:zitadel:iam:org:project:id:${projectId}:aud`, "urn:zitadel:iam:org:projects:roles"].join(" ");

const b64url = (data: string | Buffer) => Buffer.from(data).toString("base64url");

/**
 * Tokens for a Zitadel service account, from its JSON key (`keyId`, `key`,
 * `userId`), renewed a minute before they expire. The account needs the SCADA
 * roles the test uses: a viewer reads, an alarm-ack role cleans up.
 */
export function serviceAccountTokens(keyFile: string, authority: string, projectId: string): TokenSource {
  let cached: { token: string; until: number } | null = null;
  return async () => {
    if (cached && Date.now() < cached.until) return cached.token;
    const key = JSON.parse(await readFile(keyFile, "utf8")) as { keyId: string; key: string; userId: string };
    const now = Math.floor(Date.now() / 1000);
    const head = b64url(JSON.stringify({ alg: "RS256", kid: key.keyId }));
    const claims = b64url(JSON.stringify({ iss: key.userId, sub: key.userId, aud: authority, iat: now, exp: now + 3600 }));
    const signature = createSign("RSA-SHA256").update(`${head}.${claims}`).sign(key.key).toString("base64url");
    const res = await fetch(`${authority}/oauth/v2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", scope: scopes(projectId), assertion: `${head}.${claims}.${signature}` }),
    });
    const body = (await res.json()) as { access_token?: string; expires_in?: number; error_description?: string };
    if (!body.access_token) throw new Error(`No token from ${authority}: ${body.error_description ?? res.status}`);
    cached = { token: body.access_token, until: Date.now() + ((body.expires_in ?? 3600) - 60) * 1000 };
    return cached.token;
  };
}
