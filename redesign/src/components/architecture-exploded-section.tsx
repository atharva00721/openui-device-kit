import Image from "next/image";

const PIPELINE_LEFT = [
  {
    layer: "01",
    name: "OpenUI Lang",
    detail: "Line-oriented declarative UI grammar streamed over SSE.",
  },
  {
    layer: "02",
    name: "Stream parser",
    detail: "Official @openuidev/lang-core emitting progressive snapshots.",
  },
];

const PIPELINE_RIGHT = [
  {
    layer: "03",
    name: "Native LVGL renderer",
    detail: "C++17 host mounting bounded LVGL 9.4 widgets, fail-closed.",
  },
  {
    layer: "04",
    name: "Embedded display",
    detail: "480×360 RGB565 framebuffer driven directly by host ticks.",
  },
];

export function ArchitectureExplodedSection() {
  return (
    <section className="relative overflow-hidden border-b border-[#252525] bg-[#0C0C0C] py-16 md:py-24">
      <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
        <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <h2 className="text-[clamp(2.5rem,5.2vw,4.5rem)] font-normal leading-[0.98] tracking-[-0.035em] text-[#EDEDEB]">
            From language
            <br />
            to pixels.
          </h2>
          <p className="max-w-md text-sm leading-relaxed text-[#B5B5B0]">
            Each stage in the rendering pipeline maps directly to a physical
            layer of the device stack. The C++17 library draws validated frames
            with no Node.js or browser runtime on target hardware.
          </p>
        </div>

        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="space-y-10 lg:col-span-3">
            {PIPELINE_LEFT.map((stage) => (
              <div key={stage.layer} className="border-t border-[#252525] pt-4">
                <span className="font-mono text-[10px] tracking-[0.16em] text-[#787874]">
                  LAYER {stage.layer}
                </span>
                <h3 className="mt-2 text-xl font-normal text-[#EDEDEB]">
                  {stage.name}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#B0B0AC]">
                  {stage.detail}
                </p>
              </div>
            ))}
          </div>

          <div className="lg:col-span-6">
            <div className="relative mx-auto aspect-[3/4] w-full max-w-[540px] bg-[#0C0C0C]">
              <Image
                src="/images/architecture-exploded.jpg"
                alt="Exploded isometric assembly of matte black frame, translucent OLED display, X-ray ESP32 PCB, and aluminum backplate"
                fill
                className="hardware-blend object-cover brightness-115 contrast-115"
              />
            </div>
          </div>

          <div className="space-y-10 lg:col-span-3">
            {PIPELINE_RIGHT.map((stage) => (
              <div key={stage.layer} className="border-t border-[#252525] pt-4">
                <span className="font-mono text-[10px] tracking-[0.16em] text-[#787874]">
                  LAYER {stage.layer}
                </span>
                <h3 className="mt-2 text-xl font-normal text-[#EDEDEB]">
                  {stage.name}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#B0B0AC]">
                  {stage.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
