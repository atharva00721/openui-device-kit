"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Play, Scissors, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeviceScreen, type StreamPhase } from "@/components/device-screen";
import { HERO_RECOVERY_PROGRAM, HERO_RECOVERY_RETRY } from "@/lib/examples-data";

export function HeroSection() {
  const [phase, setPhase] = React.useState<StreamPhase>("ready");
  const [visibleLines, setVisibleLines] = React.useState(5);
  const [isRetry, setIsRetry] = React.useState(false);
  const [editedLevel, setEditedLevel] = React.useState<number | null>(null);
  const [appliedValue, setAppliedValue] = React.useState<number | null>(null);

  const activeProgram = isRetry ? HERO_RECOVERY_RETRY : HERO_RECOVERY_PROGRAM;
  const lines = activeProgram.split("\n");
  const currentSource = lines.slice(0, visibleLines).join("\n");

  const timerRef = React.useRef<ReturnType<typeof setInterval> | null>(null);

  const clearStream = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  React.useEffect(() => clearStream, []);

  const startStream = (retry: boolean) => {
    clearStream();
    setIsRetry(retry);
    setAppliedValue(null);
    if (!retry) setEditedLevel(null);
    setPhase("streaming");
    setVisibleLines(1);

    let step = 1;
    timerRef.current = setInterval(() => {
      step += 1;
      setVisibleLines(step);
      if (step >= 5) {
        clearStream();
        setPhase("ready");
      }
    }, 420);
  };

  const cutStream = () => {
    clearStream();
    setVisibleLines((prev) => Math.min(prev, 3));
    setPhase("interrupted");
  };

  return (
    <section className="relative overflow-hidden border-b border-[#252525] bg-[#080808]">
      <div className="mx-auto max-w-[1440px] px-5 pt-10 pb-12 sm:px-8 md:pt-14 md:pb-16">
        {/* Asymmetric Headline + CTA Header */}
        <div className="relative z-20 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <h1 className="text-[clamp(3.5rem,8.5vw,7.5rem)] font-normal leading-[0.89] tracking-[-0.045em] text-[#EDEDEB]">
              Generative UI
              <br />
              for real devices.
            </h1>
          </div>

          <div className="flex flex-col items-start gap-5 lg:col-span-4 lg:pb-2">
            <p className="text-base leading-relaxed text-[#B5B5B0]">
              Render OpenUI interfaces natively on embedded displays. Stream,
              interact and recover — beyond the browser.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/playground"
                className="inline-flex h-11 items-center justify-center rounded-[2px] bg-[#EDEDEB] px-6 text-xs font-medium tracking-[0.02em] text-[#080808] transition-colors hover:bg-[#EDEDEB]/90"
              >
                Try the playground
                <ArrowRight className="ml-2 h-3.5 w-3.5" />
              </Link>
              <a
                href="https://github.com/atharva00721/OpenUI-Device-Kit"
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 items-center justify-center rounded-[2px] border border-[#2A2A2A] bg-transparent px-6 text-xs font-medium text-[#EDEDEB] transition-colors hover:bg-[#141414]"
              >
                View source
              </a>
            </div>
          </div>
        </div>

        {/* Oversized Asymmetric Hardware Composition */}
        <div className="relative -mx-5 mt-2 sm:-mx-8 md:-mt-10 lg:-mx-14">
          <div className="relative mx-auto w-full max-w-[1560px]">
            <div className="relative aspect-[16/9] w-full scale-[1.08] md:scale-[1.12]">
              <Image
                src="/images/hero-device.jpg"
                alt="Matte black and frosted translucent embedded computing module with exposed radiographic circuit board, amber flex ribbon cable, and recessed display bay"
                fill
                priority
                className="hardware-blend object-contain brightness-110 contrast-110"
              />

              {/* Live HTML Display Pixel-Locked Inside the Hardware Screen Bezel */}
              <div className="hidden md:block absolute left-[53.6%] top-[27.2%] h-[32.8%] w-[26.8%] overflow-hidden rounded-[2px] shadow-[inset_0_0_20px_rgba(0,0,0,0.95)]">
                <div className="h-full w-full">
                  <DeviceScreen
                    source={currentSource}
                    phase={phase}
                    editedLevel={editedLevel}
                    onLevelChange={setEditedLevel}
                    onApply={(v) => setAppliedValue(v)}
                    appliedValue={appliedValue}
                    embedded
                  />
                </div>
              </div>
            </div>

            {/* Mobile fallback for live display */}
            <div className="mt-6 px-5 md:hidden">
              <DeviceScreen
                source={currentSource}
                phase={phase}
                editedLevel={editedLevel}
                onLevelChange={setEditedLevel}
                onApply={(v) => setAppliedValue(v)}
                appliedValue={appliedValue}
              />
            </div>
          </div>
        </div>

        {/* Minimal Exposed Code Stream + Recovery Controls */}
        <div className="relative z-20 mt-4 grid grid-cols-1 gap-6 border-t border-[#252525] pt-6 lg:grid-cols-12 lg:items-center">
          <div className="min-w-0 lg:col-span-7">
            <pre className="overflow-x-auto font-mono text-xs leading-[1.7] text-[#DCDCD8]">
              {lines.map((line, i) => {
                const arrived = i < visibleLines;
                return (
                  <div
                    key={i}
                    className={arrived ? "opacity-100" : "opacity-25"}
                  >
                    <span className="mr-4 select-none text-[#555555]">
                      0{i + 1}
                    </span>
                    {line}
                  </div>
                );
              })}
            </pre>
          </div>

          <div className="flex flex-col gap-3 lg:col-span-5 lg:items-end">
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => startStream(false)}
                className="h-9 rounded-[2px] border-[#2A2A2A] bg-transparent px-3.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[#EDEDEB] hover:bg-[#141414]"
              >
                <Play className="mr-1.5 h-3 w-3" />
                Stream
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={phase !== "streaming"}
                onClick={cutStream}
                className="h-9 rounded-[2px] border-[#2A2A2A] bg-transparent px-3.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[#EDEDEB] hover:bg-[#141414] disabled:opacity-35"
              >
                <Scissors className="mr-1.5 h-3 w-3" />
                Cut
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => startStream(true)}
                className="h-9 rounded-[2px] border-[#2A2A2A] bg-transparent px-3.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[#38BDF8] hover:bg-[#141414]"
              >
                <RotateCcw className="mr-1.5 h-3 w-3" />
                Retry (15% default)
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] uppercase tracking-[0.12em] text-[#80807D]">
              <span className={phase === "streaming" ? "text-[#38BDF8]" : ""}>
                Streaming
              </span>
              <span className="text-[#333333]">→</span>
              <span className={phase === "interrupted" ? "text-red-400" : ""}>
                Interrupted
              </span>
              <span className="text-[#333333]">→</span>
              <span
                className={
                  phase === "ready" && isRetry ? "text-[#38BDF8]" : ""
                }
              >
                Recovered
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
