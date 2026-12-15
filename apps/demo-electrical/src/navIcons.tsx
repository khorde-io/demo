/** Line icons for the menu bar on small displays. Decorative: the label beside each one names the page. */

import type { ReactNode } from "react";
import type { PageId } from "./navigation.ts";

const PATHS: Partial<Record<PageId, string>> = {
  overview: "M3 3h7v9H3zM12 3h7v5h-7zM12 10h7v9h-7zM3 14h7v5H3z",
  substation: "M3 5h16M7 5v3M4 8h6v6H4zM7 14v5M15 5v3M12 8h6v6h-6zM15 14v5",
  windfarm: "M11 10v10M11 9V2M11 9l6 4M11 9l-6 4",
  alarms: "M11 3L20 19H2zM11 9v5M11 16v1",
  events: "M4 5h2M4 11h2M4 17h2M9 5h9M9 11h9M9 17h9",
  trends: "M3 3v16h16M6 14l4-5 3 3 5-7",
  comms: "M11 14v6M7 16a5.5 5.5 0 1 1 8 0M4 18a9.5 9.5 0 1 1 14 0",
};

export function navIcon(page: PageId): ReactNode {
  const d = PATHS[page];
  return d ? (
    <svg width={22} height={22} viewBox="0 0 22 22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  ) : null;
}
