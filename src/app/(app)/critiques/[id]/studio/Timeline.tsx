"use client";

import { useT } from "@/lib/i18n/client";
import { useRef, useState } from "react";
import {
  TAG_COLORS,
  UNTAGGED_COLOR,
  assignLanes,
  formatMs,
  formatRange,
  isPoint,
  type Segment,
} from "@/lib/segments";

const LANE_PX = 22;

type Drag =
  | { kind: "create"; startMs: number; nowMs: number }
  | { kind: "in" | "out"; id: string };

// Click: jump there. Drag on empty space: new segment. Drag a bar's edge:
// resize it. Click a bar: select it.
export function Timeline({
  segments,
  durationMs,
  nowMs,
  pendingInMs,
  selectedId,
  readOnly,
  onSeek,
  onSelect,
  onCreate,
  onResize,
}: {
  segments: Segment[];
  durationMs: number;
  nowMs: number;
  pendingInMs: number | null;
  selectedId: string | null;
  readOnly: boolean;
  onSeek: (ms: number) => void;
  onSelect: (id: string) => void;
  onCreate: (inMs: number, outMs: number) => void;
  onResize: (id: string, edge: "in" | "out", ms: number) => void;
}) {
  const t = useT();
  const track = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const { lanes, count } = assignLanes(segments);
  const pct = (ms: number) => (durationMs ? (ms / durationMs) * 100 : 0);

  const msAt = (clientX: number) => {
    const box = track.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - box.left) / box.width)) * durationMs;
  };

  function down(e: React.PointerEvent) {
    if (!durationMs) return;
    const target = e.target as HTMLElement;
    const edge = target.dataset.edge as "in" | "out" | undefined;
    const id = target.closest<HTMLElement>("[data-segment]")?.dataset.segment;
    track.current!.setPointerCapture(e.pointerId);
    if (id && edge && !readOnly) setDrag({ kind: edge, id });
    else if (id) onSelect(id);
    else {
      const ms = msAt(e.clientX);
      setDrag({ kind: "create", startMs: ms, nowMs: ms });
    }
  }

  function move(e: React.PointerEvent) {
    if (!drag) return;
    const ms = msAt(e.clientX);
    if (drag.kind === "create") setDrag({ ...drag, nowMs: ms });
    else onResize(drag.id, drag.kind, ms);
  }

  function up(e: React.PointerEvent) {
    if (drag?.kind === "create") {
      const ms = msAt(e.clientX);
      // A short drag is a click: jump there.
      if (readOnly || Math.abs(ms - drag.startMs) < 300) onSeek(ms);
      else onCreate(drag.startMs, ms);
    }
    setDrag(null);
  }

  return (
    <div className="select-none">
      <div
        ref={track}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        className="relative cursor-crosshair rounded-md border border-zinc-300 bg-zinc-50"
        style={{ height: count * LANE_PX + 16 }}
        aria-label={t("Segment timeline")}
      >
        {segments.map((s) => {
          const color = s.tag ? TAG_COLORS[s.tag] : UNTAGGED_COLOR;
          const selected = s.id === selectedId;
          const top = 8 + (lanes.get(s.id) ?? 0) * LANE_PX;
          return isPoint(s) ? (
            <div
              key={s.id}
              data-segment={s.id}
              title={formatMs(s.inMs)}
              className={`absolute w-3 -translate-x-1/2 cursor-pointer rounded-sm ${selected ? "ring-2 ring-black" : ""}`}
              style={{ left: `${pct(s.inMs)}%`, top, height: LANE_PX - 4, background: color }}
            />
          ) : (
            <div
              key={s.id}
              data-segment={s.id}
              title={formatRange(s)}
              className={`absolute cursor-pointer rounded-sm opacity-90 ${selected ? "ring-2 ring-black" : ""}`}
              style={{
                left: `${pct(s.inMs)}%`,
                width: `max(${pct(s.outMs - s.inMs)}%, 4px)`,
                top,
                height: LANE_PX - 4,
                background: color,
              }}
            >
              {selected && !readOnly && (
                <>
                  <span data-edge="in" className="absolute inset-y-0 left-0 w-2 cursor-ew-resize bg-black/40" />
                  <span data-edge="out" className="absolute inset-y-0 right-0 w-2 cursor-ew-resize bg-black/40" />
                </>
              )}
            </div>
          );
        })}
        {drag?.kind === "create" && (
          <div
            className="absolute inset-y-1 rounded-sm bg-zinc-900/20"
            style={{
              left: `${pct(Math.min(drag.startMs, drag.nowMs))}%`,
              width: `${pct(Math.abs(drag.nowMs - drag.startMs))}%`,
            }}
          />
        )}
        {pendingInMs !== null && (
          <div
            className="absolute inset-y-0 border-l-2 border-dashed border-emerald-600"
            style={{ left: `${pct(pendingInMs)}%` }}
            title={t("Start marked (press O to end)")}
          />
        )}
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-red-600" style={{ left: `${pct(nowMs)}%` }} />
      </div>
      <div className="mt-1 flex justify-between font-mono text-xs text-zinc-500">
        <span>0:00</span>
        <span>{formatMs(durationMs)}</span>
      </div>
    </div>
  );
}
