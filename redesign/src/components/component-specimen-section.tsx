"use client";

import React from "react";
import { DeviceScreen } from "@/components/device-screen";
import { COMPONENT_SPECIMENS } from "@/lib/examples-data";

export function ComponentSpecimenSection() {
  const [monochrome, setMonochrome] = React.useState(false);

  return (
    <section className="border-b border-[#252525] bg-[#0B0B0B] py-16 md:py-24">
      <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
        <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <h2 className="text-[clamp(2.5rem,5.2vw,4.5rem)] font-normal leading-[0.98] tracking-[-0.035em] text-[#EDEDEB]">
            Bounded native
            <br />
            primitives.
          </h2>

          <button
            onClick={() => setMonochrome((m) => !m)}
            className={`w-fit rounded-[2px] border px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors ${
              monochrome
                ? "border-[#EDEDEB] bg-[#EDEDEB] text-[#080808]"
                : "border-[#2A2A2A] text-[#A3A3A0] hover:text-[#EDEDEB]"
            }`}
          >
            {monochrome ? "Display: 1-Bit Monochrome" : "Display: RGB565"}
          </button>
        </div>

        {/* Technical Specimen Sheet Grid — Hairline Divided, Zero Decorative Cards */}
        <div className="grid grid-cols-1 border-t border-l border-[#252525] md:grid-cols-2 lg:grid-cols-3">
          {COMPONENT_SPECIMENS.map((spec, idx) => (
            <div
              key={spec.id}
              className={`flex flex-col justify-between border-r border-b border-[#252525] p-6 ${
                idx === 0 ? "lg:col-span-2" : ""
              }`}
            >
              <div className="mb-5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-mono text-[11px] text-[#70706D]">
                    0{idx + 1} / {spec.primitives}
                  </span>
                </div>
                <h3 className="mt-2 text-xl font-normal tracking-[-0.02em] text-[#EDEDEB]">
                  {spec.name}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#A3A3A0]">
                  {spec.note}
                </p>
              </div>

              <DeviceScreen
                source={spec.source}
                phase="ready"
                compact
                monochrome={monochrome}
                resolutionLabel={monochrome ? "240×180 MONO" : "480×360"}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
