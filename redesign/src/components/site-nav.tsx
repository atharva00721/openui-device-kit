"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight } from "lucide-react";

const NAV_ITEMS = [
  { href: "/playground", label: "Playground" },
  { href: "/examples", label: "Examples" },
  { href: "/docs", label: "Docs" },
];

export function SiteNav() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#252525] bg-[#080808]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1360px] items-center justify-between gap-3 px-4 sm:px-8">
        <Link
          href="/"
          className="group flex min-w-0 items-center gap-2.5 text-[#EDEDEB] transition-opacity hover:opacity-85"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 36 36"
            className="h-6 w-6 shrink-0"
            aria-hidden="true"
          >
            <rect
              x="0.5"
              y="0.5"
              width="35"
              height="35"
              rx="6"
              fill="#111111"
              stroke="#252525"
            />
            <g
              stroke="#EDEDEB"
              fill="none"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M8 19h5l3-9 4 16 3-9h5" />
            </g>
          </svg>
          <span className="truncate text-xs font-medium tracking-[-0.02em] sm:text-sm">
            OpenUI Device Kit
          </span>
        </Link>

        <nav className="flex shrink-0 items-center gap-3.5 sm:gap-8">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`text-xs tracking-[0.01em] transition-colors ${
                  active
                    ? "text-[#EDEDEB]"
                    : "text-[#909090] hover:text-[#EDEDEB]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <a
            href="https://github.com/atharva00721/OpenUI-Device-Kit"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs text-[#909090] transition-colors hover:text-[#EDEDEB]"
          >
            GitHub
            <ArrowUpRight className="h-3 w-3" />
          </a>
        </nav>
      </div>
    </header>
  );
}
