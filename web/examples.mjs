import { demoProgram, layoutPrograms } from './renderer.mjs';

export const recovery={name:'Airflow recovery',source:demoProgram};
export const examples={
  desk:{name:'Spectre Desk',source:[
    'root = Panel("DESK FOCUS", [noise, tempo, focus, action])',
    'noise = Readout("ROOM NOISE", 37, "dB")',
    'tempo = History("LAST 6 READINGS", [12, 90, 28, 64, 43, 37])',
    'focus = Level("Focus target", 55)',
    'action = Apply("Save focus target")',
  ].join('\n')},
  focus:{name:'Focus controls',source:layoutPrograms.focus},
  sensors:{name:'Two-column overview',source:layoutPrograms.overview},
};

export const subset='Roots: Panel or Stack. Supports Card, TextContent, Buttons, Button, Readout, History, one Level and one local ApplyLevel action. No external actions, state, queries, or mutations.';

export const deskStages=[
  {status:'RUNNING',title:'Build in progress.',hint:'OpenUI built this screen from a sample CI event. Try the alert slider on the display, or advance the build.',next:'Next event',
   source:[
      'root = Panel("SPECTRE DESK", [task, sound, apply, step])',
      'task = Readout("CHECKS COMPLETE", 4, "/ 6")',
      'sound = Level("Alert level", 40)',
      'apply = Apply("Save alert level")',
      'step = Readout("ELAPSED SECONDS", 45, "s")',
   ].join('\n')},
  {status:'FAILED',title:'One check failed.',hint:'The new event replaces the controls with test results. Retry to stream the completion screen.',next:'Retry checks',
   source:[
      'root = Panel("CHECK FAILED", [tasks, timing, passed])',
      'tasks = Readout("FAILED TESTS", 1, "")',
      'timing = History("CHECK DURATIONS", [14,32,34,42,67,78])',
      'passed = Readout("PASSED CHECKS", 5, "/ 6")',
   ].join('\n')},
  {status:'PASSED',title:'All checks passed.',hint:'The display now shows the finished build. This test feed is local; it never connects to GitHub.',next:'Replay desk run',
   source:[
      'root = Panel("ALL CHECKS PASSED", [checks, score])',
      'checks = Readout("CHECKS PASSED", 6, "/ 6")',
      'score = Readout("TEST COVERAGE", 96, "%")',
   ].join('\n')}
];
