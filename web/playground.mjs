import { panel, preflightDocument, streamDocument } from './core.mjs';

const $ = id => document.getElementById(id);
const screen = $('screen');
const ctx = screen.getContext('2d', { alpha: false });
const rgba = ctx.createImageData(480, 360);
const source = $('source');
const picker = $('example');
const streamBtn = $('streamBtn');
const cutBtn = $('cutBtn');
const retryBtn = $('retryBtn');
const diagnostic = $('diagnostic');
const speed = $('streamSpeed');
const eventLog = $('eventLog');
const speeds = new Map([['slow', 0.5], ['normal', 1], ['fast', 2]]);
const pauseAtSpeed = ms => delay(ms / (speeds.get(speed.value) ?? 1));
const delay = ms => new Promise(r => setTimeout(r, ms));

const EXAMPLES = {
  'ship-it': {
    label: 'ship-it.oui',
    source: [
      'root = Card([h, s, b])',
      'h = CardHeader("All green")',
      's = Stat("Tests", "188")',
      'b = Button("Ship it")',
    ].join('\n'),
  },
  'renderer-judge': {
    label: 'renderer-judge/stream.oui',
    source: [
      'root = Panel("WORKBENCH AIR", [metric, control, action, chart])',
      'metric = Readout("AIRFLOW", 42, "%")',
      'control = Level("Target airflow", 42)',
      'action = Apply("Apply to simulator")',
      'chart = History("RECENT READINGS", [17, 26, 28, 48, 56, 67, 63, 78])',
    ].join('\n'),
  },
};

let device = null;
let seq = 0;
let phase = 'boot'; // boot | streaming | interrupted | ready | error
let streaming = false;
let cutCurrent = null;
let pointer = null;
let lastPoint = [0, 0];
let charsSent = 0;
let charsTotal = 0;
let linesReceived = 0;
let linesTotal = 0;
let lastUI = '';
let observedCommits = 0;

function logEvent(command, detail) {
  const event = document.createElement('li');
  const name = document.createElement('strong');
  name.textContent = command;
  event.append(name, ' · ' + detail);
  if (eventLog.children.length >= 16) eventLog.firstElementChild.remove();
  eventLog.append(event);
  eventLog.scrollTop = eventLog.scrollHeight;
}

const setText = (id, value) => {
  const el = $(id);
  if (el && el.textContent !== String(value)) el.textContent = String(value);
};

function setDiagnostic(message = '', bad = false) {
  setText('diagnostic', message);
  diagnostic.classList.toggle('bad', bad);
}

function update() {
  if (!device) return;
  const { level, ready, applied, commits, failed, touched } = device.state();
  if (commits > observedCommits) logEvent('APPLIED', `Native value ${applied}% · ${commits} local action${commits === 1 ? '' : 's'}`);
  observedCommits = commits;
  const hasSlider = Boolean(device.slider());
  const hasAction = Boolean(device.action());
  const key = [
    phase, streaming, level, ready, applied, commits, failed, touched,
    hasSlider, hasAction, charsSent, charsTotal, linesReceived, linesTotal,
  ].join('|');
  if (key === lastUI) return;
  lastUI = key;

  const signal = phase === 'interrupted' || failed
    ? 'interrupted'
    : phase === 'error'
      ? 'failed'
      : streaming || phase === 'boot'
        ? 'receiving'
        : 'passed';
  document.body.dataset.signal = signal;

  streamBtn.disabled = phase === 'boot' || phase === 'error';
  cutBtn.disabled = !streaming;
  retryBtn.disabled = phase === 'boot' || phase === 'error';

  const statusText = phase === 'error'
    ? 'UNAVAILABLE'
    : streaming
      ? 'STREAMING'
      : phase === 'interrupted' || failed
        ? 'INTERRUPTED · LOCKED'
        : commits > 0
          ? 'APPLIED'
          : phase === 'ready'
            ? 'COMPLETE'
            : 'READY';
  setText('statusTag', statusText);
  $('statusTag').classList.toggle('bad', phase === 'interrupted' || failed || phase === 'error');

  if (streaming) {
    setText('streamProgress', `${linesReceived}/${linesTotal} lines · ${charsSent}/${charsTotal} chars`);
  } else if (phase === 'interrupted' || failed) {
    setText('streamProgress', `Cut at ${linesReceived}/${linesTotal} lines — Apply locked`);
  } else if (phase === 'ready') {
    setText('streamProgress', `${linesTotal} lines rendered in LVGL`);
  } else {
    setText('streamProgress', '');
  }

  const applyStatus = failed
    ? 'Locked (cut)'
    : streaming
      ? 'Locked (streaming)'
      : hasAction
        ? (ready ? (commits > 0 ? `Applied (${applied}%)` : 'Ready') : 'Locked')
        : 'None';
  setText('applyState', applyStatus);
  setText('levelValue', level < 0 ? '—' : `${level}%`);
  setText('commitCount', commits);

  $('input').hidden = level < 0 || !hasSlider;
  if (level >= 0 && $('value').value !== String(level)) $('value').value = String(level);
  $('accessibleApply').hidden = !ready || !hasAction;
}

function cancelStream() {
  const id = ++seq;
  if (pointer !== null) {
    lastPoint = [0, 0];
    release();
  }
  cutCurrent = null;
  streaming = false;
  return id;
}

async function startStream(retry = false) {
  if (!device) return;
  const fixture = EXAMPLES['renderer-judge'].source;
  // Only the untouched recovery example gets a deliberate new default.
  // Preserve edited documents on retry, including edits to this example.
  const changeDefault = retry && phase === 'interrupted' && picker.value === 'renderer-judge'
    && source.value.trim() === fixture;
  if (changeDefault) source.value = fixture.replace('Level("Target airflow", 42)', 'Level("Target airflow", 15)');
  const text = source.value;
  let trimmed;
  try {
    trimmed = preflightDocument(text);
  } catch (error) {
    setDiagnostic(`OpenUI rejected (display unchanged): ${error.message}`, true);
    return;
  }
  const nextLinesTotal = trimmed.split('\n').length;
  const nextCharsTotal = trimmed.length + 1;
  let previewLogged = false;

  let cutResolve = null;
  const cutPromise = new Promise(resolve => { cutResolve = resolve; });

  const run = cancelStream();
  streaming = true;
  cutCurrent = cutResolve;
  phase = 'streaming';
  charsSent = 0;
  charsTotal = nextCharsTotal;
  linesReceived = 0;
  linesTotal = nextLinesTotal;
  setDiagnostic(retry ? 'Retrying stream…' : 'Streaming OpenUI chunks into LVGL…', false);
  update();

  try {
    const outcome = await streamDocument(device, text, {
      retry,
      cut: cutPromise,
      onControl(command) {
        if (seq !== run) return;
        if (command === 'RESET') {
          eventLog.replaceChildren();
          observedCommits = 0;
          logEvent(command, 'Fresh stream · Apply locked');
        } else if (command === 'RETRY') {
          logEvent(command, changeDefault ? 'New sample default: 15%' : 'Replay the current document');
        } else if (command === 'FAIL') {
          const { level, commits } = device.state();
          logEvent(command, `Apply locked · ${level < 0 ? 'no slider' : `local value ${level}%`} · ${commits} local actions`);
        }
      },
      onChunk(sent, total, completeLines) {
        if (seq !== run) return;
        charsSent = sent;
        charsTotal = total;
        linesReceived = completeLines;
        update();
      },
      onSource() {
        if (seq !== run) return;
        if (!previewLogged && !device.state().ready) {
          previewLogged = true;
          logEvent('PREVIEW', 'Native frame sent before completion');
        }
        update();
      },
      pause: pauseAtSpeed,
      current: () => seq === run,
    });
    if (seq !== run) return;
    streaming = false;
    cutCurrent = null;
    if (outcome === 'interrupted') {
      phase = 'interrupted';
      setDiagnostic('Stream cut mid-way. LVGL entered the interrupted state and locked Apply. Click Retry to recover.', true);
    } else if (outcome === 'ready') {
      phase = 'ready';
      const { level } = device.state();
      logEvent('DONE', level < 0 ? 'Final native frame' : `Final native frame · local value ${level}%`);
      setDiagnostic(retry ? 'Retry complete. Frame rendered in LVGL (local edits preserved).' : 'Stream complete. Rendered natively in LVGL.', false);
    }
  } catch (error) {
    if (seq !== run) return;
    streaming = false;
    cutCurrent = null;
    phase = device.state().failed ? 'interrupted' : 'ready';
    setDiagnostic(`Stream failed: ${error.message}`, true);
  }
  update();
}

function locate(event) {
  const rect = screen.getBoundingClientRect();
  return [
    (event.clientX - rect.left) * 480 / rect.width,
    (event.clientY - rect.top) * 360 / rect.height,
  ];
}

function release() {
  if (pointer === null || !device) return;
  pointer = null;
  device.point(...lastPoint, false);
  update();
}

function clickCanvas(x, y) {
  if (!device || pointer !== null || !Number.isFinite(x) || !Number.isFinite(y)) return;
  device.point(x, y, true);
  device.point(x, y, false);
  update();
}

function setLevel(value) {
  if (!device) return;
  const s = device.slider();
  if (!s) return;
  const clamped = Math.min(100, Math.max(0, Number(value)));
  clickCanvas(s.left + (s.right - s.left) * clamped / 100, s.y);
}

function applyAction() {
  if (!device) return;
  const a = device.action();
  if (a && device.state().ready) clickCanvas(a.x, a.y);
}

function failBoot(error) {
  console.error(error);
  phase = 'error';
  streaming = false;
  setText('statusTag', 'UNAVAILABLE');
  $('statusTag').classList.add('bad');
  setDiagnostic(`Could not start the LVGL WASM runtime: ${error.message}`, true);
  streamBtn.disabled = true;
  cutBtn.disabled = true;
  retryBtn.disabled = true;
}

async function boot() {
  if (!source.value.trim()) source.value = EXAMPLES['ship-it'].source;
  const response = await fetch(new URL('../panel.wasm', import.meta.url));
  if (!response.ok) throw Error(`WASM HTTP ${response.status}`);
  device = await panel(await response.arrayBuffer());
  device.theme?.(1);

  let last = performance.now();
  function paint(now) {
    if (phase === 'error') return;
    if (device.tick(Math.max(1, Math.min(120, Math.round(now - last))), rgba.data)) {
      ctx.putImageData(rgba, 0, 0);
    }
    last = now;
    update();
    requestAnimationFrame(paint);
  }
  requestAnimationFrame(paint);

  screen.onpointerdown = event => {
    if (pointer !== null || event.button !== 0) return;
    pointer = event.pointerId;
    lastPoint = locate(event);
    screen.setPointerCapture(pointer);
    device.point(...lastPoint, true);
    update();
  };
  screen.onpointermove = event => {
    if (event.pointerId !== pointer) return;
    lastPoint = locate(event);
    device.point(...lastPoint, true);
    update();
  };
  screen.onpointerup = event => {
    if (event.pointerId !== pointer) return;
    lastPoint = locate(event);
    release();
  };
  screen.onlostpointercapture = screen.onpointercancel = event => {
    if (event.pointerId !== pointer) return;
    lastPoint = [0, 0];
    release();
  };
  screen.onkeydown = event => {
    const state = device.state();
    if (['ArrowLeft', 'ArrowRight'].includes(event.key) && state.level >= 0) {
      event.preventDefault();
      setLevel(state.level + (event.key === 'ArrowLeft' ? -5 : 5));
    }
    if (event.key === 'Enter' && !event.repeat && state.ready) {
      event.preventDefault();
      applyAction();
    }
  };

  $('value').oninput = event => setLevel(event.currentTarget.valueAsNumber);
  $('accessibleApply').onclick = applyAction;

  streamBtn.onclick = () => startStream(false);
  cutBtn.onclick = () => { cutCurrent?.(); };
  retryBtn.onclick = () => startStream(true);

  picker.onchange = () => {
    const chosen = EXAMPLES[picker.value];
    if (!chosen) return;
    source.value = chosen.source;
    startStream(false);
  };

  await startStream(false);
}

boot().catch(failBoot);
