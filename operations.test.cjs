// node operations.test.cjs — 단일 HTML에 포함된 실제 게임 코드를 실행한다.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(__dirname+'/index.html','utf8');
class Element {
  children=[]; style={}; classList={remove(){},add(){}};
  set innerHTML(value){this.html=value;this.children=[]}
  appendChild(child){this.children.push(child)}
  prepend(child){this.children.unshift(child)}
  setAttribute(k,v){this[k]=v}
  addEventListener(k,v){this[k]=v}
}
const nodes=Object.fromEntries([...html.matchAll(/id="([a-zA-Z]+)"/g)].map(m=>[m[1],new Element()]));
const document={getElementById:id=>nodes[id],createElement:()=>new Element()};
const source=html.split('<script>')[1].split('</script>')[0];
const math=Object.create(Math);
let seed=5751;
math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const game=vm.runInNewContext(source.replace(/\}\)\(\);\s*$/, `
  return {get s(){return state},init,settleTurn,projectOps,settleAudience,events,stats,
    policies,market,weight,drawEvent,sum,render,headless(){render=log=()=>{}}};
})();`),{document,Math:math});
const {init,settleTurn,events,stats,policies,sum,settleAudience}=game;
assert.equal(game.s.users,2000000);
assert.equal(sum(game.s.audience.sales),1e10);
assert.equal(game.s.issues.length,0);
assert.equal(nodes.nextTurn.disabled,false);
nodes.policy.value='2';nodes.policy.onchange();
assert.equal(game.s.policy,2);
assert.match(nodes.policyNote.textContent,/과금 피로/);
nodes.nextTurn.onclick();
assert.equal(game.s.policy,0);
nodes.restartBtn.onclick();
assert.equal(game.s.turn,1);
game.s.turn=2;
game.s.issues=[events.find(e=>e.id==='queue')];
game.render();
assert(nodes.nextTurn.disabled);
nodes.issues.children[0].children[0].onclick();
assert(!nodes.nextTurn.disabled);
nodes.nextTurn.onclick();
assert.equal(game.s.issues[0].id,'reopen');
nodes.restartBtn.onclick();
assert(!game.s.pending);
game.headless();

const neutral={u:0,r:0};
const model=(ops={},m=neutral,u=0,g='')=>settleAudience(game.s.audience.counts,{...game.s.ops,...ops},m,u,0,g);
assert.equal(sum(model().sales),1e10);
assert.equal(sum(model().counts),2000000);
assert(model({trust:90}).up[0]>model().up[0]);
assert(model({fatigue:95}).down[2]>model().down[2]);
assert(model({debt:95}).leaves>model().leaves);
assert(model({buzz:95}).joins>model().joins);
assert(model({},neutral,-.1,'가챠').counts[3]<model({},neutral,-.1,'서버').counts[3]);
assert(sum(model({},{u:0,r:.04}).sales)>sum(model().sales));
const odds=events.find(e=>e.id==='odds'),base=game.weight(odds);
game.s.ops.risk=90;
assert(game.weight(odds)>base);
game.s.ops.load=65;
assert(game.projectOps().debt>game.s.ops.debt);
init();
const plan=game.s.plan;
let cash;
for(let i=0;i<policies.length;i++){
  init();game.s.plan=plan;game.s.policy=i;
  const prediction=game.projectOps();
  settleTurn();
  if(i===0)cash=game.s.cash;
  assert.equal(game.s.cash,cash-policies[i][1]*1e8);
  assert.deepEqual(game.s.ops,prediction);
}
for(const e of events)for(const c of e.options){
  init();game.s.turn=15;game.s.issues=[e];
  settleTurn();assert.equal(game.s.turn,15);
  game.s.issueChoices[e.id]=c;
  const prediction=game.projectOps();
  settleTurn();
  assert.deepEqual(game.s.ops,prediction);
  assert.equal(game.s.lastProfit,sum(game.s.audience.sales)-game.s.users*3000-(27+c.cost)*1e8);
  if(c.next)assert.equal(game.s.issues[0].id,c.next);
}
let turns=0;
for(let n=0;n<2000;n++){
  init();
  assert.equal(game.s.issues.length,0);
  assert.equal(new Set(game.s.plan).size,6);
  const seen=new Set();
  while(!game.s.gameOver){
    const s=game.s,old=s.users;
    assert.equal(game.market(),s.plan[Math.floor((s.turn-1)/5)]);
    for(const e of s.issues){
      assert(!seen.has(e.id));seen.add(e.id);
      s.issueChoices[e.id]=e.options[math.random()<.5?0:1];
    }
    s.policy=Math.floor(math.random()*policies.length);
    s.ssr=(10+Math.floor(math.random()*91))/1000;
    s.selectedSkill=['community','viral','showcase','review'].find((id,i)=>s.skillUses[id]<[3,2,2,4][i]&&math.random()<.23)||null;
    settleTurn();turns++;
    const a=s.audience;
    assert.equal(sum(a.counts),s.users);
    assert.equal(old+a.joins-a.leaves,s.users);
    assert(s.users<=5000000 && s.turn<=30);
    assert([...a.counts,...a.sales].every(x=>Number.isSafeInteger(x)&&x>=0));
    assert.equal(a.sales[0],0);
    assert.equal(s.cash,8e9+s.cumulative);
    for(const key in stats)assert(s.ops[key]>=0&&s.ops[key]<=100);
  }
}
console.log('OK',events.length,'events,',turns,'turns');
