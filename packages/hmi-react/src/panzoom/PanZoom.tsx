/**
 * A frame for a drawing that is larger than the display. Panning is the
 * browser's own scrolling, so a swipe keeps its momentum and a symbol that
 * takes keyboard focus comes into view; pinch, Ctrl and wheel, and the buttons
 * zoom. It opens filling the frame, because a wide drawing shown whole on a
 * phone is too small to read.
 */

import "../alarms/alarms.css";
import "./panzoom.css";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "../context.tsx";

/** Room under the drawing, so its last row can be scrolled clear of the buttons. */
const CONTROLS_HEIGHT = 60;
const MAX_SCALE = 2;
const STEP = 1.5;

export interface Size {
  width: number;
  height: number;
}

/** The scales a drawing can take in a frame: all of it showing, filling the frame, and the largest. */
export function scalesFor(drawing: Size, frame: Size): { whole: number; filled: number; max: number } {
  const x = frame.width / drawing.width;
  const y = frame.height / drawing.height;
  const whole = Math.min(x, y);
  const filled = Math.max(x, y);
  return { whole, filled, max: Math.max(MAX_SCALE, filled) };
}

/** A point of the drawing (as fractions of it) and where in the frame to hold it. */
interface Anchor {
  fx: number;
  fy: number;
  x: number;
  y: number;
}

export interface PanZoomProps {
  /** The drawing's own size; at scale 1 one unit is one pixel. */
  width: number;
  height: number;
  /** The drawing, which has to fill its parent. */
  children: ReactNode;
}

export function PanZoom({ width, height, children }: PanZoomProps) {
  const i18n = useI18n();
  const view = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<Size | null>(null);
  /** The chosen scale; null until there is one, and 0 for the whole drawing at any frame size. */
  const [zoom, setZoom] = useState<number | null>(null);
  const scales = frame && scalesFor({ width, height }, { width: frame.width, height: Math.max(1, frame.height - CONTROLS_HEIGHT) });
  const { whole, max } = scales ?? { whole: 1, max: 1 };
  const scale = scales && Math.min(max, Math.max(whole, zoom ?? scales.filled));

  // What the view is centred on, kept through a rotation; and the point a zoom in progress holds still.
  const centre = useRef({ fx: 0.5, fy: 0.5 });
  const held = useRef<Anchor | null>(null);
  const drawn = useRef({ scale: 1, whole: 1, max: 1 });

  const place = useCallback(() => {
    const v = view.current;
    const c = content.current;
    if (!v || !c) return;
    const a = held.current ?? { ...centre.current, x: v.clientWidth / 2, y: v.clientHeight / 2 };
    held.current = null;
    v.scrollLeft = a.fx * c.offsetWidth - a.x;
    v.scrollTop = a.fy * c.offsetHeight - a.y;
  }, []);

  useLayoutEffect(() => {
    if (scale === null) return;
    drawn.current = { scale, whole, max };
    place();
  }, [scale, whole, max, place]);

  /** The point of the drawing now at (x, y) in the frame. */
  const pointAt = useCallback((x: number, y: number): Anchor | null => {
    const v = view.current?.getBoundingClientRect();
    const c = content.current?.getBoundingClientRect();
    if (!v || !c || !c.width || !c.height) return null;
    return { fx: (v.left + x - c.left) / c.width, fy: (v.top + y - c.top) / c.height, x, y };
  }, []);

  const zoomTo = useCallback(
    (next: number, hold: Anchor | null) => {
      const now = drawn.current;
      const to = Math.min(now.max, Math.max(now.whole, next));
      held.current = hold;
      if (to === now.scale) place();
      else setZoom(to);
    },
    [place],
  );

  const step = (factor: number) => {
    const v = view.current;
    if (v) zoomTo(drawn.current.scale * factor, pointAt(v.clientWidth / 2, v.clientHeight / 2));
  };

  useEffect(() => {
    const v = view.current;
    if (!v || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (v.clientWidth > 0 && v.clientHeight > 0) setFrame({ width: v.clientWidth, height: v.clientHeight });
    });
    ro.observe(v);
    return () => ro.disconnect();
  }, []);

  // Not React props: these have to stop the browser zooming the page, which a passive listener can't.
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    let pinch: { distance: number; scale: number; at: Anchor } | null = null;
    const fingers = (e: TouchEvent) => {
      const [a, b] = [e.touches[0], e.touches[1]];
      if (e.touches.length !== 2 || !a || !b) return null;
      const r = v.getBoundingClientRect();
      return { distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, x: (a.clientX + b.clientX) / 2 - r.left, y: (a.clientY + b.clientY) / 2 - r.top };
    };
    const onTouch = (e: TouchEvent) => {
      const f = fingers(e);
      const at = f && pointAt(f.x, f.y);
      pinch = f && at ? { distance: f.distance, scale: drawn.current.scale, at } : null;
    };
    const onMove = (e: TouchEvent) => {
      const f = fingers(e);
      if (!f || !pinch) return;
      if (e.cancelable) e.preventDefault();
      // The point first pinched follows the fingers, so two fingers also pan.
      zoomTo((pinch.scale * f.distance) / pinch.distance, { ...pinch.at, x: f.x, y: f.y });
    };
    const onWheel = (e: WheelEvent) => {
      // A trackpad pinch arrives as a wheel with Ctrl.
      if (!e.ctrlKey) return;
      e.preventDefault();
      const r = v.getBoundingClientRect();
      zoomTo(drawn.current.scale * Math.exp(-e.deltaY / 200), pointAt(e.clientX - r.left, e.clientY - r.top));
    };
    v.addEventListener("touchstart", onTouch, { passive: true });
    v.addEventListener("touchend", onTouch, { passive: true });
    v.addEventListener("touchcancel", onTouch, { passive: true });
    v.addEventListener("touchmove", onMove, { passive: false });
    v.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      v.removeEventListener("touchstart", onTouch);
      v.removeEventListener("touchend", onTouch);
      v.removeEventListener("touchcancel", onTouch);
      v.removeEventListener("touchmove", onMove);
      v.removeEventListener("wheel", onWheel);
    };
  }, [pointAt, zoomTo]);

  const onScroll = () => {
    const v = view.current;
    const at = v && pointAt(v.clientWidth / 2, v.clientHeight / 2);
    if (at) centre.current = { fx: at.fx, fy: at.fy };
  };

  return (
    <div className="kh-panzoom">
      <div ref={view} className="kh-panzoom-view" onScroll={onScroll}>
        <div className="kh-panzoom-content">
          <div ref={content} className="kh-panzoom-drawing" style={scale === null ? undefined : { width: width * scale, height: height * scale }}>
            {children}
          </div>
        </div>
      </div>
      <div className="kh-panzoom-controls" role="group" aria-label={i18n.t("panZoom.label")}>
        {/* Not `disabled` at the limits: that would drop the keyboard focus. */}
        <button type="button" className="kh-btn" aria-disabled={scale === whole} onClick={() => step(1 / STEP)}>
          <span aria-hidden="true">−</span>
          <span className="kh-sr-only">{i18n.t("panZoom.out")}</span>
        </button>
        <button type="button" className="kh-btn" aria-disabled={scale === max} onClick={() => step(STEP)}>
          <span aria-hidden="true">+</span>
          <span className="kh-sr-only">{i18n.t("panZoom.in")}</span>
        </button>
        <button type="button" className="kh-btn" onClick={() => setZoom(0)}>
          {i18n.t("panZoom.whole")}
        </button>
      </div>
    </div>
  );
}
