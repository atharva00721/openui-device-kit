"use client";

import React from "react";
import { Check, Copy } from "lucide-react";

interface CodeBlockProps {
  code: string;
  language?: string;
  filename?: string;
}

export function CodeBlock({
  code,
  language = "text",
  filename,
}: CodeBlockProps) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="my-5 overflow-hidden rounded-[4px] border border-[#252525] bg-[#0D0D0D]">
      <div className="flex items-center justify-between border-b border-[#222222] bg-[#111111] px-3.5 py-2">
        <span className="font-mono text-[11px] text-[#909090]">
          {filename || language}
        </span>
        <button
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#909090] transition-colors hover:text-[#EDEDEB]"
          aria-label="Copy code"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-[#38BDF8]" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-[1.7] text-[#E2E2DF]">
        <code>{code}</code>
      </pre>
    </div>
  );
}
