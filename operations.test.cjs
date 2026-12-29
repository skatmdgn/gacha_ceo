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
const nodes=Object.fromEntries([...html.matchAll(/id="([a-zA-Z-]+)"/g)].map(m=>[m[1],new Element()]));
const document={getElementById:id=>nodes[id],createElement:()=>new Element()};
const source=html.split('<script>')[1].split('</script>')[0];
const math=Object.create(Math);
let seed=5751;
math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const game=vm.runInNewContext(source.replace(/\}\)\(\);\s*$/, `
  return {get s(){return state},init,settleTurn,projectOps,settleAudience,events,stats,
    skillDefs,repeatPenalty,pull,bannerPlan,availableId,market,weight,drawEvent,sum,render,headless(){render=log=()=>{}}};
})();`),{document,Math:math});
const {init,settleTurn,events,stats,skillDefs,sum,settleAudience}=game;
assert.equal(game.s.users,2000000);
assert.equal(sum(game.s.audience.sales),1e10);
assert.equal(game.s.issues.length,0);
assert.equal(nodes.nextTurn.disabled,false);
assert.equal(nodes.policy,undefined);
assert.equal(nodes.skills.children.length,10);
// 퍼센트는 SSR 선택 영역의 세 가지 값에서만 허용한다.
function verifyVisibleEffects(){
  const visible=el=>[el.textContent,el.html?.replace(/<[^>]*>/g,''),...el.children.map(visible)].join(' ');
  const allowed=['ssrValue','forecastUsers','forecastRevenue'];
  for(const [id,el] of Object.entries(nodes)){
    if(allowed.includes(id))assert.match(el.textContent,/%$/);
    else assert.doesNotMatch(visible(el),/%/,id);
  }
  for(const [key,[label]] of Object.entries(stats)){
    assert(nodes.meters.html.includes(label+'</strong> <b'));
    assert(nodes.meters.html.includes('>'+game.s.ops[key]+'</b>'));
  }
  const signed=n=>(n>0?'+':'')+n;
  const forecast=game.projectOps();
  for(const [key,[label]] of Object.entries(stats)){
    const diff=forecast[key]-game.s.ops[key];
    if(diff){
      assert(nodes.opsPreview.textContent.includes(label+' '+signed(diff)));
      assert(nodes.meters.html.includes('→ '+forecast[key]+' ('+signed(diff)+')'));
    }
  }
  skillDefs.forEach((skill,i)=>{
    const card=visible(nodes.skills.children[i]);
    for(const [key,value] of Object.entries(skill.ops)){
      assert(card.includes(stats[key][0]+' '+signed(value)),card);
    }
  });
}
assert(html.includes('큰 폭으로 SSR 확률 변경은 조작 의심을 살 수 있습니다.'));
assert.doesNotMatch(html,/두 턴 연속 큰 폭|SSR 유저 효과|SSR 객단가 효과/);
verifyVisibleEffects();
for(const e of events){
  game.s.issues=[e];game.render();verifyVisibleEffects();
}
game.s.issues=[];game.render();
const choose=id=>nodes.skills.children[skillDefs.findIndex(s=>s.id===id)].onclick();
assert.deepEqual(Array.from(skillDefs,x=>x.cost),[0,0,0,0,2,3,5,5,8,15]);
assert(html.indexOf('id="season"')<html.indexOf('1. 이번 턴 SSR 확률'));
// 카드와 탭으로 모든 설정을 선택한다.
assert.equal(nodes.strategy.children.length,3);
assert.equal(nodes.proposals.children.length,3);
assert.equal(nodes.quickLaunch.children.length,2);
assert(nodes.eventPanel.hidden && !nodes.skillPane.hidden && nodes.report.hidden);
nodes.strategy.children[0].onclick();
assert.equal(game.s.ssr,.03);
nodes.strategy.children[1].onclick();
nodes.proposals.children[0].onclick();
assert.equal(game.bannerPlan().cost,14);
nodes.quickLaunch.children[0].onclick();
nodes.quickEdition.children[1].onclick();
assert.equal(game.bannerPlan().cost,21);
assert.equal(game.s.studio.pick.edition,1);
assert.match(nodes.spend.textContent,/21억/);
nodes.cancelLaunch.onclick();
assert.equal(game.bannerPlan().cost,14);
nodes.cancelDev.onclick();
assert.equal(game.bannerPlan().cost,0);
assert.equal(game.s.ssr,.07);
const audit=skillDefs.findIndex(x=>x.id==='audit');
for(let i=0;i<2;i++){
  game.s.issues=[];choose('audit');settleTurn();
}
assert(nodes.skills.children[audit].disabled);
init();
choose('community');verifyVisibleEffects();choose('gift');verifyVisibleEffects();
assert.equal(game.s.selectedSkill,'gift');
choose('gift');assert.equal(game.s.selectedSkill,null);
choose('gift');
assert.match(nodes.opsPreview.textContent,/과금 피로/);
nodes.nextTurn.onclick();
assert.equal(game.s.selectedSkill,null);
assert.equal(game.s.studio.samples[0][0].tickets,22);
assert.equal(game.s.skillUses.community,0);
nodes.restartBtn.onclick();
assert.equal(game.s.turn,1);
game.s.turn=2;
game.s.issues=[events.find(e=>e.id==='queue')];
game.render();
assert(nodes.nextTurn.disabled);assert(!nodes.issueJump.hidden);
nodes.issues.children[0].children[0].onclick();
assert(!nodes.nextTurn.disabled);
nodes.nextTurn.onclick();
assert.equal(game.s.issues[0].id,'reopen');
nodes.restartBtn.onclick();
assert(!game.s.pending);
assert.doesNotMatch(html,/<(select|details|summary)\b/i);
nodes.tabs.children[1].onclick();
assert(!nodes.report.hidden && nodes.skillPane.hidden);
nodes.tabs.children[2].onclick();
assert(!nodes.history.hidden);
nodes.tabs.children[0].onclick();
const names=new Set();
for(let i=0;i<5;i++){
  for(const btn of nodes.proposals.children)names.add(btn.html.split(' · ')[0]);
  nodes.devPager.children[2].onclick();
}
assert.equal(names.size,14);
for(let i=0;i<5;i++){
  const btn=nodes.proposals.children.find(b=>b.html.includes('설아'));
  if(btn){btn.onclick();break}
  nodes.devPager.children[2].onclick();
}
nodes.focus.children[1].onclick();
nodes.promo.children[1].onclick();
nodes.quickLaunch.children[0].onclick();
nodes.quickLaunch.children[1].onclick();
nodes.quickLaunch.children[0].onclick();
assert.equal(game.s.studio.pick.a,1);
assert.equal(game.s.studio.pick.b,-1);
nodes.cancelLaunch.onclick();
nodes.quickLaunch.children[0].onclick();
nodes.quickLaunch.children[1].onclick();
nodes.guarantee.children[1].onclick();
nodes.quickEdition.children[2].onclick();
verifyVisibleEffects();
assert.equal(game.bannerPlan().cost,34);
assert.equal(game.projectOps().load,game.s.ops.load-3+7+8+(game.market().delta.load||0));
settleTurn();
verifyVisibleEffects();
assert.equal(game.s.studio.roster[2].art,94);
assert.match(nodes.finished.textContent,/설아/);
assert.match(nodes.receipt.html,/설아 개발 10억/);
assert.equal(game.s.receipt.extra,34e8);
assert.equal(game.s.receipt.profit,game.s.lastProfit);
assert(nodes.quickLaunch.hidden);
assert(game.s.studio.roster[2].ready);
assert.equal(game.s.studio.last.paid[0],0);
assert.equal(game.s.lastProfit,sum(game.s.audience.sales)-game.s.users*3000-61e8);
assert(nodes.guarantee.hidden);
assert.equal(game.s.studio.live.rule,1);
assert.equal(game.bannerPlan().cost,0);
for(const e of game.s.issues)game.s.issueChoices[e.id]=e.options[0];
settleTurn();
assert.equal(game.s.studio.live,null);
assert(!game.availableId(0));
assert(game.s.studio.samples.flat().every(v=>!v.miss[0]&&!v.miss[1]));
game.s.turn=6;
assert(game.availableId(0));
game.s.studio.pick.a=0;
assert.equal(game.bannerPlan().cost,2);
init();
assert.equal(game.s.studio.last,null);
assert.equal(game.s.studio.roster[2].ready,false);
const v={points:0,copies:{},miss:[0,0]},banner={ids:[0,1],rule:0,rate:.07};
const miss=()=>1;
game.pull(v,banner,0,199,miss);
assert.equal(v.points,199);
game.pull(v,banner,1,1,miss);
assert.equal(v.copies[1],1);
assert.equal(v.points,0);
banner.rule=1;
game.pull(v,banner,0,329,miss);
game.pull(v,banner,1,1,miss);
assert.equal(v.copies[0],undefined);
game.pull(v,banner,0,1,miss);
assert.equal(v.copies[0],1);
assert.equal(v.miss[0],0);
game.pull(v,banner,1,1,()=>0);
assert.equal(v.miss[1],0);
assert.equal(v.copies[1],2);
game.s.turn=30;
game.s.studio.pick.dev=3;
assert.equal(game.bannerPlan().dev,null);
game.s.studio.pick.a=1;
settleTurn();
assert.equal(game.s.studio.live,null);
init();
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
for(const [id,cost] of [[null,0],['qa',0],['gift',0],['rest',0],['maintenance',0],['audit',5],['showcase',15]]){
  init();game.s.plan=plan;game.s.selectedSkill=id;
  const prediction=game.projectOps();
  if(id==='showcase'){
    assert.equal(prediction.buzz,50-2+28+(game.market().delta.buzz||0));
    assert.equal(prediction.load,15-3+20+(game.market().delta.load||0));
  }
  settleTurn();
  assert.equal(game.s.lastProfit,sum(game.s.audience.sales)-game.s.users*3000-(27+cost)*1e8);
  assert.deepEqual(game.s.ops,prediction);
  if(id&&cost===0)assert(!skillDefs.find(s=>s.id===id).uses);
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
for(const skill of skillDefs.filter(x=>!x.cost)){
  init();
  for(const [history,n] of [[[],0],[[skill.id,null,null],1],[[skill.id,null,skill.id],2],[[skill.id,null,null,null],0]]){
    game.s.skillHistory=history;
    const penalty=game.repeatPenalty(skill);
    assert.equal(!!penalty.text,!!n);
    if(skill.id==='qa')assert.equal(penalty.ops.trust,-8*n);
    if(skill.id==='rest')assert.equal(penalty.ops.buzz,-6*n);
    if(skill.id==='maintenance')assert.equal(penalty.u,-.02*n);
    if(skill.id==='gift')assert.equal(penalty.r,-.05*n);
  }
}
init();
const random=math.random;
math.random=()=>.01;
for(let i=0;i<3;i++){
  game.s.selectedSkill='fakeAd';game.s.issues=[];settleTurn();
}
assert.equal(game.s.warnings,1);
assert.equal(game.s.incidents.fakeAd,0);
math.random=random;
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
    s.ssr=(10+Math.floor(math.random()*91))/1000;
    const skill=skillDefs[Math.floor(math.random()*(skillDefs.length+1))];
    s.selectedSkill=skill && s.skillUses[skill.id]<(skill.uses??Infinity)?skill.id:null;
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


let tested=0;
for(let n=0;n<30;n++){
  init();
  while(!game.s.gameOver){
    const s=game.s,z=s.studio,p=z.pick;
    const ready=z.roster.filter(c=>game.availableId(c.id));
    if(!z.live){
      p.a=ready[0]?.id??-1;p.b=ready[1]?.id??-1;
      p.rule=n%2;p.edition=n%3;
    }
    if(!z.project){
      p.dev=z.roster.find(c=>!c.ready)?.id??-1;
      p.focus=(n+s.turn)%3;p.tease=n%2;
    }
    for(const e of s.issues)s.issueChoices[e.id]=e.options[0];
    const cost=game.bannerPlan().cost+s.issues.reduce((t,e)=>t+e.options[0].cost,0);
    settleTurn();tested++;
    assert.equal(s.lastProfit,sum(s.audience.sales)-s.users*3000-(27+cost)*1e8);
    assert.equal(s.users,sum(s.audience.counts));
    assert.equal(s.audience.sales[0],0);
    assert(s.studio.samples.flat().every(v=>v.tickets>=0&&v.points<200&&v.miss.every(x=>x<330)));
  }
}
console.log('OK pickup turns',tested);
