"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { DeviceScreen } from "@/components/device-screen";
import { EXAMPLES } from "@/lib/examples-data";

const EXHIBITION_IMAGES: Record<string, string> = {
  "pump-bench": "/images/example-pump-bench.jpg",
  "spectre-desk": "/images/example-desk-device.jpg",
  departures: "/images/hero-device.jpg",
  "hcsr04-sensor": "/images/example-sensors.jpg",
  "bme280-env": "/images/example-sensors.jpg",
};

export function ExamplesExhibition() {
  const [activeId, setActiveId] = React.useState(EXAMPLES[0].id);
  const active = EXAMPLES.find((e) => e.id === activeId) ?? EXAMPLES[0];
  const imgSrc = EXHIBITION_IMAGES[active.id] ?? "/images/example-pump-bench.jpg";
  const isMono = active.id === "departures";

  return (
    <section className="overflow-hidden border-b border-[#252525] bg-[#0B0B0B] py-16 md:py-24">
      <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
        <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <h2 className="text-[clamp(2.5rem,5.2vw,4.5rem)] font-normal leading-[0.98] tracking-[-0.035em] text-[#EDEDEB]">
            Interfaces for the
            <br />
            physical world.
          </h2>
          <Link
            href="/examples"
            className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.12em] text-[#EDEDEB] hover:text-[#38BDF8]"
          >
            Full gallery
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Minimal Exhibition Selector */}
        <div className="mb-10 flex flex-wrap gap-x-8 gap-y-3 border-y border-[#252525] py-4">
          {EXAMPLES.map((ex, i) => {
            const selected = ex.id === active.id;
            return (
              <button
                key={ex.id}
                onClick={() => setActiveId(ex.id)}
                className={`group flex items-baseline gap-2.5 text-left transition-colors ${
                  selected
                    ? "text-[#EDEDEB]"
                    : "text-[#6E6E6B] hover:text-[#B5B5B0]"
                }`}
              >
                <span className="font-mono text-[11px]">0{i + 1}</span>
                <span className="text-sm font-normal tracking-[-0.01em] sm:text-base">
                  {ex.name}
                </span>
                {selected && (
                  <span className="ml-0.5 inline-block h-1.5 w-1.5 rounded-full bg-[#38BDF8]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Single Curated Exhibition Stage */}
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="relative -mx-5 aspect-[4/3] overflow-hidden sm:mx-0 lg:col-span-7">
            <Image
              src={imgSrc}
              alt={active.name}
              fill
              className={`hardware-blend object-cover brightness-115 contrast-115 ${
                isMono ? "grayscale" : ""
              }`}
            />
          </div>

          <div className="space-y-6 lg:col-span-5">
            <div>
              <h3 className="text-3xl font-normal tracking-[-0.025em] text-[#EDEDEB]">
                {active.name}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#B0B0AC]">
                {active.description}
              </p>
              {active.hardwareStatus.includes("Experimental") && (
                <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.1em] text-amber-300/90">
                  Experimental LABS.md recipe · untested on physical display
                </p>
              )}
            </div>

            <DeviceScreen
              source={active.source}
              monochrome={isMono}
              resolutionLabel={isMono ? "MONO TERMINAL" : "480×360"}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
