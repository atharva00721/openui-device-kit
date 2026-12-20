export type DocBlock =
  | { type: "heading"; id: string; level: 2 | 3; text: string }
  | { type: "paragraph"; text: string }
  | { type: "callout"; tone: "note" | "warning"; title: string; text: string }
  | {
      type: "code";
      language: string;
      filename?: string;
      code: string;
    }
  | {
      type: "preview";
      title: string;
      source: string;
      monochrome?: boolean;
      resolution?: string;
      note?: string;
    }
  | {
      type: "table";
      headers: string[];
      rows: string[][];
    }
  | {
      type: "pipeline";
      stages: { label: string; sub: string }[];
    }
  | {
      type: "list";
      items: { title: string; detail: string }[];
    }
  | {
      type: "component-gallery";
    };

export interface DocPage {
  slug: string; // "" for /docs, "getting-started/quickstart" for /docs/getting-started/quickstart
  category: string;
  title: string;
  description: string;
  githubPath?: string;
  blocks: DocBlock[];
}

export interface NavCategory {
  title: string;
  items: { title: string; slug: string }[];
}

export const DOC_PAGES: DocPage[] = [
  // ── GETTING STARTED ──────────────────────────────────────────────
  {
    slug: "",
    category: "Getting Started",
    title: "Introduction",
    description:
      "Build generative user interfaces that render natively on embedded displays — without a browser, Electron, or DOM.",
    githubPath: "README.md",
    blocks: [
      {
        type: "paragraph",
        text: "OpenUI Device Kit lets an AI agent or local application stream declarative UI descriptions (OpenUI Lang) straight onto real embedded displays. Instead of rendering HTML inside a heavy webview, it compiles each streamed line into native LVGL widgets that run directly on constrained hardware.",
      },
      {
        type: "heading",
        id: "what-you-can-build",
        level: 2,
        text: "What you can build",
      },
      {
        type: "list",
        items: [
          {
            title: "Desk & agent companions",
            detail:
              "Compact displays that surface live CI status, build notifications, and local approval thresholds without cluttering your browser.",
          },
          {
            title: "Benchtop instruments & sensor panels",
            detail:
              "Pressure monitors, environmental readouts, and ultrasonic rangefinders with bounded history traces and local alarm sliders.",
          },
          {
            title: "Monochrome information terminals",
            detail:
              "Crisp 1-bit status boards and departure displays that update atomically only when a complete replacement frame passes validation.",
          },
        ],
      },
      {
        type: "heading",
        id: "rendering-pipeline",
        level: 2,
        text: "How it works",
      },
      {
        type: "paragraph",
        text: "A host streams OpenUI Lang lines over Server-Sent Events (SSE). The official @openuidev/lang-core parser validates each snapshot into a compact ASCII Frame V1 payload, which the C++17 Spectre::Panel library mounts directly as native LVGL 9.4 widgets.",
      },
      {
        type: "pipeline",
        stages: [
          { label: "OpenUI Lang", sub: "Streamed SSE" },
          { label: "Parser", sub: "@openuidev/lang-core" },
          { label: "Frame V1", sub: "Validated ASCII" },
          { label: "Spectre::Panel", sub: "C++17 LVGL 9.4" },
          { label: "Display", sub: "RGB565 / 1-bit" },
        ],
      },
      {
        type: "heading",
        id: "browser-vs-native",
        level: 2,
        text: "How it differs from browser-based generative UI",
      },
      {
        type: "table",
        headers: ["Dimension", "Browser-based GenUI", "OpenUI Device Kit"],
        rows: [
          ["Runtime", "DOM + JS engine + browser", "C++17 static library + LVGL 9.4"],
          ["Memory model", "Unbounded heap & DOM tree", "Hard caps: 8 KiB frame, 30 nodes, 5 levels"],
          ["Stream interruption", "Often flickers or resets inputs", "Apply stays locked; Retry preserves local slider edit"],
          ["Target output", "HTML / CSS", "480×360 RGB565 or 128×64 1-bit framebuffer"],
        ],
      },
      {
        type: "heading",
        id: "scope-and-boundaries",
        level: 2,
        text: "Scope and boundaries",
      },
      {
        type: "callout",
        tone: "warning",
        title: "Bounded OpenUI subset",
        text: "OpenUI Device Kit implements a focused, bounded subset of OpenUI — not arbitrary web forms, reactive state, queries, or external tool mutations. Start with Installation or Quickstart in the sidebar to run your first local interface in under two minutes.",
      },
    ],
  },
  {
    slug: "getting-started/installation",
    category: "Getting Started",
    title: "Installation",
    description:
      "System requirements, native toolchain setup, and building the LVGL 9.4 simulator with Bun and GNU Make.",
    githubPath: "README.md",
    blocks: [
      {
        type: "heading",
        id: "requirements",
        level: 2,
        text: "System requirements",
      },
      {
        type: "table",
        headers: ["Dependency", "Version / Notes", "Required for"],
        rows: [
          ["Bun (or Node.js)", "Bun 1.x or Node.js 22+", "CLI, parser, local preview server"],
          ["Git & GNU Make", "Standard POSIX toolchain", "Fetching LVGL 9.4 and building native binary"],
          ["C / C++17 Compiler", "Clang (Xcode CLT) or GCC", "Compiling Spectre::Panel and .build/panel"],
          ["CMake", "3.20+", "Embedding Spectre::Panel in a C++ app"],
        ],
      },
      {
        type: "heading",
        id: "clone-and-build",
        level: 2,
        text: "Clone and build from source",
      },
      {
        type: "code",
        language: "bash",
        filename: "Terminal",
        code: `git clone https://github.com/atharva00721/OpenUI-Device-Kit.git
cd OpenUI-Device-Kit
bun install
make deps && make -j4`,
      },
      {
        type: "callout",
        tone: "note",
        title: "No API key required for local demos",
        text: "Installing dependencies requires network access once. Both the starter preview and the interruptible fault-recovery demo run 100% locally without a model, account, or API key.",
      },
    ],
  },
  {
    slug: "getting-started/quickstart",
    category: "Getting Started",
    title: "Quickstart",
    description:
      "Stream your first OpenUI interface into the native LVGL framebuffer and run the fault-recovery drill.",
    githubPath: "README.md",
    blocks: [
      {
        type: "heading",
        id: "starter-interface",
        level: 2,
        text: "1. Stream the starter interface",
      },
      {
        type: "code",
        language: "bash",
        filename: "Terminal",
        code: `bun run start -- examples/ship-it.oui`,
      },
      {
        type: "paragraph",
        text: "Open http://127.0.0.1:4173/. This streams the starter document unchanged into LVGL: the All green heading, Tests / 188 stat, and the native Ship it button (visibly disabled because it declares no action).",
      },
      {
        type: "preview",
        title: "examples/ship-it.oui",
        source: `root = Card([h, s, b])
h = CardHeader("All green")
s = Stat("Tests", "188")
b = Button("Ship it")`,
      },
      {
        type: "heading",
        id: "fault-demo",
        level: 2,
        text: "2. Run the interruptible fault-recovery demo",
      },
      {
        type: "code",
        language: "bash",
        filename: "Terminal",
        code: `bun run start -- --fault-demo`,
      },
      {
        type: "list",
        items: [
          {
            title: "Start stream",
            detail:
              "Move the native slider from 42% to 70% while the UI is still arriving.",
          },
          {
            title: "Cut stream",
            detail:
              "Interrupt the SSE response before completion. Apply stays locked and nothing commits.",
          },
          {
            title: "Retry stream",
            detail:
              "The control arrives with a new 15% default, but your 70% local edit survives.",
          },
          {
            title: "Apply",
            detail:
              "Click Apply once after completion. The process prints APPLIED 70 locally.",
          },
        ],
      },
    ],
  },

  // ── CORE CONCEPTS ────────────────────────────────────────────────
  {
    slug: "concepts/openui-lang",
    category: "Core Concepts",
    title: "OpenUI Lang",
    description:
      "How line-oriented OpenUI declarations map to native LVGL widget trees.",
    githubPath: "COMPOSITION.md",
    blocks: [
      {
        type: "paragraph",
        text: "OpenUI Lang is a compact, line-oriented declarative grammar parsed incrementally by @openuidev/lang-core. Each line binds a symbolic identifier to a component call, with root defining the top-level container (Panel, Stack, or Card).",
      },
      {
        type: "code",
        language: "openui",
        filename: "examples/components.oui",
        code: `root = Card([h, b, d, s, p])
h = CardHeader("Release readiness")
b = Badge("All checks green", "success")
d = Divider()
s = Stat("Tests", "188")
p = Progress("Coverage", 86, 100)`,
      },
      {
        type: "preview",
        title: "examples/components.oui",
        source: `root = Card([h, b, d, s, p])
h = CardHeader("Release readiness")
b = Badge("All checks green", "success")
d = Divider()
s = Stat("Tests", "188")
p = Progress("Coverage", 86, 100)`,
      },
      {
        type: "heading",
        id: "panel-vs-stack",
        level: 2,
        text: "Panel vs Stack vs Card",
      },
      {
        type: "paragraph",
        text: "Panel(title, children) is the flat top-level convenience root used in quick control panels. Stack(children, direction, gap, title) and Card(children, variant, direction, gap) compose nested flex trees up to 5 levels deep below root.",
      },
    ],
  },
  {
    slug: "concepts/streaming-recovery",
    category: "Core Concepts",
    title: "Streaming & Recovery",
    description:
      "Incremental SSE parsing, generation tokens, fail-closed interrupts, and local edit preservation.",
    githubPath: "sdk/CONTRACT.md",
    blocks: [
      {
        type: "paragraph",
        text: "On a clean stream, @openuidev/lang-core progressively emits supported snapshots as Frame V1 records. The C++ host mounts LVGL widgets incrementally as data arrives. During an active pointer drag, layout updates are queued until release so controls never jump under the operator's finger.",
      },
      {
        type: "heading",
        id: "lifecycle",
        level: 2,
        text: "Stream state machine",
      },
      {
        type: "pipeline",
        stages: [
          { label: "begin(Fresh)", sub: "New generation token" },
          { label: "submit(END|0)", sub: "Partial · Apply locked" },
          { label: "interrupt()", sub: "Transport drop · locked" },
          { label: "begin(Retry)", sub: "Preserves local edit" },
          { label: "submit(END|1)", sub: "Final · Apply armed" },
        ],
      },
      {
        type: "heading",
        id: "guarantees",
        level: 2,
        text: "Exact recovery boundaries",
      },
      {
        type: "list",
        items: [
          {
            title: "Stale tokens are rejected",
            detail:
              "A late frame from an older generation token cannot modify an active stream.",
          },
          {
            title: "In-session edit preservation only",
            detail:
              "A local Level edit is retained only on Start::Retry for the same document_id and control_id within the current process. Start::Fresh clears local edits.",
          },
          {
            title: "Atomic read-only replacement",
            detail:
              "replace_read_only() validates a complete END|1 frame before touching the active widget tree. Invalid frames leave the last confirmed framebuffer intact.",
          },
        ],
      },
    ],
  },
  {
    slug: "concepts/validation",
    category: "Core Concepts",
    title: "Validation & Safety",
    description:
      "Hard frame bounds, ASCII encoding rules, and fail-closed guarantees.",
    githubPath: "sdk/CONTRACT.md",
    blocks: [
      {
        type: "paragraph",
        text: "Every Frame V1 snapshot is validated before mutating LVGL state. Fields are printable ASCII, unescaped, and cannot contain newline or pipe (|) characters.",
      },
      {
        type: "heading",
        id: "hard-limits",
        level: 2,
        text: "Verified hard limits",
      },
      {
        type: "table",
        headers: ["Constraint", "Limit", "Failure behavior"],
        rows: [
          ["Frame size", "8,192 bytes", "Rejected; prior tree kept"],
          ["Records per frame", "80 records", "Rejected with line number"],
          ["Composed tree nodes", "30 nodes max", "Rejected"],
          ["Nesting depth", "5 levels below root", "Rejected"],
          ["Distinct control IDs", "32 per document", "Rejected"],
          ["History samples", "1–18 integers (0–100)", "Rejected"],
          ["Badge label", "1–32 ASCII bytes", "Rejected"],
          ["Inline PNG Image", "≤ 3,000 decoded bytes, ≤ 240×240 px", "Falls back to alt label on decode error"],
        ],
      },
    ],
  },

  // ── COMPONENTS ───────────────────────────────────────────────────
  {
    slug: "components",
    category: "Components",
    title: "Component Overview",
    description:
      "Visual catalogue of all supported native LVGL 9.4 primitives in the bounded OpenUI subset.",
    githubPath: "README.md",
    blocks: [
      {
        type: "paragraph",
        text: "Every component below maps directly to native LVGL 9.4 objects in Spectre::Panel. Click any specimen to inspect its syntax, verified properties, and validation bounds.",
      },
      {
        type: "component-gallery",
      },
    ],
  },
  {
    slug: "components/panel-stack",
    category: "Components",
    title: "Panel & Stack",
    description:
      "Root and flex layout primitives for arranging children in native LVGL rows or columns.",
    githubPath: "COMPOSITION.md",
    blocks: [
      {
        type: "preview",
        title: "Stack row & column layout",
        source: `root = Stack([metrics, note], "column", "s", "LAYOUT")
metrics = Stack([power, net], "row", "m")
power = Card([TextContent("POWER", "small-heavy"), Readout("INPUT", 12.2, " V")], "outline")
net = Card([TextContent("NETWORK", "small-heavy"), Readout("LATENCY", 26, " ms")], "card")
note = TextContent("SWITCHBOARD / SAMPLE", "small")`,
      },
      {
        type: "heading",
        id: "arguments",
        level: 2,
        text: "Arguments",
      },
      {
        type: "table",
        headers: ["Argument", "Type", "Default", "Description"],
        rows: [
          ["children", "Node[]", "Required", "Child components (max 30 nodes total, 5 levels deep)"],
          ["direction", '"row" | "column"', '"column"', "Flex layout axis; row stacks below 300px viewport width"],
          ["gap", '"xs" | "s" | "m"', '"s"', "Spacing token between children"],
          ["title", "string", "Optional", "Banner title when used as root"],
        ],
      },
    ],
  },
  {
    slug: "components/card",
    category: "Components",
    title: "Card, CardHeader & Divider",
    description:
      "Visual grouping containers, card titles, and thin horizontal rules.",
    githubPath: "README.md",
    blocks: [
      {
        type: "preview",
        title: "Card with CardHeader and Divider",
        source: `root = Card([h, d, s])
h = CardHeader("All green")
d = Divider()
s = Stat("Tests", "188")`,
      },
      {
        type: "heading",
        id: "properties",
        level: 2,
        text: "Properties & validation",
      },
      {
        type: "table",
        headers: ["Component", "Arguments", "Notes & Constraints"],
        rows: [
          ["Card", '(children, variant?, direction?, gap?)', 'Variants: "outline", "card", "clear". Valid as root.'],
          ["CardHeader", "(title)", "Renders a native heading label inside Card. Printable ASCII."],
          ["Divider", "()", "Native thin horizontal rule (DIVIDER); takes no arguments."],
        ],
      },
    ],
  },
  {
    slug: "components/text",
    category: "Components",
    title: "Text & TextContent",
    description:
      "Native LVGL text labels with three compact typography scales for headers, body copy, and metadata.",
    githubPath: "sdk/CONTRACT.md",
    blocks: [
      {
        type: "preview",
        title: "TextContent typography scales",
        source: `root = Stack([Card([TextContent("SECTION LABEL", "small-heavy"), TextContent("Primary status message", "default"), TextContent("14:06 / SAMPLE TERMINAL", "small")], "outline", "column", "s")], "column", "s", "TYPOGRAPHY")`,
      },
      {
        type: "heading",
        id: "syntax",
        level: 2,
        text: "Syntax & positional arguments",
      },
      {
        type: "table",
        headers: ["Argument", "Type", "Default", "Required", "Description"],
        rows: [
          ["text", "string", "—", "Yes", "Printable ASCII string; no pipe (|) or newline characters"],
          ["style", '"default" | "small" | "small-heavy"', '"default"', "No", "Maps to Frame V1 font index 0, 1, or 2"],
        ],
      },
      {
        type: "heading",
        id: "wire-format",
        level: 2,
        text: "Wire format & constraints",
      },
      {
        type: "code",
        language: "text",
        code: `TEXT|label|font   # font: 0 (default), 1 (heading/heavy), 2 (small)`,
      },
      {
        type: "paragraph",
        text: "Text and TextContent are read-only labels. In the 128×64 monochrome profile, the renderer measures text in real LVGL fonts and rejects overflow instead of clipping.",
      },
    ],
  },
  {
    slug: "components/readout",
    category: "Components",
    title: "Readout, Stat & Metric",
    description:
      "Native label-based numeric readouts with optional engineering units.",
    githubPath: "sdk/CONTRACT.md",
    blocks: [
      {
        type: "preview",
        title: "Ambient sensor readouts",
        source: `root = Stack([Card([Readout("AMBIENT", 21.4, " C"), Readout("HUMIDITY", 46, "%")], "outline", "row", "m")], "column", "s", "READOUTS")`,
      },
      {
        type: "heading",
        id: "wire-format",
        level: 2,
        text: "Wire format & validation",
      },
      {
        type: "code",
        language: "text",
        code: `READOUT|label|number|unit`,
      },
      {
        type: "paragraph",
        text: "Stat accepts finite numbers or numeric strings. Unit may be empty. All fields must be printable ASCII without pipes or newlines.",
      },
    ],
  },
  {
    slug: "components/badge-progress",
    category: "Components",
    title: "Badge & Progress",
    description:
      "Read-only status pill badges and clamped native LVGL progress bars (lv_bar).",
    githubPath: "sdk/CONTRACT.md",
    blocks: [
      {
        type: "preview",
        title: "Badge tones & Progress bar",
        source: `root = Card([h, b, d, p])
h = CardHeader("Release readiness")
b = Badge("All checks green", "success")
d = Divider()
p = Progress("Coverage", 86, 100)`,
      },
      {
        type: "heading",
        id: "properties",
        level: 2,
        text: "Properties & bounds",
      },
      {
        type: "table",
        headers: ["Component", "Property", "Allowed values / Bounds"],
        rows: [
          ["Badge", "label", "1–32 ASCII bytes"],
          ["Badge", "tone", '"neutral" | "success" | "warning" | "danger"'],
          ["Progress", "value", "Finite number clamped to 0..max"],
          ["Progress", "max", "Positive number (default 100)"],
        ],
      },
    ],
  },
  {
    slug: "components/history",
    category: "Components",
    title: "History",
    description:
      "Bounded 0–100 bar chart (or optional native LVGL line chart via Theme) for 1–18 samples.",
    githubPath: "sdk/CONTRACT.md",
    blocks: [
      {
        type: "preview",
        title: "12-sample hourly load trace",
        source: `root = Stack([Card([History("NORMALIZED HOURLY LOAD", [17,29,38,44,39,51,66,61,69,78,52,55])], "outline")], "column", "s", "HISTORY")`,
      },
      {
        type: "table",
        headers: ["Property", "Type", "Bounds"],
        rows: [
          ["label", "string", "Printable ASCII label"],
          ["samples", "number[]", "1 to 18 integers, each 0–100"],
        ],
      },
    ],
  },
  {
    slug: "components/table",
    category: "Components",
    title: "Table, Col & ListBlock",
    description:
      "Bounded scalar tables and numbered text lists rendered as native LVGL groups.",
    githubPath: "README.md",
    blocks: [
      {
        type: "preview",
        title: "Static scalar table",
        source: `root = Stack([Table([bay, condition])], "column", "s", "STATIC TABLE")
bay = Col("Bay", ["B4", "B6"])
condition = Col("Status", ["Ready", "Queued"])`,
      },
      {
        type: "paragraph",
        text: "Table lays out rows as native labeled groups rather than an lv_table widget, and only renders complete validated tables. ListBlock / ListItem renders numbered text entries with optional subtitles (no images or actions).",
      },
    ],
  },
  {
    slug: "components/image",
    category: "Components",
    title: "Image",
    description:
      "Bounded inline base64 PNG images decoded natively via LVGL LodePNG into panel-owned memory, with automatic alt-text fallback.",
    githubPath: "sdk/CONTRACT.md",
    blocks: [
      {
        type: "heading",
        id: "syntax",
        level: 2,
        text: "Syntax & wire format",
      },
      {
        type: "code",
        language: "openui",
        filename: "examples/image.oui",
        code: `root = Card([h, img])
h = CardHeader("Sensor emblem")
img = Image("data:image/png;base64,iVBORw0KGgo...", "Sensor icon")`,
      },
      {
        type: "code",
        language: "text",
        code: `IMAGE|alt|w|h|base64`,
      },
      {
        type: "heading",
        id: "bounds",
        level: 2,
        text: "Verified bounds & fallback",
      },
      {
        type: "table",
        headers: ["Constraint", "Limit", "Notes"],
        rows: [
          ["Source format", "data:image/png;base64,... only", "Remote URLs and local file paths are rejected"],
          ["Decoded size", "≤ 3,000 bytes", "Base64 payload ≤ 4,000 bytes; record ≤ 4,080 bytes"],
          ["Dimensions", "1–240 × 1–240 px", "Bounded to fit embedded RAM"],
          ["Alt text", "1–64 ASCII bytes", "Rendered as a native label fallback if LodePNG decode fails"],
        ],
      },
    ],
  },
  {
    slug: "components/controls",
    category: "Components",
    title: "Level, Button & Apply",
    description:
      "One native LVGL slider and one explicit local @ApplyLevel() commit action per document, with in-session edit preservation across interrupted streams.",
    githubPath: "sdk/CONTRACT.md",
    blocks: [
      {
        type: "preview",
        title: "Interactive Level slider & local Apply",
        source: `root = Stack([Card([Level("DEMO LEVEL", 40), Button("Save level locally", @ApplyLevel(), "primary")], "outline", "column", "s")], "column", "s", "LOCAL CONTROL")`,
      },
      {
        type: "heading",
        id: "syntax",
        level: 2,
        text: "Syntax & positional arguments",
      },
      {
        type: "code",
        language: "openui",
        code: `fan = Level("Target airflow", 42)
apply = Apply("Apply airflow")
# Or canonical Button with explicit local action:
btn = Button("Save level locally", @ApplyLevel(), "primary")`,
      },
      {
        type: "table",
        headers: ["Component", "Argument", "Type", "Required", "Constraints & Description"],
        rows: [
          ["Level", "label", "string", "Yes", "Printable ASCII label; no pipes or newlines"],
          ["Level", "default", "number", "Yes", "Initial integer percentage clamped to 0–100"],
          ["Apply", "label", "string", "Yes", "Button label; fires local @ApplyLevel() on click after END|1"],
          ["Button", "label", "string", "Yes", "Button text; visibly disabled if no @ApplyLevel() action is bound"],
          ["Button", "action", "@ApplyLevel()", "No", "Only @ApplyLevel() is supported; omitted action renders an inert button"],
        ],
      },
      {
        type: "heading",
        id: "interaction-semantics",
        level: 2,
        text: "Interaction & streaming semantics",
      },
      {
        type: "list",
        items: [
          {
            title: "Pointer drag queuing",
            detail:
              "When the host calls pointer_active(true) during a drag, incoming layout updates are queued until release so the slider thumb never jumps under the user's finger.",
          },
          {
            title: "Interrupted streams lock Apply",
            detail:
              "While receiving partial snapshots (END|0) or after interrupt(token), Apply remains disabled and cannot emit an action.",
          },
          {
            title: "Local edit preservation on Start::Retry",
            detail:
              "If the operator moves Level from 42% to 70%, the stream drops, and the host retries the same document_id with a 15% default, the 70% local edit is preserved for that matching control_id.",
          },
          {
            title: "Synchronous local callback",
            detail:
              "Clicking Apply after END|1 invokes on_action() with { generation, document_id, control_id, action_id, value }. It never triggers an automatic external API or hardware command.",
          },
        ],
      },
      {
        type: "heading",
        id: "limitations",
        level: 2,
        text: "Validation rules & limitations",
      },
      {
        type: "callout",
        tone: "warning",
        title: "v0.1 control bounds",
        text: "Each document supports at most one Level slider and one local Apply action, and at most 32 distinct control IDs per document. Start::Fresh clears local edits. Arbitrary forms, multi-control mutations, and external tool actions are not supported.",
      },
    ],
  },

  // ── GUIDES ───────────────────────────────────────────────────────
  {
    slug: "guides/pump-bench",
    category: "Guides",
    title: "Build Pump Bench",
    description:
      "Synthetic industrial pressure monitor with outlet trace and local alarm threshold.",
    githubPath: "web/EXHIBITS.md",
    blocks: [
      {
        type: "paragraph",
        text: "Pump Bench combines inlet/outlet Readouts, a normalized History trace, and a Level + Apply alarm threshold (as a percentage of the 160 kPa sample scale). The saved threshold follows the session across scenarios.",
      },
      {
        type: "preview",
        title: "Pump Bench (Nominal scenario)",
        source: `root = Stack([sensors, trace, controls], "column", "s", "PUMP BENCH")
sensors = Card([inlet, outlet], "outline", "row", "m")
inlet = Readout("INLET PRESSURE", 86.5, " kPa")
outlet = Readout("OUTLET PRESSURE", 104.2, " kPa")
trace = Card([history], "card", "column", "s")
history = History("OUTLET TRACE / NOMINAL", [63, 63, 62, 65, 67, 64, 64, 65])
controls = Card([limit, apply], "outline", "row", "m")
limit = Level("LIMIT / % OF RANGE", 75)
apply = Apply("Save alarm limit")`,
      },
    ],
  },
  {
    slug: "guides/spectre-desk",
    category: "Guides",
    title: "Build Spectre Desk",
    description:
      "Compact CI companion display showing build stages with a local alert-level control.",
    githubPath: "web/examples.mjs",
    blocks: [
      {
        type: "paragraph",
        text: "Spectre Desk demonstrates how an agent or CI feed can stream running, failed, and passed screens while allowing the operator to adjust a local alert threshold without external mutations.",
      },
      {
        type: "preview",
        title: "Spectre Desk (Running stage)",
        source: `root = Panel("SPECTRE DESK", [task, sound, apply, step])
task = Readout("CHECKS COMPLETE", 4, "/ 6")
sound = Level("Alert level", 40)
apply = Apply("Save alert level")
step = Readout("ELAPSED SECONDS", 45, "s")`,
      },
    ],
  },
  {
    slug: "guides/departures",
    category: "Guides",
    title: "Build Departures Board",
    description:
      "Read-only monochrome transit terminal board demonstrating atomic frame replacement.",
    githubPath: "web/EXHIBITS.md",
    blocks: [
      {
        type: "paragraph",
        text: "Departures Board renders a compact, read-only schedule using nested Stack and Card rows with TextContent cells. Because it declares no Level or Apply controls, hosts can update it atomically via replace_read_only() — the prior confirmed board stays on screen until the new frame passes validation.",
      },
      {
        type: "preview",
        title: "Departures Board (Monochrome terminal)",
        monochrome: true,
        source: `root = Stack([stamp, headings, a, b, c], "column", "xs", "DEPARTURES")
stamp = TextContent("14:06 / SAMPLE TERMINAL BOARD", "small")
headings = Card([TextContent("TIME", "small-heavy"), TextContent("DESTINATION", "small-heavy"), TextContent("STATUS", "small-heavy")], "clear", "row", "s")
a = Card([TextContent("14:12", "default"), TextContent("Harbor East", "default"), TextContent("Boarding", "default")], "outline", "row", "s")
b = Card([TextContent("14:19", "default"), TextContent("Juniper", "default"), TextContent("On time", "default")], "outline", "row", "s")
c = Card([TextContent("14:24", "default"), TextContent("Old Quarry", "default"), TextContent("On time", "default")], "outline", "row", "s")`,
      },
    ],
  },
  {
    slug: "guides/sensors",
    category: "Guides",
    title: "Sensor Dashboards (HC-SR04 & BME280)",
    description:
      "Experimental LABS.md recipes for ultrasonic rangefinder and environmental monitoring.",
    githubPath: "LABS.md",
    blocks: [
      {
        type: "callout",
        tone: "warning",
        title: "Experimental replay recipes",
        text: "The HC-SR04 and BME280 recipes in examples/first-run/ use seeded replay or local JSON snapshots. They do not read physical GPIO pins or flash hardware automatically.",
      },
      {
        type: "preview",
        title: "BME280 Room Monitor",
        source: `root = Stack([env, baro], "column", "s", "BME280 ENVIRONMENT")
env = Card([Readout("TEMP", 21.4, " C"), Readout("HUMIDITY", 46, "%")], "outline", "row", "m")
baro = Card([Readout("PRESSURE", 1013, " hPa"), Progress("IAQ INDEX", 82, 100)], "card", "column", "s")`,
      },
    ],
  },

  // ── HARDWARE ─────────────────────────────────────────────────────
  {
    slug: "hardware/overview",
    category: "Hardware",
    title: "Hardware & Compatibility",
    description:
      "Verified simulator targets, headless ESP32-S3 firmware status, and 128×64 monochrome profiles.",
    githubPath: "LABS.md",
    blocks: [
      {
        type: "paragraph",
        text: "Spectre::Panel is hardware-agnostic C++17: your host initializes LVGL 9.4, display flush callbacks, input devices, and ticks. Conceptual hardware artwork on the landing page illustrates the target form factor and does not represent manufactured devices.",
      },
      {
        type: "heading",
        id: "compatibility-matrix",
        level: 2,
        text: "Compatibility matrix",
      },
      {
        type: "table",
        headers: ["Target / Profile", "Resolution & Format", "Verification status"],
        rows: [
          ["Desktop LVGL host (.build/panel)", "480×360 RGB565", "Verified on Linux & macOS"],
          ["Browser WASM bridge", "480×360 RGB565", "Verified in browser"],
          ["Compact color viewports", "200–1024 × 180–1024", "Offscreen LVGL tests (320×240, 240×240)"],
          ["128×64 Monochrome profile", "128×64 LVGL I1 (1,024 B)", "Verified via make mono-check (PPM output)"],
          ["ESP32-S3 reference firmware", "Headless USB CDC", "Compiled in ESP-IDF CI; discards pixels; untested on physical display"],
        ],
      },
    ],
  },

  // ── API REFERENCE ────────────────────────────────────────────────
  {
    slug: "api/cpp-sdk",
    category: "API Reference",
    title: "C++ SDK (Spectre::Panel)",
    description:
      "Embedding Spectre::Panel via CMake, lifecycle management, streaming methods, and action callbacks.",
    githubPath: "docs/embed.md",
    blocks: [
      {
        type: "heading",
        id: "cmake",
        level: 2,
        text: "1. Link with CMake",
      },
      {
        type: "code",
        language: "cmake",
        filename: "CMakeLists.txt",
        code: `add_subdirectory(path/to/spectre-panel)
add_executable(my-app main.cpp)
target_link_libraries(my-app PRIVATE spectre_panel lvgl::lvgl)`,
      },
      {
        type: "heading",
        id: "methods",
        level: 2,
        text: "2. Public methods",
      },
      {
        type: "table",
        headers: ["Method", "Signature", "Behavior"],
        rows: [
          ["attach", "attach(lv_obj_t* parent, Viewport vp = {480, 360})", "Creates owned LVGL child container. Detach before destroying parent."],
          ["detach", "detach()", "Deletes only the panel-owned LVGL child."],
          ["begin", "begin(id, Start::Fresh | Start::Retry, token)", "Opens a generation; Retry preserves matching local Level edit."],
          ["submit", "submit(token, FrameV1{records})", "Feeds partial (END|0) or final (END|1) snapshot."],
          ["interrupt", "interrupt(token)", "Marks active stream interrupted; keeps Apply locked."],
          ["replace_read_only", "replace_read_only(id, FrameV1, token)", "Atomic validated replacement for END|1 read-only frames."],
          ["set_theme", "set_theme(Theme)", "Applies 24-bit RGB tokens, radius 0–24, optional line charts."],
          ["on_action", "on_action(ctx, callback)", "Synchronous local callback on Apply after END|1."],
        ],
      },
      {
        type: "heading",
        id: "example",
        level: 2,
        text: "3. Minimal C++ integration",
      },
      {
        type: "code",
        language: "cpp",
        filename: "main.cpp",
        code: `#include <spectre/panel.hpp>
#include "lvgl.h"

spectre::Panel panel;
panel.attach(lv_display_get_screen_active(display));

spectre::Generation token = 0;
if (panel.begin("ship-it", spectre::Start::Fresh, token)) {
  panel.submit(token, spectre::FrameV1{
    "BEGIN|ALL GREEN\\n"
    "READOUT|Tests|188|\\n"
    "END|1\\n"
  });
}

panel.detach();`,
      },
    ],
  },
  {
    slug: "api/frame-v1",
    category: "API Reference",
    title: "Frame V1 Wire Format",
    description:
      "Line-delimited ASCII record specification consumed by Spectre::Panel.",
    githubPath: "sdk/CONTRACT.md",
    blocks: [
      {
        type: "paragraph",
        text: "Frame V1 is a versioned ASCII record format for trusted, pre-validated frames: BEGIN|title, zero or more widget records, and END|0 (partial) or END|1 (final). Hosts supply their own transport framing, auth, and integrity.",
      },
      {
        type: "table",
        headers: ["Record", "Wire Form"],
        rows: [
          ["Readout", "READOUT|label|number|unit"],
          ["History", "HISTORY|label|v1|v2... (1–18 ints, 0–100)"],
          ["Level", "LEVEL|stable-id|label|default"],
          ["Apply", "APPLY|label"],
          ["Text", "TEXT|label|font (0, 1, 2)"],
          ["Inert Button", "INERT|label"],
          ["Divider", "DIVIDER"],
          ["Badge", "BADGE|label|tone"],
          ["Progress", "PROGRESS|label|value|max"],
          ["Image", "IMAGE|alt|w|h|base64"],
        ],
      },
    ],
  },

  // ── CLI REFERENCE ────────────────────────────────────────────────
  {
    slug: "cli/overview",
    category: "CLI Reference",
    title: "openui-lvgl CLI",
    description:
      "Validate OpenUI Lang documents, inspect Frame V1 output, and launch local LVGL previews.",
    githubPath: "bin/openui-lvgl.mjs",
    blocks: [
      {
        type: "code",
        language: "bash",
        filename: "Terminal",
        code: `bunx openui-lvgl validate examples/ship-it.oui
bunx openui-lvgl frame examples/ship-it.oui
bunx openui-lvgl preview examples/ship-it.oui --port 4173
bunx openui-lvgl fault-demo --port 4173`,
      },
      {
        type: "heading",
        id: "commands",
        level: 2,
        text: "Commands",
      },
      {
        type: "table",
        headers: ["Command", "Input / Flags", "Native binary required?"],
        rows: [
          ["validate", "<file.oui | -> (max 64 KiB)", "No"],
          ["frame", "<file.oui | -> (max 64 KiB)", "No"],
          ["preview", "<file.oui> [--port N]", "Yes (.build/panel)"],
          ["fault-demo", "[--port N]", "Yes (.build/panel)"],
          ["--help / --version", "None", "No"],
        ],
      },
      {
        type: "heading",
        id: "exit-codes",
        level: 2,
        text: "Exit codes",
      },
      {
        type: "table",
        headers: ["Code", "Meaning"],
        rows: [
          ["0", "Success"],
          ["1", "Validation error, invalid flag, or input > 64 KiB"],
          ["2", "Native LVGL binary missing (run make deps && make -j4)"],
        ],
      },
    ],
  },
];

export const DOC_NAV: NavCategory[] = [
  {
    title: "Getting Started",
    items: [
      { title: "Introduction", slug: "" },
      { title: "Installation", slug: "getting-started/installation" },
      { title: "Quickstart", slug: "getting-started/quickstart" },
    ],
  },
  {
    title: "Core Concepts",
    items: [
      { title: "OpenUI Lang", slug: "concepts/openui-lang" },
      { title: "Streaming & Recovery", slug: "concepts/streaming-recovery" },
      { title: "Validation & Safety", slug: "concepts/validation" },
    ],
  },
  {
    title: "Components",
    items: [
      { title: "Overview", slug: "components" },
      { title: "Panel & Stack", slug: "components/panel-stack" },
      { title: "Card, CardHeader & Divider", slug: "components/card" },
      { title: "Text & TextContent", slug: "components/text" },
      { title: "Readout, Stat & Metric", slug: "components/readout" },
      { title: "Badge & Progress", slug: "components/badge-progress" },
      { title: "History", slug: "components/history" },
      { title: "Table, Col & ListBlock", slug: "components/table" },
      { title: "Image", slug: "components/image" },
      { title: "Level, Button & Apply", slug: "components/controls" },
    ],
  },
  {
    title: "Guides",
    items: [
      { title: "Pump Bench", slug: "guides/pump-bench" },
      { title: "Spectre Desk", slug: "guides/spectre-desk" },
      { title: "Departures Board", slug: "guides/departures" },
      { title: "Sensor Dashboards", slug: "guides/sensors" },
    ],
  },
  {
    title: "Hardware",
    items: [{ title: "Hardware & Compatibility", slug: "hardware/overview" }],
  },
  {
    title: "API Reference",
    items: [
      { title: "C++ SDK (Spectre::Panel)", slug: "api/cpp-sdk" },
      { title: "Frame V1 Wire Format", slug: "api/frame-v1" },
    ],
  },
  {
    title: "CLI Reference",
    items: [{ title: "openui-lvgl CLI", slug: "cli/overview" }],
  },
];

export function getDocBySlug(slug: string): DocPage | undefined {
  return DOC_PAGES.find((p) => p.slug === slug);
}

export function getPrevNext(slug: string): {
  prev: { title: string; slug: string } | null;
  next: { title: string; slug: string } | null;
} {
  const flat = DOC_NAV.flatMap((c) => c.items);
  const idx = flat.findIndex((i) => i.slug === slug);
  if (idx === -1) return { prev: null, next: null };
  return {
    prev: idx > 0 ? flat[idx - 1] : null,
    next: idx < flat.length - 1 ? flat[idx + 1] : null,
  };
}
