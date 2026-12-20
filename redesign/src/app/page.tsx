import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { HeroSection } from "@/components/hero-section";
import { WorkbenchSection } from "@/components/workbench-section";
import { ArchitectureExplodedSection } from "@/components/architecture-exploded-section";
import { ExamplesExhibition } from "@/components/examples-exhibition";
import { SupportedDevicesSection } from "@/components/supported-devices-section";
import { ComponentSpecimenSection } from "@/components/component-specimen-section";
import { QuickstartSection } from "@/components/quickstart-section";
import {
  ManifestoSection,
  EngineeringPrinciplesSection,
  ClosingSection,
} from "@/components/gsap-sections";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#080808] text-[#EDEDEB]">
      <SiteNav />

      <main className="flex-1">
        <HeroSection />
        <ManifestoSection />
        <WorkbenchSection />
        <ArchitectureExplodedSection />
        <ExamplesExhibition />
        <EngineeringPrinciplesSection />
        <SupportedDevicesSection />
        <ComponentSpecimenSection />
        <QuickstartSection />
        <ClosingSection />
      </main>

      <SiteFooter />
    </div>
  );
}
