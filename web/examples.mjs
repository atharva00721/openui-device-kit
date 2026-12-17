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
  {status:'DESK / RUNNING',title:'Your desk, between builds.',hint:'A simulated CI run in progress. Turn the chime up or down on the display, or advance the test feed.',next:'Next event',
   source:[
      'root = Panel("SPECTRE DESK", [task, sound, apply, step])',
      'task = Readout("CHECKS RUNNING", 4, "/ 6")',
      'sound = Level("Status chime", 40)',
      'apply = Apply("Save chime level")',
      'step = Readout("ELAPSED SECONDS", 45, "s")',
   ].join('\n')},
  {status:'DESK / FAILED',title:'One check needs attention.',hint:'The fixture reports one failed test. Simulate a retry to see the desk swap to a different screen.',next:'Retry checks',
   source:[
      'root = Panel("CHECK FAILED", [tasks, timing, passed])',
      'tasks = Readout("FAILED TESTS", 1, "")',
      'timing = History("CHECK DURATIONS", [14,32,34,42,67,78])',
      'passed = Readout("PASSED CHECKS", 5, "/ 6")',
   ].join('\n')},
  {status:'DESK / PASSED',title:'All checks passed.',hint:'The fixture finished successfully. This is a local simulation, not a real GitHub workflow.',next:'Replay desk run',
   source:[
      'root = Panel("ALL CHECKS PASSED", [checks, score])',
      'checks = Readout("CHECKS PASSED", 6, "/ 6")',
      'score = Readout("TEST COVERAGE", 96, "%")',
   ].join('\n')}
];
