"use client";

import React from "react";
import Link from "next/link";
import {
  Search,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Menu,
  X,
  ArrowUpRight,
  Info,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { CodeBlock } from "@/components/docs/code-block";
import { ComponentPreview } from "@/components/docs/component-preview";
import { DocsSearch } from "@/components/docs/docs-search";
import { DeviceScreen } from "@/components/device-screen";
import {
  DOC_NAV,
  getPrevNext,
  type DocPage,
  type DocBlock,
} from "@/lib/docs-data";
import { COMPONENT_SPECIMENS } from "@/lib/examples-data";

const GALLERY_LINKS: Record<string, string> = {
  readouts: "/docs/components/readout",
  history: "/docs/components/history",
  status: "/docs/components/badge-progress",
  tables: "/docs/components/table",
  controls: "/docs/components/controls",
};

export function DocsShell({ page }: { page: DocPage }) {
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
  const [activeHeading, setActiveHeading] = React.useState<string>("");
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({});
  const navScrollRef = React.useRef<HTMLElement>(null);

  React.useEffect(() => {
    const saved = sessionStorage.getItem("docs-sidebar-scroll");
    if (saved && navScrollRef.current) {
      navScrollRef.current.scrollTop = Number(saved);
    }
  }, [page.slug]);

  const toggleGroup = (title: string) =>
    setCollapsed((prev) => ({ ...prev, [title]: !prev[title] }));

  const headings = React.useMemo(
    () =>
      page.blocks.filter(
        (b): b is Extract<DocBlock, { type: "heading" }> => b.type === "heading"
      ),
    [page.blocks]
  );

  const { prev, next } = React.useMemo(() => getPrevNext(page.slug), [page.slug]);

  React.useEffect(() => {
    if (headings.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveHeading(entry.target.id);
          }
        }
      },
      { rootMargin: "-80px 0px -70% 0px" }
    );

    for (const h of headings) {
      const el = document.getElementById(h.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [headings]);

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="p-4 pb-3">
        <button
          onClick={() => setSearchOpen(true)}
          className="flex w-full items-center justify-between rounded-[4px] border border-[#252525] bg-[#111111] px-3 py-2 text-xs text-[#909090] transition-colors hover:border-[#3A3A3A] hover:text-[#EDEDEB]"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5" />
            Search docs...
          </span>
          <kbd className="rounded-[2px] border border-[#2A2A2A] bg-[#080808] px-1.5 py-0.5 font-mono text-[10px] text-[#70706D]">
            ⌘K
          </kbd>
        </button>
      </div>

      <nav
        ref={navScrollRef}
        onScroll={(e) =>
          sessionStorage.setItem(
            "docs-sidebar-scroll",
            String(e.currentTarget.scrollTop)
          )
        }
        className="flex-1 space-y-5 overflow-y-auto px-4 pb-8"
      >
        {DOC_NAV.map((group) => {
          const isClosed = Boolean(collapsed[group.title]);
          return (
            <div key={group.title}>
              <button
                onClick={() => toggleGroup(group.title)}
                className="mb-2 flex w-full items-center justify-between font-mono text-[11px] uppercase tracking-[0.12em] text-[#A3A3A0] hover:text-[#EDEDEB]"
              >
                <span>{group.title}</span>
                {isClosed ? (
                  <ChevronRight className="h-3 w-3 text-[#70706D]" />
                ) : (
                  <ChevronDown className="h-3 w-3 text-[#70706D]" />
                )}
              </button>
              {!isClosed && (
                <ul className="space-y-0.5 border-l border-[#222222]">
                  {group.items.map((item) => {
                    const active = item.slug === page.slug;
                    const href = item.slug ? `/docs/${item.slug}` : "/docs";
                    return (
                      <li key={item.slug}>
                        <Link
                          href={href}
                          onClick={() => setMobileNavOpen(false)}
                          className={`-ml-px block border-l py-1.5 pl-3 text-[13px] transition-colors ${
                            active
                              ? "border-[#38BDF8] bg-[#141414] font-medium text-[#EDEDEB]"
                              : "border-transparent text-[#A3A3A0] hover:border-[#3A3A3A] hover:text-[#EDEDEB]"
                          }`}
                        >
                          {item.title}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-[#252525] px-4 py-3 font-mono text-[10px] text-[#70706D]">
        <div className="flex items-center justify-between">
          <span>v0.1.0 · LVGL 9.4</span>
          <a
            href="https://github.com/atharva00721/OpenUI-Device-Kit"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-0.5 text-[#909090] hover:text-[#EDEDEB]"
          >
            GitHub
            <ArrowUpRight className="h-2.5 w-2.5" />
          </a>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#080808] text-[#EDEDEB]">
      <SiteNav />
      <DocsSearch open={searchOpen} onOpenChange={setSearchOpen} />

      {/* Mobile Docs Sub-Header */}
      <div className="sticky top-14 z-30 flex items-center justify-between border-b border-[#252525] bg-[#0B0B0B]/95 px-4 py-2.5 backdrop-blur-md lg:hidden">
        <button
          onClick={() => setMobileNavOpen(true)}
          className="inline-flex items-center gap-2 text-xs text-[#EDEDEB]"
        >
          <Menu className="h-4 w-4" />
          <span>{page.category} / {page.title}</span>
        </button>
        <button
          onClick={() => setSearchOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#252525] px-2 py-1 font-mono text-[10px] text-[#909090]"
        >
          <Search className="h-3 w-3" />
          Search
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        >
          <div
            className="relative h-full w-[280px] border-r border-[#252525] bg-[#0A0A0A]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setMobileNavOpen(false)}
              className="absolute top-3.5 right-3.5 text-[#909090] hover:text-[#EDEDEB]"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* 3-Column Documentation Layout */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1">
        {/* Left Sticky Sidebar (256px) */}
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-[256px] shrink-0 border-r border-[#252525] bg-[#0A0A0A] lg:block">
          {sidebarContent}
        </aside>

        {/* Main Reading Column */}
        <main className="min-w-0 flex-1 px-5 py-10 sm:px-10 lg:px-14">
          <div className="mx-auto max-w-[780px]">
            {/* Breadcrumbs */}
            <div className="mb-4 flex items-center gap-1.5 font-mono text-[11px] text-[#909090]">
              <Link href="/docs" className="hover:text-[#EDEDEB]">
                Docs
              </Link>
              <ChevronRight className="h-3 w-3 text-[#555555]" />
              <span>{page.category}</span>
            </div>

            {/* Title & Description */}
            <h1 className="text-3xl font-medium tracking-[-0.03em] text-[#EDEDEB] sm:text-4xl">
              {page.title}
            </h1>
            <p className="mt-3 text-base leading-relaxed text-[#B8B8B4]">
              {page.description}
            </p>

            <Separator className="my-8 bg-[#252525]" />

            {/* Structured Content Blocks */}
            <div className="space-y-5">
              {page.blocks.map((block, idx) => {
                switch (block.type) {
                  case "heading":
                    return block.level === 2 ? (
                      <h2
                        key={idx}
                        id={block.id}
                        className="group scroll-mt-24 border-b border-[#1E1E1E] pt-8 pb-2 text-2xl font-medium tracking-[-0.025em] text-[#EDEDEB]"
                      >
                        <a
                          href={`#${block.id}`}
                          className="inline-flex items-center gap-2 hover:text-[#38BDF8]"
                        >
                          {block.text}
                          <span className="font-mono text-sm text-[#555555] opacity-0 transition-opacity group-hover:opacity-100">
                            #
                          </span>
                        </a>
                      </h2>
                    ) : (
                      <h3
                        key={idx}
                        id={block.id}
                        className="scroll-mt-24 pt-5 text-base font-medium text-[#EDEDEB]"
                      >
                        {block.text}
                      </h3>
                    );

                  case "paragraph":
                    return (
                      <p
                        key={idx}
                        className="text-[15px] leading-[1.75] text-[#C4C4C0]"
                      >
                        {block.text}
                      </p>
                    );

                  case "callout":
                    return (
                      <div
                        key={idx}
                        className={`my-5 flex gap-3 rounded-[4px] border p-4 text-sm ${
                          block.tone === "warning"
                            ? "border-amber-500/30 bg-amber-500/5 text-amber-200/90"
                            : "border-[#252525] bg-[#111111] text-[#B8B8B4]"
                        }`}
                      >
                        {block.tone === "warning" ? (
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                        ) : (
                          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
                        )}
                        <div>
                          <div className="font-medium text-[#EDEDEB]">
                            {block.title}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed opacity-90">
                            {block.text}
                          </p>
                        </div>
                      </div>
                    );

                  case "code":
                    return (
                      <CodeBlock
                        key={idx}
                        code={block.code}
                        language={block.language}
                        filename={block.filename}
                      />
                    );

                  case "preview":
                    return (
                      <ComponentPreview
                        key={idx}
                        title={block.title}
                        source={block.source}
                        monochrome={block.monochrome}
                        resolution={block.resolution}
                      />
                    );

                  case "pipeline":
                    return (
                      <div
                        key={idx}
                        className="my-6 overflow-x-auto rounded-[4px] border border-[#252525] bg-[#0B0B0B] p-5"
                      >
                        <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
                          {block.stages.map((s, i) => (
                            <React.Fragment key={i}>
                              <div className="flex-1 rounded-[3px] border border-[#252525] bg-[#111111] px-3.5 py-3">
                                <span className="font-mono text-[10px] text-[#38BDF8]">
                                  0{i + 1}
                                </span>
                                <div className="mt-1 text-xs font-medium text-[#EDEDEB]">
                                  {s.label}
                                </div>
                                <div className="mt-0.5 font-mono text-[10px] text-[#A3A3A0]">
                                  {s.sub}
                                </div>
                              </div>
                              {i < block.stages.length - 1 && (
                                <ArrowRight className="hidden h-4 w-4 shrink-0 text-[#555555] sm:block" />
                              )}
                            </React.Fragment>
                          ))}
                        </div>
                      </div>
                    );

                  case "list":
                    return (
                      <ul
                        key={idx}
                        className="my-4 divide-y divide-[#1E1E1E] border-y border-[#252525]"
                      >
                        {block.items.map((item, i) => (
                          <li key={i} className="py-3.5">
                            <div className="text-sm font-medium text-[#EDEDEB]">
                              {item.title}
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-[#A3A3A0]">
                              {item.detail}
                            </p>
                          </li>
                        ))}
                      </ul>
                    );

                  case "table":
                    return (
                      <div
                        key={idx}
                        className="my-6 overflow-x-auto rounded-[4px] border border-[#252525]"
                      >
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-[#252525] bg-[#111111]">
                              {block.headers.map((h, i) => (
                                <th
                                  key={i}
                                  className="px-4 py-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[#909090]"
                                >
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#1E1E1E] bg-[#0A0A0A]">
                            {block.rows.map((row, r) => (
                              <tr key={r}>
                                {row.map((cell, c) => (
                                  <td
                                    key={c}
                                    className={`px-4 py-3 align-top leading-relaxed ${
                                      c === 0
                                        ? "font-mono text-[#EDEDEB]"
                                        : "text-[#A3A3A0]"
                                    }`}
                                  >
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );

                  case "component-gallery":
                    return (
                      <div
                        key={idx}
                        className="my-6 grid grid-cols-1 gap-4 sm:grid-cols-2"
                      >
                        {COMPONENT_SPECIMENS.map((spec) => (
                          <Link
                            key={spec.id}
                            href={GALLERY_LINKS[spec.id] ?? "/docs/components"}
                            className="group flex flex-col justify-between rounded-[4px] border border-[#252525] bg-[#0D0D0D] p-4 transition-colors hover:border-[#3A3A3A]"
                          >
                            <div className="mb-3">
                              <div className="flex items-center justify-between">
                                <span className="text-sm font-medium text-[#EDEDEB] group-hover:text-[#38BDF8]">
                                  {spec.name}
                                </span>
                                <Badge
                                  variant="outline"
                                  className="rounded-[2px] border-[#252525] font-mono text-[9px] text-[#909090]"
                                >
                                  {spec.primitives}
                                </Badge>
                              </div>
                              <p className="mt-1.5 text-xs text-[#909090]">
                                {spec.note}
                              </p>
                            </div>
                            <DeviceScreen source={spec.source} compact />
                          </Link>
                        ))}
                      </div>
                    );

                  default:
                    return null;
                }
              })}
            </div>

            {/* Footer: Edit on GitHub + Prev / Next Navigation */}
            <div className="mt-14 border-t border-[#252525] pt-6">
              {page.githubPath && (
                <a
                  href={`https://github.com/atharva00721/OpenUI-Device-Kit/blob/main/${page.githubPath}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-mono text-xs text-[#909090] hover:text-[#EDEDEB]"
                >
                  Edit source on GitHub
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              )}

              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {prev ? (
                  <Link
                    href={prev.slug ? `/docs/${prev.slug}` : "/docs"}
                    className="flex flex-col rounded-[4px] border border-[#252525] bg-[#0D0D0D] p-4 transition-colors hover:border-[#3A3A3A]"
                  >
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[#70706D]">
                      <ChevronLeft className="h-3 w-3" />
                      Previous
                    </span>
                    <span className="mt-1 text-sm text-[#EDEDEB]">
                      {prev.title}
                    </span>
                  </Link>
                ) : (
                  <div />
                )}
                {next && (
                  <Link
                    href={next.slug ? `/docs/${next.slug}` : "/docs"}
                    className="flex flex-col items-end rounded-[4px] border border-[#252525] bg-[#0D0D0D] p-4 text-right transition-colors hover:border-[#3A3A3A]"
                  >
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[#70706D]">
                      Next
                      <ChevronRight className="h-3 w-3" />
                    </span>
                    <span className="mt-1 text-sm text-[#EDEDEB]">
                      {next.title}
                    </span>
                  </Link>
                )}
              </div>
            </div>
          </div>
        </main>

        {/* Right Sticky "On This Page" TOC (220px) */}
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-[220px] shrink-0 px-5 py-10 xl:block">
          {headings.length > 0 && (
            <div>
              <div className="mb-3 font-mono text-[10px] uppercase tracking-[0.14em] text-[#70706D]">
                On this page
              </div>
              <ul className="space-y-2 border-l border-[#1E1E1E]">
                {headings.map((h) => {
                  const active = activeHeading === h.id;
                  return (
                    <li key={h.id}>
                      <a
                        href={`#${h.id}`}
                        className={`-ml-px block border-l py-0.5 pl-3 text-xs transition-colors ${
                          active
                            ? "border-[#38BDF8] text-[#EDEDEB]"
                            : "border-transparent text-[#80807D] hover:text-[#EDEDEB]"
                        }`}
                      >
                        {h.text}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
