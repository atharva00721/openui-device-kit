export interface ExampleItem {
  id: string;
  name: string;
  category: string;
  hardwareStatus: "Verified desktop / WASM" | "Experimental lab recipe (untested on physical display)";
  description: string;
  source: string;
  image?: string;
}

export const HERO_RECOVERY_PROGRAM = [
  'root = Panel("AIRFLOW CONTROL", [temp, fan, apply, trace])',
  'temp = Readout("CHAMBER TEMP", 24.6, " C")',
  'fan = Level("Target airflow", 42)',
  'apply = Apply("Apply airflow")',
  'trace = History("LAST 6 SAMPLES", [28, 34, 41, 42, 46, 44])',
].join("\n");

export const HERO_RECOVERY_RETRY = HERO_RECOVERY_PROGRAM.replace(
  'airflow", 42',
  'airflow", 15'
);

export const SHIP_IT_PROGRAM = [
  "root = Card([h, s, b])",
  'h = CardHeader("All green")',
  's = Stat("Tests", "188")',
  'b = Button("Ship it")',
].join("\n");

export const RELEASE_READINESS_PROGRAM = [
  "root = Card([h, b, d, s, p])",
  'h = CardHeader("Release readiness")',
  'b = Badge("All checks green", "success")',
  "d = Divider()",
  's = Stat("Tests", "188")',
  'p = Progress("Coverage", 86, 100)',
].join("\n");

export const EXAMPLES: ExampleItem[] = [
  {
    id: "pump-bench",
    name: "Pump Bench",
    category: "Industrial measurement instrument",
    hardwareStatus: "Verified desktop / WASM",
    description:
      "Three synthetic pressure scenarios with an outlet trace and a live alarm threshold slider saved through a native LVGL Apply action.",
    image: "/images/example-pump-bench.jpg",
    source: [
      'root = Stack([sensors, trace, controls], "column", "s", "PUMP BENCH")',
      'sensors = Card([inlet, outlet], "outline", "row", "m")',
      'inlet = Readout("INLET PRESSURE", 86.5, " kPa")',
      'outlet = Readout("OUTLET PRESSURE", 104.2, " kPa")',
      'trace = Card([history], "card", "column", "s")',
      'history = History("OUTLET TRACE / NOMINAL", [63, 63, 62, 65, 67, 64, 64, 65])',
      'controls = Card([limit, apply], "outline", "row", "m")',
      'limit = Level("LIMIT / % OF RANGE", 75)',
      'apply = Apply("Save alarm limit")',
    ].join("\n"),
  },
  {
    id: "spectre-desk",
    name: "Spectre Desk",
    category: "Compact agent companion display",
    hardwareStatus: "Verified desktop / WASM",
    description:
      "Local CI build companion that streams running, failed, and passed stages while letting the operator adjust the local alert level.",
    source: [
      'root = Panel("SPECTRE DESK", [task, sound, apply, step])',
      'task = Readout("CHECKS COMPLETE", 4, "/ 6")',
      'sound = Level("Alert level", 40)',
      'apply = Apply("Save alert level")',
      'step = Readout("ELAPSED SECONDS", 45, "s")',
    ].join("\n"),
  },
  {
    id: "departures",
    name: "Departures Board",
    category: "Monochrome information terminal",
    hardwareStatus: "Verified desktop / WASM",
    description:
      "Read-only transit terminal board rendered through the same incremental SSE decoder. The prior confirmed frame holds until a complete replacement validates.",
    source: [
      'root = Stack([stamp, headings, a, b, c], "column", "xs", "DEPARTURES")',
      'stamp = TextContent("14:06 / SAMPLE TERMINAL BOARD", "small")',
      'headings = Card([TextContent("TIME", "small-heavy"), TextContent("DESTINATION", "small-heavy"), TextContent("STATUS", "small-heavy")], "clear", "row", "s")',
      'a = Card([TextContent("14:12", "default"), TextContent("Harbor East", "default"), TextContent("Boarding", "default")], "outline", "row", "s")',
      'b = Card([TextContent("14:19", "default"), TextContent("Juniper", "default"), TextContent("On time", "default")], "outline", "row", "s")',
      'c = Card([TextContent("14:24", "default"), TextContent("Old Quarry", "default"), TextContent("On time", "default")], "outline", "row", "s")',
    ].join("\n"),
  },
  {
    id: "hcsr04-sensor",
    name: "HC-SR04 Distance Sensor",
    category: "Exposed microcontroller module",
    hardwareStatus: "Experimental lab recipe (untested on physical display)",
    description:
      "Ultrasonic rangefinder readout and bounded history trace designed for headless ESP32-S3 experiments in LABS.md.",
    image: "/images/example-sensors.jpg",
    source: [
      'root = Panel("HC-SR04 RANGE", [dist, hist, thresh, apply])',
      'dist = Readout("DISTANCE", 48.2, " cm")',
      'hist = History("ECHO SAMPLES", [52, 50, 49, 48, 48, 47])',
      'thresh = Level("Proximity alert", 35)',
      'apply = Apply("Save threshold")',
    ].join("\n"),
  },
  {
    id: "bme280-env",
    name: "BME280 Environment",
    category: "Exposed microcontroller module",
    hardwareStatus: "Experimental lab recipe (untested on physical display)",
    description:
      "Ambient temperature, relative humidity, and barometric pressure dashboard for experimental sensor recipes.",
    source: [
      'root = Stack([env, baro], "column", "s", "BME280 ENVIRONMENT")',
      'env = Card([Readout("TEMP", 21.4, " C"), Readout("HUMIDITY", 46, "%")], "outline", "row", "m")',
      'baro = Card([Readout("PRESSURE", 1013, " hPa"), Progress("IAQ INDEX", 82, 100)], "card", "column", "s")',
    ].join("\n"),
  },
];

export const COMPONENT_SPECIMENS = [
  {
    id: "readouts",
    name: "Readout & Stat",
    primitives: "Readout, Stat, Metric",
    note: "Native label-based numeric readouts with units. Accepts finite numbers or numeric strings.",
    source:
      'root = Stack([Card([Readout("AMBIENT", 21.4, " C"), Readout("HUMIDITY", 46, "%")], "outline", "row", "m")], "column", "s", "READOUTS")',
  },
  {
    id: "history",
    name: "History",
    primitives: "History (1–18 samples)",
    note: "Bounded 0–100 bar chart rendered natively with LVGL bars.",
    source:
      'root = Stack([Card([History("NORMALIZED HOURLY LOAD", [17,29,38,44,39,51,66,61,69,78,52,55])], "outline"), TextContent("12 LOCAL SAMPLES", "small")], "column", "s", "HISTORY")',
  },
  {
    id: "status",
    name: "Badge, Divider & Progress",
    primitives: "Badge, Divider, Progress",
    note: "Read-only pill badges (neutral, success, warning, danger), thin horizontal rules, and clamped lv_bar progress indicators.",
    source: RELEASE_READINESS_PROGRAM,
  },
  {
    id: "tables",
    name: "Table & Col",
    primitives: "Table, Col",
    note: "Bounded scalar tables laid out as native labeled groups. Complete validated tables only.",
    source: [
      'root = Stack([Table([bay, condition])], "column", "s", "STATIC TABLE")',
      'bay = Col("Bay", ["B4", "B6"])',
      'condition = Col("Status", ["Ready", "Queued"])',
    ].join("\n"),
  },
  {
    id: "controls",
    name: "Level & Apply",
    primitives: "Level, Button, Apply",
    note: "One native slider and a single local @ApplyLevel() action per document. A button without an action is visibly disabled.",
    source:
      'root = Stack([Card([Level("DEMO LEVEL", 40), Button("Save level locally", @ApplyLevel(), "primary")], "outline", "column", "s")], "column", "s", "LOCAL CONTROL")',
  },
];
