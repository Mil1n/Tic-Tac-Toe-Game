const {test}=require('node:test');const assert=require('node:assert/strict');
const W=require('../src/grand-workshop');const R=require('../src/rules');
const board=s=>[...s].map(x=>x==='_'?'':x.toUpperCase());
test('validates exact board reachability, including sparse and terminal boards',()=>{
 for(const b of [[],Array(9),board('oo_______'),board('xx_______'),board('xxxoo____'),board('xoxxoooxx'),board('xxxooox__'),board('xoab_____')]) assert.throws(()=>W.validateBoard(b));
 assert.equal(W.validateBoard(board('xx_oo____')).turn,'X');assert.equal(W.validateBoard(board('x__oo_x_x')).turn,'O');
 // Enumerate all reachable nonterminal classic positions, then compare every possible board.
 const reachable=new Set();function visit(g){if(g.winner)return;const id=g.board.map(v=>v||'_').join('');if(reachable.has(id))return;reachable.add(id);for(const i of R.moves(g))visit(R.play(g,{i}));}visit(R.start());
 for(let n=0;n<3**9;n++){let code=n,b=[];for(let i=0;i<9;i++){b.push(['','X','O'][code%3]);code=Math.floor(code/3);}const expected=reachable.has(b.map(v=>v||'_').join(''));let actual=true;try{W.validateBoard(b)}catch(_){actual=false}assert.equal(actual,expected,b.join('|'));}
});
test('strict code and hash round-trip; reject tampered objective and malicious or oversized input',()=>{
 const b=board('xx_oo____'),code=W.encodePuzzle(b);assert.equal(code,'g1.xx_oo____.w');assert.deepEqual(W.parsePuzzle(code).board,b);assert.equal(W.parsePuzzle('#grand-puzzle='+encodeURIComponent(code)).turn,'X');
 for(const bad of ['g1.xx_oo____.d','g1.xxxoo____.w','g1.oo_______.w','<img onerror=alert()>','#grand-puzzle=%ZZ','a'.repeat(121)])assert.throws(()=>W.parsePuzzle(bad));
 assert.equal(W.encodePuzzle(board('_________')),'g1._________.d');
});
test('forced win, optimal deterministic opponent, draw, and feedback',()=>{
 const s=W.startSolve('g1.xx_oo____.w');const win=W.solveMove(s,2);assert.equal(win.game.winner,'X');assert.equal(W.solved(win),true);assert.equal(s.game.board[2],'');assert.equal(W.solveMove(s,0),null);assert.equal(W.solveMove(win,5),null);
 let draw=W.startSolve('g1._________.d');while(!draw.game.winner){const best=W.rank(draw.game)[0].i;const next=W.solveMove(draw,best);assert.deepEqual(next,W.solveMove(draw,best));draw=next;}assert.equal(draw.game.winner,'draw');assert.equal(W.solved(draw),true);assert.equal(draw.mistakes,0);
 const mistake=W.solveMove(s,8);assert.equal(mistake.mistakes,1);assert.equal(mistake.lastBot,5);assert.equal(W.solved(mistake),false);
});
test('reject forced-loss position; library bounded and deduplicated',()=>{
 // Find a genuine reachable nonterminal forced loss using the existing exact engine.
 const b=board('xo_x_____');assert.equal(W.describe(b).goal,null);assert.throws(()=>W.encodePuzzle(b));
 const c='g1.xx_oo____.w';assert.deepEqual(W.cleanLibrary([c,c,'bad','g1._________.d']),[c,'g1._________.d']);assert.deepEqual(W.cleanLibrary({}),[]);
});
