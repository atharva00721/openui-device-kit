"use client";

import React from "react";
import Link from "next/link";
import { Check, Copy, RotateCcw, ArrowUpRight, Monitor } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { DeviceScreen } from "@/components/device-screen";

interface ComponentPreviewProps {
  title: string;
  source: string;
  monochrome?: boolean;
  resolution?: string;
}

export function ComponentPreview({
  title,
  source,
  monochrome: defaultMono = false,
}: ComponentPreviewProps) {
  const [copied, setCopied] = React.useState(false);
  const [monochrome, setMonochrome] = React.useState(defaultMono);
  const [editedLevel, setEditedLevel] = React.useState<number | null>(null);
  const [appliedValue, setAppliedValue] = React.useState<number | null>(null);

  const handleCopy = () => {
    navigator.clipboard.writeText(source);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleReset = () => {
    setEditedLevel(null);
    setAppliedValue(null);
  };

  return (
    <div className="my-6 overflow-hidden rounded-[4px] border border-[#252525] bg-[#0B0B0B]">
      <Tabs defaultValue="preview" className="w-full">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#252525] bg-[#111111] px-3 py-2">
          <div className="flex items-center gap-3">
            <TabsList className="h-7 rounded-[2px] border border-[#252525] bg-[#080808] p-0.5">
              <TabsTrigger
                value="preview"
                className="h-6 rounded-[2px] px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#A3A3A0] data-[state=active]:bg-[#EDEDEB] data-[state=active]:text-[#080808]"
              >
                Preview
              </TabsTrigger>
              <TabsTrigger
                value="code"
                className="h-6 rounded-[2px] px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#A3A3A0] data-[state=active]:bg-[#EDEDEB] data-[state=active]:text-[#080808]"
              >
                Code
              </TabsTrigger>
            </TabsList>
            <span className="hidden font-mono text-[11px] text-[#A3A3A0] sm:inline">
              {title}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setMonochrome((m) => !m)}
              className={`inline-flex h-7 items-center gap-1 rounded-[2px] border px-2 font-mono text-[10px] uppercase tracking-[0.06em] transition-colors ${
                monochrome
                  ? "border-[#EDEDEB] bg-[#EDEDEB] text-[#080808]"
                  : "border-[#252525] text-[#A3A3A0] hover:text-[#EDEDEB]"
              }`}
              title="Toggle display resolution profile"
            >
              <Monitor className="h-3 w-3" />
              {monochrome ? "128×64 MONO" : "480×360 RGB565"}
            </button>
            <Button
              size="sm"
              variant="ghost"
              onClick={handleReset}
              className="h-7 px-2 font-mono text-[10px] uppercase text-[#A3A3A0] hover:bg-[#1A1A1A] hover:text-[#EDEDEB]"
              title="Reset preview state"
            >
              <RotateCcw className="h-3 w-3" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={handleCopy}
              className="h-7 px-2 font-mono text-[10px] uppercase text-[#A3A3A0] hover:bg-[#1A1A1A] hover:text-[#EDEDEB]"
              title="Copy OpenUI source"
            >
              {copied ? (
                <Check className="h-3 w-3 text-[#38BDF8]" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
            </Button>
            <Link
              href="/playground"
              className="inline-flex h-7 items-center gap-1 rounded-[2px] border border-[#252525] px-2 font-mono text-[10px] uppercase tracking-[0.06em] text-[#A3A3A0] hover:text-[#EDEDEB]"
            >
              Playground
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        </div>

        <TabsContent value="preview" className="m-0 p-5 sm:p-8">
          <div className="mx-auto max-w-[460px]">
            <DeviceScreen
              source={source}
              phase="ready"
              editedLevel={editedLevel}
              onLevelChange={setEditedLevel}
              onApply={(v) => setAppliedValue(v)}
              appliedValue={appliedValue}
              monochrome={monochrome}
              resolutionLabel={monochrome ? "128×64 MONO" : "480×360"}
            />
          </div>
        </TabsContent>

        <TabsContent value="code" className="m-0 bg-[#080808] p-4">
          <pre className="overflow-x-auto font-mono text-xs leading-[1.7] text-[#E2E2DF]">
            <code>{source}</code>
          </pre>
        </TabsContent>
      </Tabs>
    </div>
  );
}
