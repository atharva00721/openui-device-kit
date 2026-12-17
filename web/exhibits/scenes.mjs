// First-fold stills use the same LVGL WASM host as the working exhibits.
// Each source is a local sample, not an active account/agent/device.

export const scenes={
  agent:{
    theme:1,
    source:[
      'root = Stack([progress, history, stage], "column", "s", "AGENT PROGRESS")',
      'progress = Card([Readout("CHECKS COMPLETE", 4, " / 6"), Readout("ELAPSED", 45, " s")], "outline", "row", "m")',
      'history = Card([History("RECENT CHECK DURATIONS", [22,38,32,51,44,35,47,64])], "card")',
      'stage = TextContent("RUNNING / SAMPLE BUILD", "small-heavy")',
    ].join('\n')
  },
  room:{
    theme:3,
    source:[
      'root = Stack([readings, control], "column", "s", "ROOM CONTROL")',
      'readings = Card([Readout("TEMPERATURE", 22.4, " C"), Readout("HUMIDITY", 46, "%")], "outline", "row", "m")',
      'control = Card([Level("LIGHT PRESET", 64), Apply("Save preset locally")], "card", "column", "s")',
    ].join('\n')
  },
  system:{
    theme:2,
    source:[
      'root = Stack([load, trace, note], "column", "s", "SYSTEM MONITOR")',
      'load = Card([Readout("CPU", 39, "%"), Readout("MEMORY", 61, "%")], "outline", "row", "m")',
      'trace = Card([History("RECENT CPU LOAD", [17,27,50,35,72,48,32,39])], "card")',
      'note = TextContent("SAMPLE TELEMETRY / LOCAL REPLAY", "small-heavy")',
    ].join('\n')
  },
  review:{
    theme:1,
    source:[
      'root = Stack([decision, queue], "column", "s", "NEEDS REVIEW")',
      'decision = Card([TextContent("Review display layout", "large-heavy"), TextContent("Session A-14 / sample handoff"), TextContent("Decision stays with the operator.", "small")], "outline", "column", "s")',
      'queue = Card([Readout("NEEDS YOU", 1, ""), Readout("BLOCKED ON CI", 1, ""), Readout("FINISHED", 1, "")], "card", "row", "m")',
    ].join('\n')
  }
};
