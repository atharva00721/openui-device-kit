import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

const SUPPORTED_TARGETS = [
  {
    name: "Desktop LVGL Host",
    target: ".build/panel · Linux & macOS",
    display: "480×360 RGB565",
    status: "Verified",
    tone: "verified" as const,
  },
  {
    name: "Browser WASM Bridge",
    target: "WASI WebAssembly · panel()",
    display: "480×360 RGB565",
    status: "Verified",
    tone: "verified" as const,
  },
  {
    name: "Compact Color Viewports",
    target: "Spectre::Panel C++17 SDK",
    display: "200–1024 × 180–1024",
    status: "Offscreen tests (320×240, 240×240)",
    tone: "verified" as const,
  },
  {
    name: "128×64 Monochrome Profile",
    target: "LVGL I1 buffer (1,024 B)",
    display: "128×64 1-bit",
    status: "Verified in simulator (make mono-check)",
    tone: "verified" as const,
  },
  {
    name: "ESP32-S3 Reference Firmware",
    target: "ESP-IDF · Headless USB CDC",
    display: "Discards pixels",
    status: "Experimental · untested on physical display",
    tone: "experimental" as const,
  },
];

export function SupportedDevicesSection() {
  return (
    <section className="border-b border-[#252525] bg-[#0B0B0B] py-16 md:py-24">
      <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
        <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <h2 className="text-[clamp(2.5rem,5.2vw,4.5rem)] font-normal leading-[0.98] tracking-[-0.035em] text-[#EDEDEB]">
              Supported targets
              <br />
              &amp; displays.
            </h2>
          </div>
          <Link
            href="/docs/hardware/overview"
            className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.12em] text-[#EDEDEB] hover:text-[#38BDF8]"
          >
            Hardware compatibility docs
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="divide-y divide-[#252525] border-y border-[#252525]">
          {SUPPORTED_TARGETS.map((item, idx) => (
            <div
              key={item.name}
              className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-12 sm:items-baseline"
            >
              <span className="font-mono text-xs text-[#70706D] sm:col-span-1">
                0{idx + 1}
              </span>
              <div className="sm:col-span-4">
                <h3 className="text-base font-normal text-[#EDEDEB]">
                  {item.name}
                </h3>
                <p className="mt-0.5 font-mono text-[11px] text-[#80807D]">
                  {item.target}
                </p>
              </div>
              <span className="font-mono text-xs text-[#B5B5B0] sm:col-span-3">
                {item.display}
              </span>
              <span
                className={`font-mono text-[11px] sm:col-span-4 sm:text-right ${
                  item.tone === "experimental"
                    ? "text-amber-300/90"
                    : "text-[#38BDF8]"
                }`}
              >
                {item.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
