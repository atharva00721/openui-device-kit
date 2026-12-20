import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";

const ENGINEERING_PRINCIPLES = [
  {
    num: "01",
    title: "Native LVGL rendering",
    body: "Real C++17 LVGL 9.4 widgets — never HTML mirrors or browser screenshots.",
  },
  {
    num: "02",
    title: "Incremental streaming",
    body: "Objects mount progressively as OpenUI Lang lines arrive over SSE.",
  },
  {
    num: "03",
    title: "Stream recovery",
    body: "A retry preserves the operator's local slider edit for the same document and control ID.",
  },
  {
    num: "04",
    title: "Bounded frames",
    body: "Deterministic memory via strict caps on nesting, samples (1–18), and inline PNGs (3,000 B).",
  },
  {
    num: "05",
    title: "Fail-closed parsing",
    body: "Malformed documents or dropped streams never arm Apply.",
  },
  {
    num: "06",
    title: "Atomic UI replacement",
    body: "The last confirmed framebuffer holds until a complete replacement passes validation.",
  },
];

export function ManifestoSection() {
  return (
    <section className="relative overflow-hidden border-b border-[#252525] bg-[#0B0B0B] py-16 md:py-24">
      <div className="pointer-events-none absolute top-1/2 right-[-8%] hidden h-[115%] w-[58%] -translate-y-1/2 lg:block">
        <Image
          src="/images/manifesto-pointcloud.jpg"
          alt="Luminous monochrome dithered point-cloud and radiographic X-ray of a microcontroller and USB-C connector"
          fill
          className="hardware-blend object-contain brightness-115 contrast-115"
        />
      </div>

      <div className="relative z-10 mx-auto max-w-[1360px] px-5 sm:px-8">
        <div className="max-w-3xl">
          <h2 className="text-[clamp(2.75rem,6.2vw,5.5rem)] font-normal leading-[0.95] tracking-[-0.04em] text-[#EDEDEB]">
            The browser is not
            <br />
            the boundary.
          </h2>
          <div className="mt-8 max-w-xl space-y-4 text-base leading-relaxed text-[#B5B5B0] sm:text-lg">
            <p>
              Generative interfaces have been trapped inside chat windows and
              web views. Yet the instruments we actually live beside — benchtop
              controllers, environmental monitors, desk companions, industrial
              terminals — run without a DOM.
            </p>
            <p>
              OpenUI Device Kit compiles streamed OpenUI Lang directly into
              native LVGL widgets. No Electron, no embedded Chromium, no cloud
              round-trip just to drag a slider.
            </p>
          </div>
        </div>

        <div className="relative mt-8 aspect-[4/3] w-full lg:hidden">
          <Image
            src="/images/manifesto-pointcloud.jpg"
            alt="Luminous monochrome dithered point-cloud and radiographic X-ray of a microcontroller and USB-C connector"
            fill
            className="hardware-blend object-contain brightness-115 contrast-115"
          />
        </div>
      </div>
    </section>
  );
}

export function EngineeringPrinciplesSection() {
  return (
    <section className="overflow-hidden border-b border-[#252525] bg-[#080808] py-16 md:py-24">
      <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5 lg:-ml-16">
            <div className="relative aspect-[3/4] w-full overflow-hidden">
              <Image
                src="/images/principles-module.jpg"
                alt="Macro radiographic photograph of deconstructed matte black memory module and silicon die"
                fill
                className="hardware-blend object-cover brightness-120 contrast-115"
              />
            </div>
          </div>

          <div className="lg:col-span-7">
            <h2 className="text-[clamp(2.5rem,5.2vw,4.5rem)] font-normal leading-[0.98] tracking-[-0.035em] text-[#EDEDEB]">
              Built for constrained
              <br />
              hardware.
            </h2>

            <div className="mt-10 divide-y divide-[#252525] border-t border-[#252525]">
              {ENGINEERING_PRINCIPLES.map((item) => (
                <div
                  key={item.num}
                  className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-12 sm:items-baseline"
                >
                  <span className="font-mono text-xs text-[#70706D] sm:col-span-2">
                    {item.num}
                  </span>
                  <h3 className="text-lg font-normal text-[#EDEDEB] sm:col-span-4">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#B0B0AC] sm:col-span-6">
                    {item.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function ClosingSection() {
  return (
    <section className="relative overflow-hidden bg-[#080808] py-28 md:py-40">
      <div className="dither-field pointer-events-none absolute inset-0 opacity-45" />
      <div className="pointer-events-none absolute inset-0">
        <Image
          src="/images/closing-dissolve.jpg"
          alt="Monochrome radiographic circuit board dissolving into dithered pixels"
          fill
          className="hardware-blend-wide object-cover opacity-95 brightness-125 contrast-125"
        />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#080808]/85 via-[#080808]/35 to-transparent" />

      <div className="relative z-10 mx-auto max-w-[1360px] px-5 sm:px-8">
        <h2 className="max-w-5xl text-[clamp(3.25rem,7.8vw,6.75rem)] font-normal leading-[0.91] tracking-[-0.045em] text-[#EDEDEB]">
          Software doesn&apos;t have
          <br />
          to live behind glass.
        </h2>

        <div className="mt-10 flex flex-wrap items-center gap-3">
          <Link
            href="/playground"
            className="inline-flex h-11 items-center justify-center rounded-[2px] bg-[#EDEDEB] px-6 text-xs font-medium tracking-[0.02em] text-[#080808] transition-colors hover:bg-[#EDEDEB]/90"
          >
            Explore the playground
            <ArrowRight className="ml-2 h-3.5 w-3.5" />
          </Link>
          <a
            href="https://github.com/atharva00721/OpenUI-Device-Kit"
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center justify-center rounded-[2px] border border-[#2A2A2A] bg-[#080808]/80 px-6 text-xs font-medium text-[#EDEDEB] transition-colors hover:bg-[#141414]"
          >
            View on GitHub
          </a>
        </div>
      </div>
    </section>
  );
}
