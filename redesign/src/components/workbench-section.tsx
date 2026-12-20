"use client";

import React from "react";
import { Play, Scissors, RotateCcw, Monitor } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DeviceScreen, type StreamPhase } from "@/components/device-screen";
import {
  EXAMPLES,
  HERO_RECOVERY_PROGRAM,
  SHIP_IT_PROGRAM,
} from "@/lib/examples-data";

const PRESETS = [
  { id: "airflow", label: "Airflow Recovery", source: HERO_RECOVERY_PROGRAM },
  { id: "ship-it", label: "Ship It (Starter)", source: SHIP_IT_PROGRAM },
  { id: "pump-bench", label: "Pump Bench", source: EXAMPLES[0].source },
  { id: "spectre-desk", label: "Spectre Desk", source: EXAMPLES[1].source },
  { id: "departures", label: "Departures", source: EXAMPLES[2].source },
];

export function WorkbenchSection({ standalone = false }: { standalone?: boolean }) {
  const [source, setSource] = React.useState(PRESETS[0].source);
  const [activePreset, setActivePreset] = React.useState(PRESETS[0].id);
  const [phase, setPhase] = React.useState<StreamPhase>("ready");
  const [streamedSource, setStreamedSource] = React.useState(PRESETS[0].source);
  const [editedLevel, setEditedLevel] = React.useState<number | null>(null);
  const [appliedValue, setAppliedValue] = React.useState<number | null>(null);
  const [monochrome, setMonochrome] = React.useState(false);

  const timerRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const clearTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  React.useEffect(() => clearTimer, []);

  const runStream = (doc: string, preserveEdit: boolean) => {
    clearTimer();
    const lines = doc.trim().split("\n");
    setAppliedValue(null);
    if (!preserveEdit) setEditedLevel(null);
    setPhase("streaming");
    setStreamedSource(lines[0] ?? "");

    let idx = 1;
    timerRef.current = setInterval(() => {
      idx += 1;
      setStreamedSource(lines.slice(0, idx).join("\n"));
      if (idx >= lines.length) {
        clearTimer();
        setPhase("ready");
      }
    }, 220);
  };

  const selectPreset = (id: string) => {
    const found = PRESETS.find((p) => p.id === id);
    if (!found) return;
    setActivePreset(id);
    setSource(found.source);
    runStream(found.source, false);
  };

  const handleCut = () => {
    clearTimer();
    setPhase("interrupted");
  };

  return (
    <section
      className={
        standalone
          ? "bg-[#080808] py-12"
          : "border-b border-[#252525] bg-[#080808] py-20 md:py-28"
      }
    >
      <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
        {!standalone && (
          <div className="mb-12 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <h2 className="text-[clamp(2.5rem,5vw,4.5rem)] font-normal leading-[1.0] tracking-[-0.035em] text-[#EDEDEB]">
                Edit source.
                <br />
                Stream frames.
              </h2>
            </div>
            <p className="text-base leading-relaxed text-[#A3A3A0] lg:col-span-5">
              Write bounded OpenUI Lang on the left and stream it into the
              simulated device display on the right. Drag a slider mid-stream,
              cut the connection, and retry to see local edit preservation.
            </p>
          </div>
        )}

        {/* Preset & Display Bar */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border border-[#252525] bg-[#111111] px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                onClick={() => selectPreset(p.id)}
                className={`rounded-[2px] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors ${
                  activePreset === p.id
                    ? "bg-[#EDEDEB] text-[#080808]"
                    : "text-[#909090] hover:bg-[#1B1B1B] hover:text-[#EDEDEB]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setMonochrome((m) => !m)}
            className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors ${
              monochrome
                ? "border-[#EDEDEB] bg-[#EDEDEB] text-[#080808]"
                : "border-[#252525] text-[#909090] hover:text-[#EDEDEB]"
            }`}
          >
            <Monitor className="h-3 w-3" />
            {monochrome ? "Monochrome 1-bit" : "480×360 RGB565"}
          </button>
        </div>

        {/* Split Workbench */}
        <div className="grid grid-cols-1 border border-[#252525] bg-[#0B0B0B] lg:grid-cols-12">
          {/* Source Input */}
          <div className="flex flex-col border-b border-[#252525] p-5 lg:col-span-6 lg:border-r lg:border-b-0">
            <div className="mb-3 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-[#909090]">
              <span>OPENUI LANG SOURCE</span>
              <span>MAX 8,192 CHARS</span>
            </div>
            <Textarea
              value={source}
              onChange={(e) => setSource(e.target.value)}
              spellCheck={false}
              className="min-h-[260px] flex-1 resize-none rounded-[2px] border-[#252525] bg-[#080808] p-4 font-mono text-xs leading-relaxed text-[#EDEDEB] focus-visible:ring-[#38BDF8]"
            />
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                onClick={() => runStream(source, false)}
                className="h-8 rounded-[2px] bg-[#EDEDEB] px-3.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#080808] hover:bg-[#EDEDEB]/90"
              >
                <Play className="mr-1.5 h-3 w-3" />
                Stream to device
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={phase !== "streaming"}
                onClick={handleCut}
                className="h-8 rounded-[2px] border-[#252525] bg-transparent font-mono text-[10px] uppercase tracking-[0.08em] text-[#EDEDEB] hover:bg-[#141414]"
              >
                <Scissors className="mr-1.5 h-3 w-3" />
                Cut stream
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => runStream(source, true)}
                className="h-8 rounded-[2px] border-[#252525] bg-transparent font-mono text-[10px] uppercase tracking-[0.08em] text-[#38BDF8] hover:bg-[#141414]"
              >
                <RotateCcw className="mr-1.5 h-3 w-3" />
                Retry (keep edit)
              </Button>
            </div>
          </div>

          {/* Device Frame */}
          <div className="flex flex-col justify-between bg-[#0E0E0E] p-5 lg:col-span-6">
            <div className="mb-3 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-[#909090]">
              <span>DEVICE FRAMEBUFFER PREVIEW</span>
              <span>{monochrome ? "240×180 MONO" : "480×360 RGB565"}</span>
            </div>

            <div className="rounded-[4px] border border-[#2A2A2A] bg-[#060606] p-4">
              <DeviceScreen
                source={streamedSource}
                phase={phase}
                editedLevel={editedLevel}
                onLevelChange={setEditedLevel}
                onApply={(v) => setAppliedValue(v)}
                appliedValue={appliedValue}
                monochrome={monochrome}
                resolutionLabel={monochrome ? "240×180" : "480×360"}
              />
            </div>

            <p className="mt-4 font-mono text-[10px] leading-relaxed text-[#707070]">
              Prototype note: this standalone preview parses the same bounded
              OpenUI Lang subset in TypeScript and is structured to mount the
              native C++17 LVGL 9.4 WASM bridge (`panel()`).
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
