const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','chess.html'),'utf8');
const source=html.split('<script>')[1].split('function fmt(')[0];
const {att,gen,topN,resolve,ev,nv,cachedEv,kingSafety,mobility}=vm.runInNewContext(source+'\n;({att,gen,topN,resolve,ev,nv,cachedEv,kingSafety,mobility})');
const at=s=>(8-Number(s[1]))*8+'abcdefgh'.indexOf(s[0]);
const move=(a,b)=>at(a)*64+at(b);
const board=pieces=>{const b=Array(64).fill('.').concat([1,1,1,1,-1,-1]);for(const [s,p] of Object.entries(pieces))b[at(s)]=p;return b};
const has=(b,w,a,z)=>gen(b,w,1).includes(move(a,z));
const run=(b,w,black)=>{const info={};return [resolve(b,w,black,info),info]};

test('castling cannot start in, pass through, or end in check',()=>{
 for(const [attack,allowed] of [['a8',true],['e8',false],['f8',false],['g8',false]]){
  const b=board({e1:'K',h1:'R',a7:'k',[attack]:'r'});
  assert.equal(has(b,true,'e1','g1'),allowed,attack);
 }
});
test('either side may block or capture a checking piece, but must resolve check',()=>{
 for(const [pieces,w,block,capture,unrelated] of [
  [{e1:'K',a2:'R',c7:'N',e8:'r',h8:'k'},true,move('a2','e2'),move('c7','e8'),move('a2','a3')],
  [{e8:'k',a7:'r',c2:'n',e1:'R',h1:'K'},false,move('a7','e7'),move('c2','e1'),move('a7','a6')]
 ]){
  const b=board(pieces),moves=gen(b,w,1),aiMoves=topN(b,w,100);
  for(const list of [moves,aiMoves]){assert.ok(list.includes(block));assert.ok(list.includes(capture));assert.ok(!list.includes(unrelated))}
  assert.equal(mobility(b,w,at(w?'e1':'e8'),true),moves.length);
 }
});
test('en passant may capture a checking pawn',()=>{
 const b=board({e4:'K',e5:'P',d5:'p',h8:'k'});b[68]=at('d6');
 assert.equal(has(b,true,'e5','d6'),true);
 assert.ok(topN(b,true,100).includes(move('e5','d6')));
});
test('a move that blocks only one of two checks is illegal',()=>{
 const b=board({e1:'K',a2:'R',e8:'r',b4:'b',h8:'k'});
 const moves=gen(b,true,1);
 assert.ok(moves.length);assert.ok(moves.every(m=>(m>>6)===at('e1')));
 assert.equal(has(b,true,'a2','e2'),false);
});
test('king safety and pins are enforced',()=>{
 const b=board({e1:'K',e2:'R',e8:'r',h8:'k'});
 assert.equal(has(b,true,'e2','d2'),false);
 assert.equal(has(b,true,'e2','e8'),true);
 assert.equal(has(b,true,'e1','d2'),true);
});
test('mutually capturing sliders die when they meet on a path',()=>{
 const b=board({a1:'K',h8:'k',a4:'R',d7:'r'});
 const [n,i]=run(b,move('a4','f4'),move('d7','d2'));
 assert.equal(n[at('d4')],'.');assert.deepEqual([...i.d].sort(),['R','r']);assert.equal(i.s,at('d4'));
});
test('sliders crossing between adjacent squares destroy each other',()=>{
 const b=board({a1:'K',h8:'k',d4:'R',e4:'r'});
 const [n,i]=run(b,move('d4','e4'),move('e4','d4'));
 assert.equal(n[at('d4')],'.');assert.equal(n[at('e4')],'.');assert.equal(i.d.length,2);
});
test('either king survives a mutual attack with a non-king piece',()=>{
 for(const [pieces,white,black,king,captured] of [
  [{e2:'K',d3:'b',h8:'k'},move('e2','d3'),move('d3','e2'),'K','b'],
  [{h1:'K',d6:'B',e7:'k'},move('d6','e7'),move('e7','d6'),'k','B']
 ]){
  const b=board(pieces);
  assert.ok(gen(b,true,1).includes(white));assert.ok(gen(b,false,1).includes(black));
  const [n,i]=run(b,white,black);
  assert.equal(n[i.s],king);assert.deepEqual([...i.d],[captured]);
 }
});
test('two kings in a mutual collision are both captured',()=>{
 const b=board({d4:'K',e4:'k'});
 const [n,i]=run(b,move('d4','e4'),move('e4','d4'));
 assert.equal(n.includes('K'),false);assert.equal(n.includes('k'),false);
 assert.deepEqual([...i.d].sort(),['K','k']);
});
test('a king that survives a crossing collision loses castling rights',()=>{
 const b=board({a1:'K',e7:'R',e8:'k',h8:'r'});
 assert.equal(has(b,true,'e7','e8'),true);assert.equal(has(b,false,'e8','e7'),true);
 const [n]=run(b,move('e7','e8'),move('e8','e7'));
 assert.equal(n[at('e8')],'k');assert.equal(n[66],0);assert.equal(n[67],0);
});
test('a capturing piece defeats a straight-moving pawn at an intermediate square',()=>{
 const b=board({a1:'K',h8:'k',e2:'P',f3:'r'});
 const [n,i]=run(b,move('e2','e4'),move('f3','e3'));
 assert.equal(n[at('e3')],'r');assert.deepEqual([...i.d],['P']);assert.equal(n[69],-1);
});
test('noncapturing pawns return to their previous squares',()=>{
 const b=board({a1:'K',h8:'k',e4:'P',e6:'p'});
 const [n,i]=run(b,move('e4','e5'),move('e6','e5'));
 assert.equal(n[at('e4')],'P');assert.equal(n[at('e6')],'p');assert.equal(i.d.length,0);
});
test('a finished move can collide with a later arrival',()=>{
 const b=board({a1:'K',h8:'k',a4:'R',d6:'r'});
 const [n,i]=run(b,move('a4','d4'),move('d6','d4'));
 assert.equal(n[at('d4')],'.');assert.equal(i.d.length,2);
});
test('knights jump past rather than cross a swapping piece',()=>{
 const b=board({a1:'K',h8:'k',b1:'N',c3:'n'});
 const [n,i]=run(b,move('b1','c3'),move('c3','b1'));
 assert.equal(n[at('c3')],'N');assert.equal(n[at('b1')],'n');assert.equal(i.d.length,0);assert.equal(i.k,undefined);
});
test('knights collide at their destination',()=>{
 const b=board({a1:'K',h8:'k',b1:'N',d1:'n'});
 const [n,i]=run(b,move('b1','c3'),move('d1','c3'));
 assert.equal(n[at('c3')],'.');assert.equal(i.d.length,2);
});
test('castling moves king and rook instantly even when the rook is targeted',()=>{
 const b=board({e1:'K',h1:'R',a8:'k',f2:'n'});
 assert.equal(has(b,true,'e1','g1'),true);
 assert.equal(has(b,false,'f2','h1'),true);
 const [n]=run(b,move('e1','g1'),move('f2','h1'));
 assert.equal(n[at('g1')],'K');assert.equal(n[at('f1')],'R');assert.equal(n[at('h1')],'n');
});
test('a castling rook participates in collisions at its landing square',()=>{
 const b=board({e1:'K',h1:'R',a8:'k',h3:'b'});
 const [n,i]=run(b,move('e1','g1'),move('h3','f1'));
 assert.equal(n[at('g1')],'K');assert.equal(n[at('f1')],'.');
 assert.deepEqual([...i.d].sort(),['R','b']);
});
test('a castling king participates in collisions at its landing square',()=>{
 const b=board({e1:'K',h1:'R',a8:'k',h3:'n'});
 const [n,i]=run(b,move('e1','g1'),move('h3','g1'));
 assert.equal(n[at('g1')],'K');assert.equal(n[at('f1')],'R');
 assert.deepEqual([...i.d],['n']);
});
test('only completed double pawn moves permit en passant',()=>{
 const b=board({a1:'K',h8:'k',e2:'P',d4:'p'});
 const [n]=run(b,move('e2','e4'),-1);
 assert.equal(n[69],at('e3'));assert.equal(has(n,false,'d4','e3'),true);
 const [next]=run(n,-1,move('d4','e3'));
 assert.equal(next[at('e4')],'.');assert.equal(next[at('e3')],'p');
});
test('an en passant pawn attacks in a collision without capturing the bypassed pawn',()=>{
 const b=board({a1:'K',h8:'k',e4:'P',d4:'p',c2:'N'});
 b[69]=at('e3');
 const [n,i]=run(b,move('c2','e3'),move('d4','e3'));
 assert.equal(n[at('e3')],'.');assert.equal(n[at('e4')],'P');assert.equal(i.d.length,2);
});
test('en passant captures before a later collision on its destination',()=>{
 const b=board({a1:'K',h8:'k',e5:'P',d5:'p',d8:'r'});
 b[68]=at('d6');
 assert.equal(has(b,true,'e5','d6'),true);
 assert.equal(has(b,false,'d8','d6'),true);
 const [n,i]=run(b,move('e5','d6'),move('d8','d6'));
 assert.equal(n[at('d5')],'.');assert.equal(n[at('d6')],'.');
 assert.deepEqual([...i.d].sort(),['P','p','r']);
});
test('stopping short of an opponent rook does not remove castling rights',()=>{
 const b=board({e1:'K',h1:'R',e8:'k',h8:'r',e4:'R'});
 const [n]=run(b,move('e4','h4'),move('h8','h1'));
 assert.equal(n[at('h1')],'R');assert.equal(n[64],1);
});
test('ordinary moves capture stationary pieces and moved pieces escape',()=>{
 let b=board({a1:'K',h8:'k',b2:'R',b6:'p'});
 let [n]=run(b,move('b2','b6'),-1);
 assert.equal(n[at('b6')],'R');
 b=board({a1:'K',h8:'k',b2:'R',b6:'r'});
 [n]=run(b,move('b2','b6'),move('b6','c6'));
 assert.equal(n[at('b6')],'R');assert.equal(n[at('c6')],'r');
});
test('sliders may plan past one movable enemy, but stop and capture if it stays',()=>{
 const b=board({e1:'K',h8:'k',a1:'R',a4:'p',b3:'B'});
 assert.equal(has(b,true,'a1','a6'),true);
 assert.ok(topN(b,true,100).includes(move('a1','a6')));
 let [n]=run(b,move('a1','a6'),move('a4','b3'));
 assert.equal(n[at('a6')],'R');assert.equal(n[at('b3')],'p');
 [n]=run(b,move('a1','a6'),move('h8','g8'));
 assert.equal(n[at('a4')],'R');assert.equal(n[at('a6')],'.');
 [n]=run(b,move('a1','a6'),move('a4','a3'));
 assert.equal(n[at('a3')],'R');assert.equal(n[at('a6')],'.');
});
test('conditional paths cannot require two enemy blockers or a pinned blocker to move',()=>{
 const two=board({e1:'K',h8:'k',a1:'R',a4:'p',a5:'p'});
 assert.equal(has(two,true,'a1','a6'),false);
 const pinned=board({a1:'K',e1:'R',b4:'B',e7:'n',e8:'k'});
 assert.equal(has(pinned,true,'b4','f8'),false);
});
test('a forward pawn stops without capturing if its conditional path stays blocked',()=>{
 const b=board({a1:'K',h8:'k',e2:'P',e3:'b'});
 assert.equal(has(b,true,'e2','e4'),true);
 let [n]=run(b,move('e2','e4'),move('e3','f4'));
 assert.equal(n[at('e4')],'P');
 [n]=run(b,move('e2','e4'),move('h8','g8'));
 assert.equal(n[at('e2')],'P');assert.equal(n[at('e3')],'b');
});
test('a blocked pawn can still be captured at its starting square in the same round',()=>{
 const b=board({a1:'K',h8:'k',e2:'P',e3:'b',g3:'n'});
 assert.equal(has(b,true,'e2','e3'),true);
 const [n,i]=run(b,move('e2','e3'),move('g3','e2'));
 assert.equal(n[at('e2')],'n');assert.deepEqual([...i.d],['P']);
});
test('reinforcement recaptures an attacker and otherwise leaves both friendly pieces in place',()=>{
 const b=board({h1:'K',h8:'k',d1:'R',d4:'N',a4:'r'});
 assert.equal(has(b,true,'d1','d4'),true);
 assert.ok(topN(b,true,100).includes(move('d1','d4')));
 let [n,i]=run(b,move('d1','d4'),move('a4','d4'));
 assert.equal(n[at('d4')],'R');assert.equal(n[at('d1')],'.');
 assert.deepEqual([...i.d].sort(),['N','r']);assert.equal(i.support,at('d4'));
 [n]=run(b,move('d1','d4'),move('a4','a5'));
 assert.equal(n[at('d1')],'R');assert.equal(n[at('d4')],'N');
});
test('a same-type supporter may recapture a blocker that attacks the defended piece',()=>{
 const b=board({h1:'K',h8:'k',d1:'R',d4:'R',d3:'r'});
 assert.equal(has(b,true,'d1','d4'),true);
 const [n,i]=run(b,move('d1','d4'),move('d3','d4'));
 assert.equal(n[at('d1')],'.');assert.equal(n[at('d4')],'R');
 assert.deepEqual([...i.d].sort(),['R','r']);assert.equal(i.support,at('d4'));
});
test('en passant cannot be recaptured by reinforcing the pawn',()=>{
 const b=board({h1:'K',h8:'k',e1:'R',e4:'P',d4:'p'});b[69]=at('e3');
 assert.equal(has(b,true,'e1','e4'),true);
 const [n]=run(b,move('e1','e4'),move('d4','e3'));
 assert.equal(n[at('e1')],'R');assert.equal(n[at('e4')],'.');assert.equal(n[at('e3')],'p');
});
test('a pinned piece cannot reinforce if recapturing would expose its king',()=>{
 const b=board({e1:'K',e2:'R',f2:'B',e8:'r',h8:'k'});
 assert.equal(has(b,true,'e2','f2'),false);
});
test('a reinforcing king recaptures only when the landing square is safe',()=>{
 const b=board({g1:'K',f1:'R',f8:'r',a8:'k'});
 assert.equal(has(b,true,'g1','f1'),true);
 let [n]=run(b,move('g1','f1'),move('f8','f1'));
 assert.equal(n[at('f1')],'K');assert.equal(n[at('g1')],'.');
 b[at('c4')]='b';
 [n]=run(b,move('g1','f1'),move('f8','f1'));
 assert.equal(n[at('g1')],'K');assert.equal(n[at('f1')],'r');
});
test('recapturing with a different rook cannot restore castling rights',()=>{
 const b=board({e1:'K',h1:'R',h4:'R',a8:'k',f2:'n'});
 assert.equal(has(b,true,'h4','h1'),true);
 const [n]=run(b,move('h4','h1'),move('f2','h1'));
 assert.equal(n[at('h1')],'R');assert.equal(n[64],0);
});
test('piece-square evaluation favors an active rook for either color',()=>{
 const advanced=board({e1:'K',h8:'k',a7:'R'}),home=board({e1:'K',h8:'k',a2:'R'});
 assert.ok(ev(advanced,true)>ev(home,true));
 const mirror=b=>{const n=b.slice();for(let i=0;i<64;i++){const p=b[i^56];n[i]=p==='.'?p:p===p.toUpperCase()?p.toLowerCase():p.toUpperCase()}return n};
 assert.ok(Math.abs(ev(advanced,true)-ev(mirror(advanced),false))<1e-9);
 assert.ok(Math.abs(ev(home,true)-ev(mirror(home),false))<1e-9);
});
test('evaluation favors greater ordinary mobility when other positional factors match',()=>{
 const blocked=board({e1:'K',e8:'k',b1:'N',c3:'P'}),free=board({e1:'K',e8:'k',g1:'N',c3:'P'});
 assert.ok(mobility(free,true,at('e1'),false)>mobility(blocked,true,at('e1'),false));
 assert.ok(ev(free,true)>ev(blocked,true));
});
test('king safety rewards pawn shelter and penalizes attacks',()=>{
 const sheltered=board({g1:'K',f2:'P',g2:'P',h2:'P',a8:'k'}),exposed=board({g1:'K',f3:'P',g3:'P',h3:'P',a8:'k'});
 assert.ok(kingSafety(sheltered,true,at('g1'),1)>kingSafety(exposed,true,at('g1'),1));
 const checked=board({e1:'K',a8:'k',e4:'q'}),safe=board({e1:'K',a8:'k',d4:'q'});
 assert.ok(kingSafety(checked,true,at('e1'),1)<kingSafety(safe,true,at('e1'),1));
});
test('material and game-ending outcomes outweigh positional scores without mutating the board',()=>{
 const equal=board({a1:'K',h8:'k',c1:'B',f8:'b'}),ahead=board({a1:'K',h8:'k',c1:'B',f8:'b',a2:'P'}),before=ahead.slice();
 assert.ok(ev(ahead,true)-ev(equal,true)>20);
 assert.equal(ev(ahead,true),-ev(ahead,false));
 assert.deepEqual(ahead,before);
 const lost=board({a1:'K',c1:'B'}),draw=board({e1:'K',e2:'k'});
 assert.equal(ev(lost,true),100000);assert.equal(ev(lost,false),-100000);
 assert.equal(ev(draw,true),0);assert.equal(nv(draw,true,2),0);
});
test('attack detection respects board edges and sliding-piece blockers',()=>{
 const pawns=board({a2:'P',h7:'p'});
 assert.equal(att(pawns,at('b3'),true),1);assert.equal(att(pawns,at('h3'),true),0);
 assert.equal(att(pawns,at('g6'),false),1);assert.equal(att(pawns,at('a6'),false),0);
 const rook=board({a1:'R',b1:'P'});
 assert.equal(att(rook,at('h1'),true),0);
 rook[at('b1')]='.';assert.equal(att(rook,at('h1'),true),1);
 const bishop=board({a8:'b',c6:'p'});
 assert.equal(att(bishop,at('h1'),false),0);
 bishop[at('c6')]='.';assert.equal(att(bishop,at('h1'),false),1);
});
test('evaluation cache preserves side, castling and en passant rights',()=>{
 const cache=new Map(),castle=board({e1:'K',h1:'R',a8:'k'}),noCastle=castle.slice();noCastle[64]=0;
 assert.notEqual(ev(castle,true),ev(noCastle,true));
 for(const b of [castle,noCastle])for(const w of [true,false])assert.equal(cachedEv(b,w,cache),ev(b,w));
 const ep=board({a1:'K',h8:'k',e5:'P',d5:'p'}),noEp=ep.slice();ep[68]=at('d6');
 assert.notEqual(ev(ep,true),ev(noEp,true));
 for(const b of [ep,noEp])for(const w of [true,false])assert.equal(cachedEv(b,w,cache),ev(b,w));
 const size=cache.size;assert.equal(cachedEv(ep,true,cache),ev(ep,true));assert.equal(cache.size,size);
});
test('search cache preserves scores across positions, sides and foresight',()=>{
 const b=board({e1:'K',h1:'R',a8:'k',b7:'p'}),noCastle=b.slice(),cache=new Map();noCastle[64]=0;
 for(const position of [b,noCastle])for(const w of [true,false])for(const depth of [1,2])
  assert.equal(nv(position,w,depth,cache),nv(position,w,depth));
 const size=cache.size,value=nv(b,true,2,cache);
 assert.equal(value,nv(b,true,2));assert.equal(cache.size,size);
});

function gameUI(){
 const elements={},handlers={};
 const document={getElementById(id){return elements[id]||(elements[id]={innerHTML:'',value:['dw','db'].includes(id)?'2':['sw','sb'].includes(id)?'medium':'',hidden:false})},addEventListener(type,handler){handlers[type]=handler}};
 const context=vm.createContext({document,setTimeout:()=>1,clearTimeout(){}});
 vm.runInContext(html.split('<script>')[1].split('</script>')[0],context);
 for(const id of ['dw','db','sw','sb'])document.getElementById(id);
 return {elements,handlers,context,run:code=>vm.runInContext(code,context)};
}
test('AI settings appear only for AI and apply skill and foresight on a new game',()=>{
 const {elements:e,run}=gameUI();
 assert.equal(e.aiw.hidden,true);assert.equal(e.aib.hidden,false);
 e.tw.value='ai';e.tw.onchange();e.sw.value='low';e.dw.value='3';
 assert.equal(e.aiw.hidden,false);assert.equal(run('G.types.w'),'human');
 run('newGame()');
 assert.equal(run('G.types.w'),'low');assert.equal(run('G.depth.w'),3);
 assert.match(e.pbot.innerHTML,/AI · Low · foresight 3/);
 e.tw.value='human';e.tw.onchange();assert.equal(e.aiw.hidden,true);
});
test('two-human handoff shows the original board without revealing the locked move',()=>{
 const {elements:e,run}=gameUI();
 e.tb.value='human';e.tb.onchange();run('newGame()');
 const original=e.board.innerHTML;
 run(`onSq(${at('e2')});onSq(${at('e4')})`);
 assert.equal(e.board.innerHTML,original);
 assert.match(e.np.innerHTML,/Pass the device to Black/);
 assert.doesNotMatch(e.np.innerHTML,/e2|e4/);
 assert.equal(run('planSide()'),'b');
});
test('friendly-piece menu selects or reinforces and selections can be dismissed',()=>{
 const {elements:e,handlers,context,run}=gameUI();
 e.tb.value='human';e.tb.onchange();run('newGame()');
 context.testBoard=board({h1:'K',h8:'k',d1:'R',d4:'N',a4:'r'});
 run('G.board=testBoard.slice();render()');
 run(`onSq(${at('d1')});onSq(${at('d4')})`);
 assert.match(e.board.innerHTML,/data-choice="select"/);assert.match(e.board.innerHTML,/data-choice="support">/);
 run("choosePiece('select')");assert.equal(run('G.sel'),at('d4'));
 run(`onSq(${at('h1')})`);assert.equal(run('G.sel'),at('h1'));
 assert.doesNotMatch(e.board.innerHTML,/data-choice=/);
 run(`onSq(${at('d4')})`);assert.equal(run('G.sel'),at('d4'));
 run(`onSq(${at('d4')})`);assert.equal(run('G.sel'),null);
 run(`onSq(${at('d1')});onSq(${at('a2')})`);assert.equal(run('G.sel'),null);
 run(`onSq(${at('d1')})`);handlers.keydown({key:'Escape',target:{}});assert.equal(run('G.sel'),null);
 run(`onSq(${at('d1')})`);handlers.click({composedPath:()=>[e.board]});assert.equal(run('G.sel'),at('d1'));
 handlers.click({composedPath:()=>[]});assert.equal(run('G.sel'),null);
 run(`onSq(${at('d1')});onSq(${at('d4')});choosePiece('support')`);
 assert.equal(run('G.plan.w'),move('d1','d4'));assert.equal(run('G.locked.w'),true);
 assert.match(e.np.innerHTML,/Pass the device to Black/);assert.doesNotMatch(e.np.innerHTML,/supports/);
});
test('victory and defeat overlays hide during history and return on the live position',()=>{
 for(const [pieces,white,black,types,label] of [
  [{a1:'K',b2:'R',b8:'k'},move('b2','b8'),-1,{w:'human',b:'medium'},'🎉 Victory! 🎉'],
  [{b1:'K',b7:'r',h8:'k'},-1,move('b7','b1'),{w:'human',b:'medium'},'🥶 Defeat 🥲'],
  [{a1:'K',b2:'R',b8:'k'},move('b2','b8'),-1,{w:'medium',b:'human'},'🥶 Defeat 🥲'],
  [{b1:'K',b7:'r',h8:'k'},-1,move('b7','b1'),{w:'medium',b:'human'},'🎉 Victory! 🎉']
 ]){
  const {elements:e,context,run}=gameUI();
  context.testBoard=board(pieces);context.testTypes=types;
  run(`G.board=testBoard.slice();G.types=testTypes;G.plan={w:${white},b:${black}};reveal(G.token)`);
  assert.ok(e.board.innerHTML.includes(label));
  e.prev.onclick();assert.doesNotMatch(e.board.innerHTML,/class="result"/);
  e.next.onclick();assert.ok(e.board.innerHTML.includes(label));
  run('newGame()');assert.doesNotMatch(e.board.innerHTML,/class="result"/);
 }
});
test('a simultaneous loss of both kings displays a draw',()=>{
 const {elements:e,context,run}=gameUI();
 context.testBoard=board({a1:'K',b7:'R',b8:'k',a2:'r'});
 run(`G.board=testBoard.slice();G.plan={w:${move('b7','b8')},b:${move('a2','a1')}};reveal(G.token)`);
 assert.match(e.board.innerHTML,/🤝 Draw 🤝/);
});
