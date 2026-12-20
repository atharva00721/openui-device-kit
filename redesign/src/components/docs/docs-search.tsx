"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Search, FileText, Hash, X } from "lucide-react";
import { DOC_PAGES } from "@/lib/docs-data";

interface SearchHit {
  title: string;
  category: string;
  href: string;
  subtitle: string;
  isHeading?: boolean;
}

export function DocsSearch({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [selected, setSelected] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === "Escape" && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  React.useEffect(() => {
    if (open) {
      setQuery("");
      setSelected(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const results = React.useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const hits: SearchHit[] = [];

    for (const page of DOC_PAGES) {
      const baseHref = page.slug ? `/docs/${page.slug}` : "/docs";
      if (
        !q ||
        page.title.toLowerCase().includes(q) ||
        page.description.toLowerCase().includes(q) ||
        page.category.toLowerCase().includes(q)
      ) {
        hits.push({
          title: page.title,
          category: page.category,
          href: baseHref,
          subtitle: page.description,
        });
      }

      if (q) {
        for (const block of page.blocks) {
          if (
            block.type === "heading" &&
            block.text.toLowerCase().includes(q)
          ) {
            hits.push({
              title: block.text,
              category: page.title,
              href: `${baseHref}#${block.id}`,
              subtitle: `Section in ${page.title}`,
              isHeading: true,
            });
          }
        }
      }
    }
    return hits.slice(0, 12);
  }, [query]);

  React.useEffect(() => {
    setSelected(0);
  }, [query]);

  if (!open) return null;

  const navigate = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelected((s) => Math.min(results.length - 1, s + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelected((s) => Math.max(0, s - 1));
    } else if (e.key === "Enter" && results[selected]) {
      e.preventDefault();
      navigate(results[selected].href);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-[12vh] backdrop-blur-xs"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-[6px] border border-[#2A2A2A] bg-[#111111] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[#252525] px-4 py-3">
          <Search className="h-4 w-4 text-[#909090]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search docs, components, C++ SDK, CLI..."
            className="w-full bg-transparent text-sm text-[#EDEDEB] placeholder:text-[#70706D] focus:outline-none"
          />
          <button
            onClick={() => onOpenChange(false)}
            className="text-[#909090] hover:text-[#EDEDEB]"
            aria-label="Close search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[360px] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#909090]">
              No documentation matches &ldquo;{query}&rdquo;.
            </div>
          ) : (
            results.map((hit, idx) => (
              <button
                key={`${hit.href}-${idx}`}
                onClick={() => navigate(hit.href)}
                onMouseEnter={() => setSelected(idx)}
                className={`flex w-full items-start gap-3 rounded-[4px] px-3 py-2.5 text-left transition-colors ${
                  idx === selected ? "bg-[#1C1C1C]" : "hover:bg-[#161616]"
                }`}
              >
                {hit.isHeading ? (
                  <Hash className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
                ) : (
                  <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#909090]" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm text-[#EDEDEB]">
                      {hit.title}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.08em] text-[#70706D]">
                      {hit.category}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[#909090]">
                    {hit.subtitle}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#252525] px-4 py-2 font-mono text-[10px] text-[#70706D]">
          <span>↑↓ Navigate · ↵ Open · Esc Close</span>
          <span>OpenUI Device Kit v0.1.0</span>
        </div>
      </div>
    </div>
  );
}
