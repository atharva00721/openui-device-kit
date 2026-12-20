// Deterministic OpenUI Lang subset parser for the standalone prototype.
// Structured so the native LVGL WASM bridge (`panel()`) can be swapped in directly.

export type OpenUINode =
  | { type: "Panel"; title: string; children: OpenUINode[] }
  | { type: "Stack"; children: OpenUINode[]; direction: "row" | "column"; title?: string }
  | { type: "Card"; children: OpenUINode[]; variant: string; direction: "row" | "column" }
  | { type: "CardHeader"; title: string }
  | { type: "Text" | "TextContent"; text: string; style?: string }
  | { type: "Stat" | "Metric"; label: string; value: string }
  | { type: "Readout"; label: string; value: number | string; unit?: string }
  | { type: "History"; label: string; samples: number[] }
  | { type: "Divider" }
  | { type: "Badge"; label: string; tone: "neutral" | "success" | "warning" | "danger" }
  | { type: "Progress"; label: string; value: number; max: number }
  | { type: "Level"; label: string; value: number }
  | { type: "Apply"; label: string }
  | { type: "Button"; label: string; hasAction: boolean; variant?: string }
  | { type: "Table"; cols: { label: string; values: string[] }[] }
  | { type: "Col"; label: string; values: string[] };

export interface ParseResult {
  root: OpenUINode | null;
  error: string | null;
  lineCount: number;
  nodeCount: number;
}

function splitArgs(raw: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let inStr = false;
  let cur = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '"' && raw[i - 1] !== "\\") {
      inStr = !inStr;
      cur += ch;
    } else if (!inStr && (ch === "(" || ch === "[")) {
      depth++;
      cur += ch;
    } else if (!inStr && (ch === ")" || ch === "]")) {
      depth--;
      cur += ch;
    } else if (!inStr && depth === 0 && ch === ",") {
      args.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) args.push(cur.trim());
  return args;
}

function unquote(s: string | undefined): string {
  if (!s) return "";
  const t = s.trim();
  if (t.startsWith('"') && t.endsWith('"')) return t.slice(1, -1);
  return t;
}

function parseNumberList(raw: string | undefined): number[] {
  if (!raw) return [];
  const t = raw.trim();
  if (!t.startsWith("[") || !t.endsWith("]")) return [];
  return t
    .slice(1, -1)
    .split(",")
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isFinite(n));
}

function parseStringList(raw: string | undefined): string[] {
  if (!raw) return [];
  const t = raw.trim();
  if (!t.startsWith("[") || !t.endsWith("]")) return [];
  return splitArgs(t.slice(1, -1)).map(unquote);
}

export function parseOpenUI(source: string): ParseResult {
  const lines = source
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("//"));

  const defs = new Map<string, string>();
  for (const line of lines) {
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const name = line.slice(0, eq).trim();
    const expr = line.slice(eq + 1).trim();
    if (name && expr) defs.set(name, expr);
  }

  if (!defs.has("root")) {
    return {
      root: null,
      error: lines.length === 0 ? "Empty OpenUI document." : "Waiting for root = ... declaration.",
      lineCount: lines.length,
      nodeCount: defs.size,
    };
  }

  let nodeCount = 0;

  function evalExpr(expr: string, depth = 0): OpenUINode | null {
    if (depth > 16) return null;
    const trimmed = expr.trim();
    if (defs.has(trimmed)) {
      return evalExpr(defs.get(trimmed)!, depth + 1);
    }

    const open = trimmed.indexOf("(");
    const close = trimmed.lastIndexOf(")");
    if (open === -1 || close === -1 || close < open) return null;

    const fn = trimmed.slice(0, open).trim();
    const args = splitArgs(trimmed.slice(open + 1, close));
    nodeCount++;

    const evalList = (raw: string | undefined): OpenUINode[] => {
      if (!raw) return [];
      const t = raw.trim();
      if (!t.startsWith("[") || !t.endsWith("]")) return [];
      return splitArgs(t.slice(1, -1))
        .map((item) => evalExpr(item, depth + 1))
        .filter((n): n is OpenUINode => n !== null);
    };

    switch (fn) {
      case "Panel":
        return {
          type: "Panel",
          title: unquote(args[0]),
          children: evalList(args[1]),
        };
      case "Stack":
        return {
          type: "Stack",
          children: evalList(args[0]),
          direction: unquote(args[1]) === "row" ? "row" : "column",
          title: args[3] ? unquote(args[3]) : undefined,
        };
      case "Card":
        return {
          type: "Card",
          children: evalList(args[0]),
          variant: unquote(args[1]) || "outline",
          direction: unquote(args[2]) === "row" ? "row" : "column",
        };
      case "CardHeader":
        return { type: "CardHeader", title: unquote(args[0]) };
      case "Text":
      case "TextContent":
        return { type: fn, text: unquote(args[0]), style: unquote(args[1]) };
      case "Stat":
      case "Metric":
        return { type: fn, label: unquote(args[0]), value: unquote(args[1]) };
      case "Readout":
        return {
          type: "Readout",
          label: unquote(args[0]),
          value: unquote(args[1]),
          unit: args[2] ? unquote(args[2]) : "",
        };
      case "History":
        return {
          type: "History",
          label: unquote(args[0]),
          samples: parseNumberList(args[1]).slice(0, 18),
        };
      case "Divider":
        return { type: "Divider" };
      case "Badge": {
        const tone = unquote(args[1]);
        return {
          type: "Badge",
          label: unquote(args[0]),
          tone:
            tone === "success" || tone === "warning" || tone === "danger"
              ? tone
              : "neutral",
        };
      }
      case "Progress":
        return {
          type: "Progress",
          label: unquote(args[0]),
          value: Number(args[1]) || 0,
          max: Number(args[2]) || 100,
        };
      case "Level":
        return {
          type: "Level",
          label: unquote(args[0]),
          value: Number(args[1]) || 0,
        };
      case "Apply":
        return { type: "Apply", label: unquote(args[0]) || "Apply" };
      case "Button":
        return {
          type: "Button",
          label: unquote(args[0]) || "Button",
          hasAction: Boolean(args[1] && args[1].includes("@ApplyLevel")),
          variant: unquote(args[2]),
        };
      case "Col":
        return {
          type: "Col",
          label: unquote(args[0]),
          values: parseStringList(args[1]),
        };
      case "Table": {
        const colNodes = evalList(args[0]).filter(
          (n): n is Extract<OpenUINode, { type: "Col" }> => n.type === "Col"
        );
        return {
          type: "Table",
          cols: colNodes.map((c) => ({ label: c.label, values: c.values })),
        };
      }
      default:
        return null;
    }
  }

  try {
    const root = evalExpr("root");
    return {
      root,
      error: root ? null : "Could not parse root node.",
      lineCount: lines.length,
      nodeCount,
    };
  } catch {
    return {
      root: null,
      error: "Invalid or incomplete OpenUI syntax.",
      lineCount: lines.length,
      nodeCount,
    };
  }
}
