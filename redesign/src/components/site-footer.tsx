import Link from "next/link";
import { Separator } from "@/components/ui/separator";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-[#252525] bg-[#080808]">
      <div className="mx-auto max-w-[1360px] px-5 py-12 sm:px-8">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-end">
          <div className="space-y-2">
            <p className="text-sm font-medium tracking-[-0.01em] text-[#EDEDEB]">
              OpenUI Device Kit
            </p>
            <p className="max-w-md text-xs leading-relaxed text-[#909090]">
              Independent C++17 LVGL 9.4 renderer for bounded OpenUI Lang
              streams. MIT licensed.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 font-mono text-[11px] uppercase tracking-[0.08em] text-[#909090]">
            <Link href="/playground" className="hover:text-[#EDEDEB]">
              Playground
            </Link>
            <Link href="/examples" className="hover:text-[#EDEDEB]">
              Examples
            </Link>
            <Link href="/docs" className="hover:text-[#EDEDEB]">
              Docs
            </Link>
            <a
              href="https://github.com/atharva00721/OpenUI-Device-Kit"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#EDEDEB]"
            >
              Source
            </a>
          </div>
        </div>

        <Separator className="my-8 bg-[#252525]" />

        <div className="flex flex-col justify-between gap-3 font-mono text-[11px] text-[#909090]/75 sm:flex-row">
          <span>FRAMEBUFFER 480×360 RGB565 · LVGL 9.4 · C++17</span>
          <span>STANDALONE DESIGN PROTOTYPE · SIMULATED BROWSER PREVIEW</span>
        </div>
      </div>
    </footer>
  );
}
