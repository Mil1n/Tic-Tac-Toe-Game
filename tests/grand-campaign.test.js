const test=require('node:test');
const assert=require('node:assert/strict');
const Campaign=require('../src/grand-campaign');
const Rules=require('../src/rules');

test('ten curated levels are legal positions and provably solvable against all replies',()=>{
  assert.equal(Campaign.LEVELS.length,10);
  assert.equal(Campaign.LEVELS.filter(l=>l.boss).length,4);
  for(const level of Campaign.LEVELS){
    const run=Campaign.createRun(level.id);
    assert.equal(run.g.turn,'X');
    assert.equal(run.g.winner,'');
    assert.ok(Campaign.evaluate(run.g,level,level.max)>0,'Unsolvable level '+level.id);
  }
});
test('all levels can be completed using best ordinary moves; replays reconstruct exactly',()=>{
  let progress={stars:{}};
  for(const level of Campaign.LEVELS){
    const run=Campaign.createRun(level.id);
    while(run.phase==='playing'){
      const best=Campaign.ranked(run.g,level,level.max-run.playerMoves)[0];
      assert.ok(best.score>0);
      assert.equal(Campaign.play(run,best.action),true);
    }
    assert.equal(run.phase,'won',String(level.id));
    assert.deepEqual(Rules.position({initial:run.initial,moves:run.moves},run.moves.length),run.g);
    const replay=Campaign.replayEntry(run);
    assert.deepEqual(Rules.position(replay,replay.moves.length),run.g);
    assert.equal(Campaign.stars(run),3);
    progress=Campaign.record(progress,run);
    assert.equal(progress.stars[level.id],3);
    assert.equal(Campaign.unlocked(progress),Math.min(10,level.id+1));
  }
  assert.equal(Object.values(progress.stars).reduce((a,b)=>a+b,0),30);
});
test('wrong move fails, occupied cells and out-of-range moves do not change state',()=>{
  const run=Campaign.createRun(1);
  assert.equal(Campaign.play(run,{i:0}),false);
  assert.equal(Campaign.play(run,{i:99}),false);
  assert.equal(run.playerMoves,0);
  assert.equal(Campaign.play(run,{i:5}),true);
  assert.equal(run.phase,'lost');
  assert.equal(Campaign.stars(run),0);
  assert.equal(Campaign.play(run,{i:2}),false);
});
test('Swap objective really requires the selected ability',()=>{
  const a=Campaign.createRun(5),b=Campaign.createRun(5);
  assert.equal(Campaign.play(a,{i:2}),false);
  assert.equal(Campaign.play(a,{i:2,power:'swap'}),true);
  assert.equal(a.phase,'won');
  assert.ok(a.g.used.X.includes('swap'));
  Campaign.play(b,{i:3});assert.equal(b.phase,'lost');
});
test('misere boss rejects own line and identifies only center as safe opening',()=>{
  const run=Campaign.createRun(9);
  const good=Campaign.ranked(run.g,run.level,run.level.max).filter(x=>x.score>0);
  assert.deepEqual(good.map(x=>x.action.i),[4]);
  const a=Campaign.createRun(7);
  Campaign.play(a,{i:4});assert.equal(a.playerMoves,0);
  Campaign.play(a,{i:5});Campaign.play(a,{i:2});
  assert.equal(a.g.winner,'O');assert.equal(a.phase,'lost');
});
test('hints cost stars, replayed mastery cannot reduce best score, lock progression is contiguous',()=>{
  const run=Campaign.createRun(1);
  const first=Campaign.hint(run);assert.equal(first.i,2);
  Campaign.hint(run);Campaign.play(run,first);
  assert.equal(Campaign.stars(run),1);
  assert.deepEqual(Campaign.record({stars:{1:3}},run),{stars:{1:3}});
  const r=Campaign.createRun(6);Campaign.play(r,{i:3});
  assert.deepEqual(Campaign.record({stars:{}},r),{stars:{}});
  assert.deepEqual(Campaign.normalize({stars:{1:3,2:2,4:3}}),{stars:{1:3,2:2}});
  assert.equal(Campaign.unlocked({stars:{1:3,2:2,4:3}}),3);
});
