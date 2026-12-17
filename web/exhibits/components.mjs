// Each preview is an ordinary OpenUI document using supported components.
export const components={
  readouts:{
    label:'Readout',
    note:'Show current values with labels and units. These are fixture readings.',
    theme:1,
    source:'root = Stack([Card([Readout("AMBIENT", 21.4, " C"), Readout("HUMIDITY", 46, "%")], "outline", "row", "m")], "column", "s", "READOUTS")'
  },
  history:{
    label:'History',
    note:'Render a bounded 0–100 history as native LVGL bars.',
    theme:2,
    source:'root = Stack([Card([History("NORMALIZED HOURLY LOAD", [17,29,38,44,39,51,66,61,69,78,52,55])], "outline"), TextContent("12 LOCAL SAMPLES")], "column", "s", "HISTORY")'
  },
  layout:{
    label:'Stack and Card',
    note:'Group related information into native row or column layouts.',
    theme:3,
    source:[
      'root = Stack([metrics, note], "column", "s", "LAYOUT")',
      'metrics = Stack([power, net], "row", "m")',
      'power = Card([TextContent("POWER", "small-heavy"), Readout("INPUT", 12.2, " V"), Readout("DRAW", 780, " mA")], "outline")',
      'net = Card([TextContent("NETWORK", "small-heavy"), Readout("LATENCY", 26, " ms"), Readout("UPTIME", 84, " min")], "card")',
      'note = TextContent("SWITCHBOARD / SAMPLE", "small")',
    ].join('\n')
  },
  tables:{
    label:'Table and Col',
    note:'Static cells stay paired with their column labels. The native renderer lays out the rows as labeled groups.',
    theme:1,
    source:[
      'root = Stack([Table([bay, condition])], "column", "s", "STATIC TABLE")',
      'bay = Col("Bay", ["B4", "B6"])',
      'condition = Col("Status", ["Ready", "Queued"])',
    ].join('\n')
  },
  controls:{
    label:'Level and Apply',
    note:'Edit a native slider, then explicitly save one local value. There is no hardware command.',
    theme:2,
    source:'root = Stack([Card([Level("DEMO LEVEL", 40), Button("Save level locally", @ApplyLevel(), "primary")], "outline", "column", "s")], "column", "s", "LOCAL CONTROL")'
  }
};
