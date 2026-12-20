"use client";

import React from "react";
import Link from "next/link";
import { Check, Copy, ArrowUpRight } from "lucide-react";

const STEPS = [
  {
    num: "01",
    title: "Install dependencies & build native LVGL binary",
    cmd: "bun install\nmake deps && make -j4",
    note: "Requires Bun (or Node 22+), Git, GNU Make, and a C/C++17 compiler.",
  },
  {
    num: "02",
    title: "Stream the starter interface locally",
    cmd: "bun run start -- examples/ship-it.oui",
    note: "Opens 127.0.0.1:4173 with the native RGB565 framebuffer viewer. No API key required.",
  },
  {
    num: "03",
    title: "Run the interruptible fault-recovery demo",
    cmd: "bun run start -- --fault-demo",
    note: "Drag the slider mid-stream, cut the stream, retry, and verify local edit preservation.",
  },
  {
    num: "04",
    title: "Validate OpenUI Lang from the CLI",
    cmd: "bunx openui-lvgl validate examples/ship-it.oui\nbunx openui-lvgl frame examples/ship-it.oui",
    note: "Validate documents or inspect decoded V1 frames without a native build.",
  },
];

export function QuickstartSection() {
  const [copied, setCopied] = React.useState<string | null>(null);

  const copyCmd = (num: string, cmd: string) => {
    navigator.clipboard.writeText(cmd);
    setCopied(num);
    setTimeout(() => setCopied(null), 1600);
  };

  return (
    <section className="border-b border-[#252525] bg-[#080808] py-20 md:py-28">
      <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 className="text-[clamp(2.5rem,5vw,4.25rem)] font-normal leading-[1.0] tracking-[-0.035em] text-[#EDEDEB]">
              Build something
              <br />
              physical.
            </h2>
            <p className="mt-5 text-base leading-relaxed text-[#A3A3A0]">
              Clone the repository, compile the C++17 LVGL 9.4 renderer, and
              stream your first OpenUI document locally in under two minutes.
            </p>
            <div className="mt-8 flex flex-col gap-2 font-mono text-xs">
              <Link
                href="/docs"
                className="inline-flex items-center gap-1.5 text-[#EDEDEB] hover:text-[#38BDF8]"
              >
                Read C++ SDK & embedding docs
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/examples"
                className="inline-flex items-center gap-1.5 text-[#909090] hover:text-[#EDEDEB]"
              >
                Browse working examples
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="divide-y divide-[#252525] border-y border-[#252525] lg:col-span-8">
            {STEPS.map((step) => (
              <div key={step.num} className="py-6 first:pt-5 last:pb-5">
                <div className="mb-3 flex items-baseline justify-between gap-4">
                  <div className="flex items-baseline gap-4">
                    <span className="font-mono text-xs text-[#909090]">
                      {step.num}
                    </span>
                    <h3 className="text-base font-normal text-[#EDEDEB]">
                      {step.title}
                    </h3>
                  </div>
                  <button
                    onClick={() => copyCmd(step.num, step.cmd)}
                    className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[#909090] hover:text-[#EDEDEB]"
                  >
                    {copied === step.num ? (
                      <>
                        <Check className="h-3 w-3 text-[#38BDF8]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>

                <pre className="overflow-x-auto border border-[#252525] bg-[#111111] px-4 py-3 font-mono text-xs leading-relaxed text-[#EDEDEB]">
                  {step.cmd}
                </pre>
                <p className="mt-2.5 text-xs text-[#909090]">{step.note}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
