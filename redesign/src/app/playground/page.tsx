import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { WorkbenchSection } from "@/components/workbench-section";

export default function PlaygroundPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#080808] text-[#EDEDEB]">
      <SiteNav />
      <main className="flex-1">
        <div className="border-b border-[#252525] py-12">
          <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
            <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-[#909090]">
              PLAYGROUND / STREAM WORKBENCH
            </p>
            <h1 className="text-3xl font-normal tracking-[-0.03em] text-[#EDEDEB] sm:text-5xl">
              OpenUI Device Playground
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#909090]">
              Author bounded OpenUI Lang documents, stream them incrementally,
              simulate mid-stream disconnects, and verify local slider edit
              preservation.
            </p>
          </div>
        </div>
        <WorkbenchSection standalone />
      </main>
      <SiteFooter />
    </div>
  );
}
