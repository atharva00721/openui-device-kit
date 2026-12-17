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

const example = (label, source) => Object.freeze({ label, source: source.trim() });

export const EXAMPLES = Object.freeze({
  'ship-it': example('ship-it.oui', shipIt),
  'renderer-judge': example('renderer-judge/stream.oui', judgeStream),
  'station-status': example('Workshop status dashboard', stationStatus),
  'release-checklist': example('Release checklist', releaseChecklist),
  'fan-settings': example('Bench fan settings', fanSettings),
  'incident-summary': example('Sensor incident summary', incidentSummary),
  'service-handoff': example('Service handoff', serviceHandoff),
  components: example('Component preview', components),
  image: example('Inline PNG preview', image),
});
