const test=require('node:test');
const assert=require('node:assert/strict');
const Rules=require('../src/rules');
const R=require('../src/grand-replays');
function history(mode='classic', moves=[0,3,1,4,2],extra={}) {
 const initial=Rules.start(mode,extra); let state=initial;
 const actions=[];
 for(const raw of moves){
   const action={...(Number.isInteger(raw)?{i:raw}:raw),player:state.turn};
   if(['timed','blitz'].includes(mode)&&action.elapsed===undefined)action.elapsed=200;
   state=Rules.play(state,action);
   assert.ok(state);
   actions.push(action);
 }
 return {initial,mode,moves:actions,winner:state.winner,reason:state.reason,day:extra.day,name:'private',onlineId:'secret'};
}
test('classic: canonical playback & private export',()=>{
 const r=R.normalizeHistory(history());
 assert.deepEqual(Object.keys(r),['mode','first','moves','winner','reason']);
 assert.equal(R.playback(r).length,6);
 assert.equal(R.playback(r).at(-1).winner,'X');
 const json=R.encodeArchive([r]);
 assert.ok(!json.includes('private')&&!json.includes('secret')&&!json.includes('initial')&&!json.includes('player'));
 assert.deepEqual(R.parseArchive(json),[r]);
});
test('online with O first and terminal rules outcome, no network identity',()=>{
 const h=history('classic',[0,3,1,4,2],{first:'O'});h.mode='online';
 const r=R.normalizeHistory(h);
 assert.equal(r.first,'O');assert.equal(r.mode,'classic');assert.equal(r.winner,'O');
});
test('reject illegal actions, bad initial, incorrect winner, timeout and forfeit',()=>{
 const h=history();
 for(const bad of [
   {...h,moves:[...h.moves,{i:8}]},
   {...h,moves:[{i:0},{i:0},...h.moves.slice(2)]},
   {...h,moves:[{i:0,player:'O'},...h.moves.slice(1)]},
   {...h,moves:[{i:0,power:null},...h.moves.slice(1)]},
   {...h,initial:{...h.initial,board:['X',...h.initial.board.slice(1)]}},
   {...h,initial:{...h.initial,used:{X:['swap'],O:[]}}},
   {...h,winner:'O'}, {...h,reason:'timeout'}, {...h,reason:'left'},
   {...h,moves:h.moves.slice(0,2)}
 ])assert.throws(()=>R.normalizeHistory(bad));
});
test('powerups with double and swap and infinity fading use actual transitions',()=>{
 const p=R.normalizeHistory(history('powerups',[{i:0,power:'double'},1,4,2]));
 assert.equal(R.playback(p).at(-1).winner,'X');
 assert.equal(R.playback(p)[1].bonus,true);
 const swap=history('powerups',[0,1,{i:1,power:'swap'},4,2]);assert.equal(R.normalizeHistory(swap).winner,'X');
 const inf=R.normalizeHistory(history('infinity',[0,3,1,4,8,7,2,6,5]));
 const states=R.playback(inf);
 assert.equal(states[7].board[0],'');assert.equal(states.at(-1).winner,'X');
});
test('timed terminal line requires traceable elapsed times; no invented timeout',()=>{
 const h=history('timed',[0,3,1,4,2],{seconds:30});
 const r=R.normalizeHistory(h);assert.equal(r.seconds,30);assert.equal(R.playback(r).at(-1).clocks.X,29400);
 const bad={...h,moves:[{i:0,elapsed:30000},...h.moves.slice(1)]};assert.throws(()=>R.normalizeHistory(bad));
 assert.throws(()=>R.normalizeHistory({...h,moves:[{i:0},...h.moves.slice(1)]}));
});
test('ultimate and daily reconstruct from trusted Rules.start',()=>{
 const day='2026-12-28';
 for(const [mode,opts] of [['ultimate',{}],['daily',{day}],['big',{}],['gomoku',{}],['misere',{}]]){
   const init=Rules.start(mode,opts); let g=init,moves=[];
   while(!g.winner){const i=Rules.moves(g)[0];assert.notEqual(i,undefined);moves.push({i});g=Rules.play(g,{i});}
   const r=R.normalizeHistory({mode,initial:init,moves,winner:g.winner,reason:g.reason,day});
   assert.deepEqual(R.playback(r).at(-1),g);
 }
});
test('archive import, malformed and oversized data, no overwriting',()=>{
 const r=R.normalizeHistory(history()), r2=R.normalizeHistory(history('classic',[0,3,1,4,2],{first:'O'}));
 const merged=R.mergeArchive([r],[r,r2,r2]);
 assert.deepEqual(merged.records,[r,r2]);assert.equal(merged.duplicates,2);assert.equal(merged.added.length,1);
 for(const x of ['not json','{}','x'.repeat(R.MAX_JSON+1),JSON.stringify({schema:'neotac-replay-library-v1',records:[{...r,moves:Array(101).fill({i:0})}]})]){
   assert.throws(()=>R.parseArchive(x));
 }
 assert.throws(()=>R.validateReplay({...r,name:'private'}));
});
test('add isolates archive and rejects duplicate or malformed records without mutating profile',()=>{
 const h=history(), profile={history:[h]}; const before=JSON.stringify(profile);
 let data=[];
 const ctx={profile,load:()=>data,save:(key,value)=>{data=value;return true;}};
 assert.equal(R.add(ctx,h),true);
 assert.equal(R.add(ctx,h),false);
 assert.equal(R.add(ctx,{...h,winner:'O'}),false);
 assert.equal(data.length,1);
 assert.equal(JSON.stringify(profile),before);
 assert.equal(R.add({...ctx,save:()=>false},history('classic',[0,3,1,4,2],{first:'O'})),false);
});
test('full archive does not evict, overwrite, or store another replay',()=>{
 const records=[];
 function walk(g,moves){
   if(records.length>R.MAX_ARCHIVE)return;
   if(g.winner){
     records.push(R.normalizeHistory({initial:Rules.start(),moves,winner:g.winner,reason:g.reason}));
     return;
   }
   for(const i of Rules.moves(g)){if(records.length>R.MAX_ARCHIVE)break;walk(Rules.play(g,{i}),[...moves,{i}]);}
 }
 walk(Rules.start(),[]);
 assert.equal(records.length,R.MAX_ARCHIVE+1);
 const existing=records.slice(0,R.MAX_ARCHIVE);
 const outcome=R.mergeArchive(existing,[records.at(-1)]);
 assert.equal(outcome.full,1);assert.equal(outcome.added.length,0);assert.deepEqual(outcome.records,existing);
});
