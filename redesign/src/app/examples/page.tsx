import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { DeviceScreen } from "@/components/device-screen";
import { EXAMPLES } from "@/lib/examples-data";

export default function ExamplesPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#080808] text-[#EDEDEB]">
      <SiteNav />
      <main className="flex-1 py-16">
        <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
          <div className="mb-14 border-b border-[#252525] pb-10">
            <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-[#909090]">
              EXAMPLES / GALLERY
            </p>
            <h1 className="text-3xl font-normal tracking-[-0.03em] text-[#EDEDEB] sm:text-5xl">
              Interfaces for the physical world.
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#909090]">
              Verified desktop and WASM scenes alongside experimental sensor
              recipes from LABS.md. Each example uses the same bounded OpenUI
              Lang subset.
            </p>
          </div>

          <div className="space-y-12">
            {EXAMPLES.map((ex, idx) => (
              <article
                key={ex.id}
                className="grid grid-cols-1 border border-[#252525] bg-[#0B0B0B] lg:grid-cols-12"
              >
                <div className="flex flex-col justify-between border-b border-[#252525] p-6 lg:col-span-5 lg:border-r lg:border-b-0">
                  <div>
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-[#909090]">
                      <span>0{idx + 1} / {ex.category}</span>
                    </div>
                    <h2 className="mt-3 text-2xl font-normal tracking-[-0.02em] text-[#EDEDEB]">
                      {ex.name}
                    </h2>
                    <p className="mt-3 text-sm leading-relaxed text-[#909090]">
                      {ex.description}
                    </p>
                    <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.1em] text-[#707070]">
                      STATUS: {ex.hardwareStatus}
                    </p>
                  </div>

                  {ex.image && (
                    <div className="relative mt-6 aspect-[16/10] w-full overflow-hidden border border-[#252525]">
                      <Image
                        src={ex.image}
                        alt={ex.name}
                        fill
                        className="object-cover"
                      />
                    </div>
                  )}

                  <div className="mt-6">
                    <Link
                      href="/playground"
                      className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-[#38BDF8] hover:underline"
                    >
                      Open in playground
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>

                <div className="flex flex-col justify-between bg-[#0E0E0E] p-6 lg:col-span-7">
                  <DeviceScreen
                    source={ex.source}
                    monochrome={ex.id === "departures"}
                    resolutionLabel={
                      ex.id === "departures" ? "MONO TERMINAL" : "480×360"
                    }
                  />
                  <div className="mt-5 border border-[#252525] bg-[#080808] p-4">
                    <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-[#909090]">
                      {ex.source}
                    </pre>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
