/**
 * The menu of the compact shell: the first pages as a bar within thumb reach,
 * and a More panel with the other pages and whatever the footer holds. The
 * panel hides the health of the links, so a line above the bar shows it
 * whenever something is not online.
 */

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useI18n } from "../context.tsx";
import { StatusDot } from "../widgets/widgets.tsx";
import { useHealth, type HealthSources } from "./health.ts";
import type { NavItem } from "./shell.tsx";

export interface BottomNavProps extends HealthSources {
  nav: readonly NavItem[];
  active?: string;
  /** Called on a nav click; without it the items are plain links. */
  onNavigate?: (id: string) => void;
  /** How many pages get a place in the bar; the others go under More. */
  primary?: number;
  /** Shown in the More panel below the pages, usually the `Footer`. */
  children?: ReactNode;
}

export function BottomNav({ nav, active, onNavigate, primary = 4, agents, sites, children }: BottomNavProps) {
  const i18n = useI18n();
  // The page the panel was opened on, so reaching another page any way at all closes it.
  const [openOn, setOpenOn] = useState<{ page: string | undefined } | null>(null);
  const open = openOn !== null && openOn.page === active;
  const close = () => setOpenOn(null);
  const box = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const problems = useHealth({ ...(agents ? { agents } : {}), ...(sites ? { sites } : {}) }).filter((h) => h.status !== "online");
  const rest = nav.slice(primary);
  const inRest = rest.some((item) => item.id === active);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpenOn(null);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const link = (item: NavItem, className: string) => {
    const current = item.id === active;
    const props = { className: `${className}${current ? ` ${className}--active` : ""}`, ...(current ? { "aria-current": "page" as const } : {}) };
    const content = (
      <>
        {item.icon}
        <span>{item.label}</span>
      </>
    );
    const go = () => {
      close();
      onNavigate?.(item.id);
    };
    return onNavigate ? (
      <button key={item.id} type="button" {...props} onClick={go}>
        {content}
      </button>
    ) : (
      <a key={item.id} href={item.href ?? `#${item.id}`} {...props} onClick={go}>
        {content}
      </a>
    );
  };

  return (
    <div
      ref={box}
      className="kh-bottom"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          close();
          more.current?.focus();
        }
      }}
    >
      <div className="kh-bottom-health" role="status">
        {problems.map((h) => (
          <span key={h.id} className="kh-footer-item">
            <StatusDot status={h.status} />
            {h.text}
          </span>
        ))}
      </div>
      <nav aria-label={i18n.t("shell.mainNav")}>
        <div className="kh-bottom-bar">
          {nav.slice(0, primary).map((item) => link(item, "kh-tab"))}
          {(rest.length > 0 || children) && (
            <button
              ref={more}
              type="button"
              className={`kh-tab${inRest ? " kh-tab--active" : ""}`}
              aria-expanded={open}
              aria-controls={open ? panelId : undefined}
              onClick={() => setOpenOn(open ? null : { page: active })}
            >
              <svg width={22} height={22} viewBox="0 0 22 22" aria-hidden="true" fill="currentColor">
                <circle cx={5} cy={11} r={1.8} />
                <circle cx={11} cy={11} r={1.8} />
                <circle cx={17} cy={11} r={1.8} />
              </svg>
              <span>{i18n.t("shell.more")}</span>
            </button>
          )}
        </div>
        {open && (
          <div id={panelId} className="kh-more" role="group" aria-label={i18n.t("shell.more")}>
            {rest.length > 0 && <div className="kh-more-pages">{rest.map((item) => link(item, "kh-more-item"))}</div>}
            {children}
          </div>
        )}
      </nav>
    </div>
  );
}
