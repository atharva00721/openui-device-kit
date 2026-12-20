// The browser bundle embeds these exact inputs; the picker never fetches examples.
import shipIt from '../examples/ship-it.oui';
import judgeStream from '../examples/renderer-judge/stream.oui';
import components from '../examples/components.oui';
import image from '../examples/image.oui';
import stationStatus from '../examples/station-status.oui';
import releaseChecklist from '../examples/release-checklist.oui';
import fanSettings from '../examples/fan-settings.oui';
import incidentSummary from '../examples/incident-summary.oui';
import serviceHandoff from '../examples/service-handoff.oui';
import dispatchHandoff from '../examples/dispatch-handoff.oui';
import audioBooth from '../examples/audio-booth.oui';
import printProof from '../examples/print-proof.oui';
import museumVisit from '../examples/museum-visit.oui';
import greenhouseLight from '../examples/greenhouse-light.oui';

import chessStudy from '../examples/chess-study.oui';
import tideNotebook from '../examples/tide-notebook.oui';
import repairCafe from '../examples/repair-cafe.oui';

const example = (label, source) => Object.freeze({ label, source: source.trim() });

export const EXAMPLES = Object.freeze({
  'ship-it': example('ship-it.oui', shipIt),
  'renderer-judge': example('renderer-judge/stream.oui', judgeStream),
  'station-status': example('Workshop status dashboard', stationStatus),
  'release-checklist': example('Release checklist', releaseChecklist),
  'fan-settings': example('Bench fan settings', fanSettings),
  'incident-summary': example('Sensor incident summary', incidentSummary),
  'service-handoff': example('Service handoff', serviceHandoff),
  'dispatch-handoff': example('Warehouse dispatch handoff', dispatchHandoff),
  'audio-booth': example('Podcast booth monitor', audioBooth),
  'print-proof': example('Print proof station', printProof),
  'museum-visit': example('Museum visit planner', museumVisit),
  'greenhouse-light': example('Greenhouse light plan', greenhouseLight),
  'chess-study': example('Chess endgame study', chessStudy),
  'tide-notebook': example('Tide field notebook', tideNotebook),
  'repair-cafe': example('Repair cafe bench card', repairCafe),
  components: example('Component preview', components),
  image: example('Inline PNG preview', image),
});
