import { PanZoom, useCompact, useI18n } from "@khorde/hmi-react";
import { useState } from "react";
import { focusOf } from "../navigation.ts";
import { EquipmentFaceplate } from "../faceplates/EquipmentFaceplate.tsx";
import { BayList } from "../sld/BayList.tsx";
import { SLD_HEIGHT, SLD_WIDTH, SingleLine } from "../sld/SingleLine.tsx";
import { useEquipmentNotes } from "../useEquipmentNotes.ts";

const NOTE_PATTERNS = ["vds.sub.>"];

const VIEWS = ["bays", "drawing"] as const;

/**
 * L2: the single-line on the whole screen, with the faceplate of the selected
 * equipment beside it. On a small display, a list of the bays, with the
 * single-line one tap away to pan and zoom.
 */
export function SubstationScreen({ focus, onFocus }: { focus: string | null; onFocus: (id: string | null) => void }) {
  const i18n = useI18n();
  const compact = useCompact();
  const [view, setView] = useState<(typeof VIEWS)[number]>("bays");
  const f = focus ? focusOf(focus) : null;
  const notes = useEquipmentNotes(NOTE_PATTERNS);
  const drawing = <SingleLine selected={focus} onOpen={onFocus} hasNotes={notes.hasNotes} />;
  return (
    <div className="stage">
      <div className={`stage-drawing${compact ? " stage-drawing--views" : ""}${f ? " stage-drawing--with-panel" : ""}`}>
        {compact ? (
          <>
            <div className="kh-seg stage-views" role="group" aria-label={i18n.t("app.substation.view")}>
              {VIEWS.map((v) => (
                <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
                  {i18n.t(`app.substation.${v}`)}
                </button>
              ))}
            </div>
            {view === "bays" ? (
              <BayList onOpen={onFocus} hasNotes={notes.hasNotes} />
            ) : (
              <PanZoom width={SLD_WIDTH} height={SLD_HEIGHT}>
                {drawing}
              </PanZoom>
            )}
          </>
        ) : (
          drawing
        )}
      </div>
      {f && <EquipmentFaceplate key={focus} focus={f} onClose={() => onFocus(null)} onNotesChange={notes.refresh} />}
    </div>
  );
}
