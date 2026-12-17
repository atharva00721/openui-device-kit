const ascii=(s,length)=>s.replace(/[^ -~]/g,' ').slice(0,length);
const q=s=>JSON.stringify(s);

// A pure OpenUI authoring function; any supported frontend may choose to render it.
export function attentionDocument(rows) {
  const title=rows['needs-you'].length?'NEEDS ME':rows.stale.length?'FEED NEEDS REFRESH':'YOU ARE CAUGHT UP';
  const top=rows['needs-you'][0];
  return [
    'root = Stack([title, counts, context], "column", "m")',
    'title = TextContent('+q(title)+', "large-heavy")',
    'counts = Stack([human, ci, done], "row", "s")',
    'human = Readout("NEEDS YOU", '+rows['needs-you'].length+', "")',
    'ci = Readout("BLOCKED", '+rows['blocked-ci'].length+', "")',
    'done = Readout("FINISHED", '+rows.finished.length+', "")',
    'context = Card([label, reason], "outline", "column", "s")',
    'label = TextContent('+q(top?ascii(top.title,48):rows.stale.length?'Waiting for a fresh update':'Nothing is waiting on you')+', "large-heavy")',
    'reason = TextContent('+q(top?ascii(top.decision,64):'Read-only simulated feed')+', "small")'
  ].join('\n');
}
