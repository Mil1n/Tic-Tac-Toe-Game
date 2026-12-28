'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Rules = require('../src/rules');
const {options,createSeries,createController} = require('../src/grand-bots');
const firstLegal = g => ({i:Rules.moves(g)[0]});
function finish(series, limit=2400) {
  let s=series.snapshot(); let n=0;
  while (!s.done && n++<limit) s=series.step();
  assert.ok(s.done,'finite series');
  assert.equal(s.error,'');
  return s;
}
test('configuration is bounded and validates choices',()=>{
 assert.equal(options({games:999,mode:'invalid',X:{difficulty:'hack',personality:'unknown'}}).games,5);
 assert.equal(options({games:'20',mode:'gomoku'}).games,20);
 assert.equal(options({}).X.difficulty,'master');
});
test('deterministic legal moves replay every variant and alternate starting marks',()=>{
 for (const mode of Rules.modes) {
   const series=createSeries({mode,games:3},firstLegal);
   const one=series.step(); assert.equal(one.game.ply,1); assert.equal(one.moves[0].player,'X');
   const end=finish(series);
   assert.deepEqual(end.records.map(r=>r.first),['X','O','X']);
   assert.equal(Object.values(end.score).reduce((a,b)=>a+b),3);
   for (const r of end.records) {
     let g=r.initial;
     for (const m of r.moves) {assert.equal(g.turn,m.player);assert.ok(Rules.canPlay(g,m.i,m.power));g=Rules.play(g,m);}
     assert.equal(g.winner,r.winner);
   }
   assert.deepEqual(series.step(),end,'series cannot overrun');
 }
});
test('actual master coach completes perfect classic series with both marks',()=>{
 const s=finish(createSeries({games:2,X:{difficulty:'master',personality:'balanced'},O:{difficulty:'master',personality:'balanced'}}));
 assert.deepEqual(s.score,{X:0,O:0,draw:2});
});
test('illegal AI action stops without mutating board or awarding a result',()=>{
 const series=createSeries({games:1},()=>({i:999}));
 const before=series.snapshot();const after=series.step();assert.equal(after.error,'move-error');assert.equal(after.done,true);assert.equal(after.completed,0);assert.deepEqual(before.game,after.game);assert.deepEqual(after.score,{X:0,O:0,draw:0});
});
test('controller serialises ticks, pauses, manual steps and clears timers on dispose',()=>{
 let next=0;const jobs=new Map();const scheduler={setTimeout(fn,ms){jobs.set(++next,{fn,ms});return next;},clearTimeout(id){jobs.delete(id);}};
 const run=()=>{const [id,job]=jobs.entries().next().value;jobs.delete(id);job.fn();};
 const controller=createController(createSeries({games:1},firstLegal),()=>{},scheduler);
 controller.play();controller.play();assert.equal(jobs.size,1);
 controller.step();assert.equal(controller.state().game.ply,0);
 run();assert.equal(controller.state().game.ply,1);assert.equal(jobs.size,1);
 controller.setSpeed(100);assert.equal(jobs.size,1);assert.equal([...jobs.values()][0].ms,100);
 controller.pause();assert.equal(jobs.size,0);
 controller.step();assert.equal(controller.state().game.ply,2);
 controller.play();const stale=[...jobs.values()][0].fn;controller.dispose();assert.equal(jobs.size,0);stale();controller.play();controller.step();assert.equal(controller.state().game.ply,2);assert.equal(jobs.size,0);
});
test('controller stops at natural series completion',()=>{
 let job;const scheduler={setTimeout(fn){job=fn;return 1;},clearTimeout(){job=null;}};
 const controller=createController(createSeries({games:2},firstLegal),()=>{},scheduler);
 controller.play();let n=0;
 while(job&&n++<100){let cb=job;job=null;cb();}
 assert.equal(controller.state().done,true);assert.equal(controller.state().running,false);assert.equal(job,null);assert.equal(controller.state().completed,2);
});
test('actual master coach completes each supported variant in a bounded match',()=>{
 for (const mode of Rules.modes) {
   const s=finish(createSeries({mode,games:1,X:{difficulty:'master'},O:{difficulty:'master'}}));
   assert.ok(s.records[0].moves.length<=120,mode);
 }
});
test('mount exposes translated controls and cleanup cancels active play',()=>{
 const {mount}=require('../src/grand-bots');
 class Node {
   constructor(tag){this.tagName=tag;this.children=[];this.handlers={};this.style={};this.dataset={};this.textContent='';this.className='';this.value='';this.disabled=false;}
   append(...nodes){this.children.push(...nodes);}
   replaceChildren(...nodes){this.children=nodes;}
   addEventListener(name,fn){this.handlers[name]=fn;}
   setAttribute(){}
 }
 const oldDocument=global.document;
 const root=new Node('root');let cleanup;
 global.document={createElement(tag){return new Node(tag);}};
 try {
   mount({root,tr:(ru,en)=>en,onCleanup(fn){cleanup=fn;}});
   const all=node=>[node,...node.children.flatMap(all)];
   let nodes=all(root);
   const get=text=>nodes.find(n=>n.textContent===text);
   assert.ok(get('🤖 Bot Arena'));
   const step=get('⏭ Step');step.handlers.click();nodes=all(root);
   assert.ok(nodes.some(n=>n.className.includes('ga-bot-cell')&&['X','O'].includes(n.textContent)));
   get('▶ Play').handlers.click();
   assert.equal(get('⏭ Step').disabled,true);
   cleanup();assert.equal(typeof cleanup,'function');
 } finally {global.document=oldDocument;}
});
