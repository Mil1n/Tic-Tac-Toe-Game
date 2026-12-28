const {test}=require('node:test');
const assert=require('node:assert/strict');
const t=require('../src/grand-tournament');
const rules=require('../src/rules');
const game=(state,moves)=>moves.reduce((s,i)=>t.play(s,i,100),state);
const X_WINS=[0,3,1,4,2];
const DRAW=[0,1,2,4,3,5,7,6,8];
test('circle fixtures cover all unordered pairs exactly once per leg, no duplicate round player, balanced starting sides',()=>{
  for(let n=2;n<=8;n++){
    const fixtures=t.schedule(n,1),seen=new Set(),rounds=new Map(),starts=Array(n).fill(0);
    assert.equal(fixtures.length,n*(n-1)/2);
    for(const f of fixtures){
      const key=[f.x,f.o].sort().join(':');assert.ok(!seen.has(key));seen.add(key);
      const played=rounds.get(f.round)||new Set();assert.ok(!played.has(f.x)&&!played.has(f.o));
      played.add(f.x);played.add(f.o);rounds.set(f.round,played);starts[f.x]++;
    }
    starts.forEach(count=>assert.ok(Math.abs(count-(n-1)/2)<=0.5));
    const double=t.schedule(n,2);assert.equal(double.length,2*fixtures.length);
    fixtures.forEach((f,i)=>{assert.equal(double[i+fixtures.length].x,f.o);assert.equal(double[i+fixtures.length].o,f.x);});
  }
});
test('names validated, case-insensitive duplicates and control characters refused',()=>{
  assert.deepEqual(t.cleanNames([' A ','Бета']),['A','Бета']);
  for(const names of [['only'],Array(9).fill('X'),['','b'],['Alice','alice'],['Ａ','a'],['a\n','a'],['a\u202e','b'],['a'.repeat(31),'b']])assert.throws(()=>t.cleanNames(names));
});
test('classic and misere credit real Rules winner, same board yields opposite result',()=>{
  for(const [mode,winner] of [['classic','X'],['misere','O']]){
    let state=t.createTournament(['А','Б'],mode,1,0);state=game(state,X_WINS);
    const fixture=t.currentFixture(state),s=t.standings(state),expected=winner==='X'?fixture.x:fixture.o;
    assert.equal(s.finished,true);assert.deepEqual(s.winners,[expected]);assert.equal(s.rows[0].points,3);
    const entry=t.replayEntry(state);assert.equal(entry.winner,winner);assert.equal(rules.position(entry,entry.moves.length).winner,winner);
  }
});
test('draws award 1 each, shared first place explicit; double-leg swapped marks yield tie',()=>{
  let state=t.createTournament(['A','B'],'classic',1,0);state=game(state,DRAW);
  let s=t.standings(state);assert.equal(s.finished,true);assert.equal(s.rows[0].points,1);assert.equal(s.rows[1].points,1);
  assert.deepEqual(s.winners,[0,1]);assert.equal(s.rows[1].rank,1);
  state=t.createTournament(['A','B'],'classic',2,0);
  state=game(state,X_WINS);state=t.nextMatch(state,101);state=game(state,X_WINS);
  s=t.standings(state);assert.equal(s.finished,true);assert.deepEqual(s.winners,[0,1]);
  assert.deepEqual(s.rows.map(r=>[r.points,r.wins,r.losses]),[[3,1,1],[3,1,1]]);
});
test('5×5 and 7×7 transitions use Rules',()=>{
  let state=t.createTournament(['A','B'],'big',1,0);state=game(state,[0,5,1,6,2,7,3]);assert.equal(t.replayEntry(state).winner,'X');
  state=t.createTournament(['A','B'],'gomoku',1,0);state=game(state,[0,7,1,8,2,9,3,10,4]);assert.equal(t.replayEntry(state).winner,'X');
});
test('real 3-player tournament schedule/progress and points reconstruct with completed fixtures',()=>{
  let state=t.createTournament(['A','B','C'],'classic',1,0);
  assert.throws(()=>t.nextMatch(state));
  let expected=[0,0,0];
  for(let i=0;i<3;i++){
    const {x}=t.currentFixture(state);expected[x]+=3;
    state=game(state,X_WINS);assert.equal(t.standings(state).completed,i+1);
    if(i<2)state=t.nextMatch(state,101);
  }
  assert.equal(t.standings(state).finished,true);
  for(const row of t.standings(state).rows)assert.equal(row.points,expected[row.id]);
  assert.throws(()=>t.nextMatch(state));assert.throws(()=>t.play(state,8));
});
test('wins tiebreak then rank is shared; no fabricated winner before complete',()=>{
  const state=t.createTournament(['A','B','C'],'classic',1,0);
  const s=t.standings(state);assert.deepEqual(s.winners,[]);assert.equal(s.rows.every(r=>r.rank===1),true);
  assert.equal(s.finished,false);
});
test('progress round-trip and corrupt or impossible histories rejected without trusting scores',()=>{
  const state=t.createTournament(['A','B'],'classic',2,0),partial=game(state,[0,4]);
  assert.deepEqual(t.validate(JSON.parse(JSON.stringify(partial))),partial);
  assert.deepEqual(state.matches[0].moves,[]);
  for(const mutate of [
    o=>o.mode='online',o=>delete o.legs,o=>o.matches[0].moves=[0,0],o=>o.matches[0].moves=[9],
    o=>o.matches[0].endedAt=1,o=>o.matches[0].replaySaved=true,o=>o.matches[0].moves=[...X_WINS,8],
    o=>o.matches.push({moves:[],beganAt:2,endedAt:null,replaySaved:false})]){
    const copy=JSON.parse(JSON.stringify(partial));mutate(copy);assert.throws(()=>t.validate(copy));
  }
  const fake={...partial,winners:[1],scores:{X:100}};
  assert.deepEqual(t.validate(fake),partial);
});
