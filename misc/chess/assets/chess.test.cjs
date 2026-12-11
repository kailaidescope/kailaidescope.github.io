const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','chess.html'),'utf8');
const source=html.split('<script>')[1].split('function fmt(')[0];
const {gen,topN,resolve}=vm.runInNewContext(source+'\n;({gen,topN,resolve})');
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
test('only king moves are allowed in check, for both player and AI',()=>{
 const b=board({e1:'K',a1:'R',e8:'r',h8:'k'});
 const moves=gen(b,true,1);
 assert.ok(moves.length);
 assert.ok(moves.every(m=>(m>>6)===at('e1')));
 assert.ok(topN(b,true,100).every(m=>(m>>6)===at('e1')));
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
 assert.equal(n[at('g1')],'.');assert.equal(n[at('f1')],'R');
 assert.deepEqual([...i.d].sort(),['K','n']);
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

function gameUI(){
 const elements={};
 const document={getElementById(id){return elements[id]||(elements[id]={innerHTML:'',value:['dw','db'].includes(id)?'2':['sw','sb'].includes(id)?'medium':'',hidden:false})},addEventListener(){}};
 const context=vm.createContext({document,setTimeout:()=>1,clearTimeout(){}});
 vm.runInContext(html.split('<script>')[1].split('</script>')[0],context);
 for(const id of ['dw','db','sw','sb'])document.getElementById(id);
 return {elements,context,run:code=>vm.runInContext(code,context)};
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
test('victory and defeat overlays follow the human side, persist through history and clear on a new game',()=>{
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
  e.prev.onclick();assert.ok(e.board.innerHTML.includes(label));
  run('newGame()');assert.doesNotMatch(e.board.innerHTML,/class="result"/);
 }
});
test('a simultaneous loss of both kings displays a draw',()=>{
 const {elements:e,context,run}=gameUI();
 context.testBoard=board({a1:'K',b7:'R',b8:'k',a2:'r'});
 run(`G.board=testBoard.slice();G.plan={w:${move('b7','b8')},b:${move('a2','a1')}};reveal(G.token)`);
 assert.match(e.board.innerHTML,/🤝 Draw 🤝/);
});
