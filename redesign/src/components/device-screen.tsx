"use client";

import React from "react";
import { parseOpenUI, type OpenUINode } from "@/lib/openui";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

export type StreamPhase = "idle" | "streaming" | "interrupted" | "ready";

interface DeviceScreenProps {
  source: string;
  phase?: StreamPhase;
  editedLevel?: number | null;
  onLevelChange?: (value: number) => void;
  onApply?: (value: number) => void;
  appliedValue?: number | null;
  monochrome?: boolean;
  compact?: boolean;
  embedded?: boolean;
  resolutionLabel?: string;
}

export function DeviceScreen({
  source,
  phase = "ready",
  editedLevel = null,
  onLevelChange,
  onApply,
  appliedValue = null,
  monochrome = false,
  compact = false,
  embedded = false,
  resolutionLabel = "480×360",
}: DeviceScreenProps) {
  const parsed = React.useMemo(() => parseOpenUI(source), [source]);

  const canApply = phase === "ready";
  const accentText = monochrome ? "text-[#EDEDEB]" : "text-[#38BDF8]";
  const accentBg = monochrome ? "bg-[#EDEDEB]" : "bg-[#38BDF8]";

  function renderNode(node: OpenUINode, key: string): React.ReactNode {
    switch (node.type) {
      case "Panel":
        return (
          <div key={key} className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between border-b border-[#252525] pb-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#EDEDEB]">
                {node.title}
              </span>
              <span className="font-mono text-[9px] text-[#909090]">
                {resolutionLabel}
              </span>
            </div>
            <div className="flex flex-col gap-2">
              {node.children.map((c, i) => renderNode(c, `${key}-${i}`))}
            </div>
          </div>
        );

      case "Stack":
        return (
          <div key={key} className="flex flex-col gap-2">
            {node.title && (
              <div className="flex items-center justify-between border-b border-[#252525] pb-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#EDEDEB]">
                  {node.title}
                </span>
                <span className="font-mono text-[9px] text-[#909090]">
                  {resolutionLabel}
                </span>
              </div>
            )}
            <div
              className={
                node.direction === "row"
                  ? "grid grid-cols-2 gap-2"
                  : "flex flex-col gap-2"
              }
            >
              {node.children.map((c, i) => renderNode(c, `${key}-${i}`))}
            </div>
          </div>
        );

      case "Card":
        return (
          <div
            key={key}
            className={`rounded-[3px] p-2.5 ${
              node.variant === "clear"
                ? "border-b border-[#252525] px-1 py-1"
                : node.variant === "card"
                  ? "border border-[#252525] bg-[#141414]"
                  : "border border-[#252525] bg-[#0D0D0D]"
            }`}
          >
            <div
              className={
                node.direction === "row"
                  ? "flex flex-wrap items-center justify-between gap-2"
                  : "flex flex-col gap-2"
              }
            >
              {node.children.map((c, i) => renderNode(c, `${key}-${i}`))}
            </div>
          </div>
        );

      case "CardHeader":
        return (
          <div
            key={key}
            className="font-sans text-sm font-medium tracking-[-0.01em] text-[#EDEDEB]"
          >
            {node.title}
          </div>
        );

      case "Text":
      case "TextContent":
        return (
          <span
            key={key}
            className={`font-mono ${
              node.style === "small-heavy"
                ? "text-[9px] font-medium uppercase tracking-[0.1em] text-[#909090]"
                : node.style === "small"
                  ? "text-[10px] text-[#909090]"
                  : "text-[11px] text-[#EDEDEB]"
            }`}
          >
            {node.text}
          </span>
        );

      case "Stat":
      case "Metric":
        return (
          <div key={key} className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#909090]">
              {node.label}
            </span>
            <span
              className={`font-mono text-base font-medium tabular-nums ${accentText}`}
            >
              {node.value}
            </span>
          </div>
        );

      case "Readout":
        return (
          <div key={key} className="flex flex-col gap-0.5">
            <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-[#909090]">
              {node.label}
            </span>
            <div className="flex items-baseline gap-1 font-mono tabular-nums">
              <span className="text-lg font-medium leading-none text-[#EDEDEB]">
                {node.value}
              </span>
              {node.unit && (
                <span className="text-[10px] text-[#909090]">{node.unit}</span>
              )}
            </div>
          </div>
        );

      case "History": {
        const max = Math.max(60, ...node.samples);
        return (
          <div key={key} className="flex flex-col gap-1.5">
            <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-[#909090]">
              {node.label}
            </span>
            <div className="flex h-16 items-end gap-1.5 rounded-[2px] border border-[#222222] bg-[#080808] p-2">
              {node.samples.map((v, idx) => (
                <div
                  key={idx}
                  className={`flex-1 rounded-[1px] transition-all duration-300 ${
                    idx === node.samples.length - 1
                      ? accentBg
                      : "bg-[#EDEDEB]/40"
                  }`}
                  style={{ height: `${Math.max(12, Math.min(100, (v / max) * 100))}%` }}
                />
              ))}
            </div>
          </div>
        );
      }

      case "Divider":
        return <Separator key={key} className="my-0.5 bg-[#252525]" />;

      case "Badge": {
        const toneClass = monochrome
          ? "border-[#EDEDEB]/40 text-[#EDEDEB] bg-transparent"
          : node.tone === "success"
            ? "border-[#38BDF8]/40 text-[#38BDF8] bg-[#38BDF8]/10"
            : node.tone === "warning"
              ? "border-amber-400/40 text-amber-300 bg-amber-400/10"
              : node.tone === "danger"
                ? "border-red-400/40 text-red-300 bg-red-400/10"
                : "border-[#333333] text-[#EDEDEB] bg-[#161616]";
        return (
          <Badge
            key={key}
            variant="outline"
            className={`w-fit rounded-[2px] font-mono text-[9px] uppercase tracking-[0.08em] ${toneClass}`}
          >
            {node.label}
          </Badge>
        );
      }

      case "Progress": {
        const pct = Math.min(100, Math.max(0, (node.value / node.max) * 100));
        return (
          <div key={key} className="flex flex-col gap-1">
            <div className="flex justify-between font-mono text-[9px] uppercase tracking-[0.08em] text-[#909090]">
              <span>{node.label}</span>
              <span className="tabular-nums text-[#EDEDEB]">
                {node.value}/{node.max}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-[1px] bg-[#1E1E1E]">
              <div
                className={`h-full transition-all duration-300 ${accentBg}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      }

      case "Level": {
        const currentVal = editedLevel !== null ? editedLevel : node.value;
        return (
          <div key={key} className="flex w-full flex-col gap-1.5">
            <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.08em]">
              <span className="text-[#909090]">{node.label}</span>
              <span className={`tabular-nums font-medium ${accentText}`}>
                {currentVal}%
                {editedLevel !== null && editedLevel !== node.value && (
                  <span className="ml-1.5 text-[#909090]">(LOCAL EDIT)</span>
                )}
              </span>
            </div>
            <Slider
              value={[currentVal]}
              min={0}
              max={100}
              step={1}
              onValueChange={(vals) => {
                const v = Array.isArray(vals) ? vals[0] : vals;
                if (typeof v === "number") onLevelChange?.(v);
              }}
              className="w-full"
            />
          </div>
        );
      }

      case "Apply": {
        const val = editedLevel !== null ? editedLevel : 42;
        return (
          <div key={key} className="flex items-center justify-between gap-2 pt-0.5">
            <Button
              size="sm"
              disabled={!canApply}
              onClick={() => onApply?.(val)}
              className={`h-7 rounded-[2px] px-3 font-mono text-[10px] uppercase tracking-[0.08em] ${
                canApply
                  ? monochrome
                    ? "bg-[#EDEDEB] text-[#080808] hover:bg-[#EDEDEB]/90"
                    : "bg-[#38BDF8] text-[#080808] hover:bg-[#38BDF8]/90"
                  : "bg-[#1A1A1A] text-[#666666]"
              }`}
            >
              {canApply ? node.label : `${node.label} (LOCKED)`}
            </Button>
            {appliedValue !== null && (
              <span className={`font-mono text-[10px] ${accentText}`}>
                APPLIED {appliedValue}
              </span>
            )}
          </div>
        );
      }

      case "Button": {
        const val = editedLevel !== null ? editedLevel : 40;
        const enabled = node.hasAction && canApply;
        return (
          <Button
            key={key}
            size="sm"
            disabled={!enabled}
            onClick={() => enabled && onApply?.(val)}
            variant={enabled ? "default" : "outline"}
            className={`h-7 w-fit rounded-[2px] px-3 font-mono text-[10px] uppercase tracking-[0.08em] ${
              enabled
                ? monochrome
                  ? "bg-[#EDEDEB] text-[#080808]"
                  : "bg-[#38BDF8] text-[#080808]"
                : "border-[#252525] bg-transparent text-[#666666]"
            }`}
          >
            {node.label}
          </Button>
        );
      }

      case "Table": {
        const rowCount = node.cols[0]?.values.length ?? 0;
        return (
          <div key={key} className="flex flex-col gap-1">
            <div className="grid grid-cols-2 border-b border-[#252525] pb-1 font-mono text-[9px] uppercase tracking-[0.1em] text-[#909090]">
              {node.cols.map((col, i) => (
                <span key={i}>{col.label}</span>
              ))}
            </div>
            {Array.from({ length: rowCount }).map((_, r) => (
              <div
                key={r}
                className="grid grid-cols-2 border-b border-[#1A1A1A] py-1 font-mono text-[11px] text-[#EDEDEB]"
              >
                {node.cols.map((col, c) => (
                  <span key={c}>{col.values[r] ?? ""}</span>
                ))}
              </div>
            ))}
          </div>
        );
      }

      default:
        return null;
    }
  }

  return (
    <div
      className={`device-scanlines relative flex flex-col justify-between overflow-hidden ${
        embedded
          ? "h-full w-full rounded-[2px] bg-[#07090B]/95 p-2.5 sm:p-3"
          : `rounded-[3px] border border-[#252525] bg-[#0A0A0A] ${
              compact ? "p-3" : "p-4"
            }`
      } ${monochrome ? "grayscale contrast-125" : ""}`}
    >
      <div className={embedded ? "flex-1 overflow-hidden" : "min-h-[160px]"}>
        {parsed.root ? (
          renderNode(parsed.root, "root")
        ) : (
          <div className="flex h-[160px] items-center justify-center font-mono text-[11px] text-[#909090]">
            {parsed.error}
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-[#1E1E1E] pt-2 font-mono text-[9px] uppercase tracking-[0.1em] text-[#909090]">
        <span className="flex items-center gap-1.5">
          <span
            className={`inline-block h-1.5 w-1.5 rounded-full ${
              phase === "ready"
                ? monochrome
                  ? "bg-[#EDEDEB]"
                  : "bg-[#38BDF8]"
                : phase === "interrupted"
                  ? "bg-red-400"
                  : "bg-amber-300 animate-pulse"
            }`}
          />
          {phase === "ready"
            ? "FRAME READY"
            : phase === "interrupted"
              ? "STREAM CUT · APPLY LOCKED"
              : "STREAMING"}
        </span>
        <span>SIMULATED PREVIEW</span>
      </div>
    </div>
  );
}
