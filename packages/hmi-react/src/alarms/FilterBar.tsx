/**
 * The bar of filters above a list. Where the bar is narrow the filters fold
 * behind one button, which says how many are narrowing the list: a hidden
 * filter must never pass for "nothing there".
 */

import "./alarms.css";
import { useId, useState, type ReactNode } from "react";
import { useI18n } from "../context.tsx";

export interface FilterBarProps {
  /** Always shown, in front. */
  title?: ReactNode;
  /** How many filters leave something out right now. */
  active: number;
  /** The filters. */
  children: ReactNode;
  /** Always shown, after the filters. */
  actions?: ReactNode;
}

export function FilterBar({ title, active, children, actions }: FilterBarProps) {
  const i18n = useI18n();
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <div className="kh-filters">
      <div className="kh-alarms-bar">
        {title}
        <button type="button" className="kh-btn kh-filters-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
          {active > 0 ? i18n.t("filterBar.toggleActive", { count: active }) : i18n.t("filterBar.toggle")}
        </button>
        <div id={id} className={`kh-filters-set${open ? " kh-filters-set--open" : ""}`}>
          {children}
        </div>
        {actions}
      </div>
    </div>
  );
}
