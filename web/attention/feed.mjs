import { MINUTE } from './queue.mjs';

export function fixture(clock) {
  const copy={ key:'agent:docs-review',revision:7,at:clock-2*MINUTE,lane:'needs-you',originLabel:'Docs agent · Session A-14',
    title:'Choose the setup path',context:'The draft is ready. The agent paused at the install section because two supported paths need different instructions.',
    decision:'Choose npm first or both package managers.',origin:{type:'fixture',anchor:'docs-choice'} };
  const build={ key:'github:ui/run-482',revision:2,at:clock-MINUTE,lane:'blocked-ci',originLabel:'CI · Run 482 · layout-check',
    title:'Layout check stopped the handoff',context:'The desktop screenshot passed. The mobile snapshot diverged in the 390 px layout-check job.',
    decision:'Inspect the failed mobile snapshot before taking another run.',origin:{type:'fixture',anchor:'ci-layout-482'} };
  const done={ key:'agent:docs-preview',revision:3,at:clock-4*MINUTE,lane:'finished',originLabel:'Docs agent · Session A-11',
    title:'Preview handed off',context:'The agent generated the setup preview and saved its review notes. The check completed.',
    decision:'No decision needed.',origin:{type:'fixture',anchor:'docs-published'} };
  return {copy,build,done};
}

export function refreshed(clock){
  return {key:'agent:docs-review',revision:8,at:clock,lane:'needs-you',originLabel:'Docs agent · Session A-15',
    title:'Decide how long to hold the preview',context:'The agent applied the earlier setup choice. The new session is waiting for one independent decision.',
    decision:'Keep the review preview for 24 hours or close it after review?',origin:{type:'fixture',anchor:'review-timeout'}};
}
