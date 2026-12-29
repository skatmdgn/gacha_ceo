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
    prepareTurn,assessRelease,bringBack,runPickup,skillDefs,repeatPenalty,pull,bannerPlan,market,weight,drawEvent,sum,render,headless(){render=log=()=>{}}};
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
assert(nodes.eventPanel.hidden && nodes.skillPane.hidden && nodes.report.hidden && !nodes.history.hidden);
assert.doesNotMatch(html,/캐릭터 제작실|devPager|launchPager|quickLaunch/);
const offers=JSON.stringify(game.s.studio.offers);
nodes.strategy.children[0].onclick();
assert.equal(game.s.ssr,.03);
for(let i=0;i<3;i++){
  nodes.proposals.children[i].onclick();
  assert.equal(game.bannerPlan().cost,[4,4,7][i]);
  assert.equal(game.bannerPlan().b.rate,.03);
  assert.equal(nodes.proposals.children.filter(x=>x['aria-pressed']).length,1);
  verifyVisibleEffects();
}
nodes.tabs.children[0].onclick();
nodes.strategy.children[1].onclick();
assert.equal(offers,JSON.stringify(game.s.studio.offers));
assert.equal(game.bannerPlan().b.rate,.07);
nodes.hold.children[0].onclick();
assert.equal(game.bannerPlan().cost,0);
assert.equal(game.bannerPlan().b,null);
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
init();
assert(!nodes.history.hidden);
nodes.proposals.children[2].onclick();
const selected=game.bannerPlan().b;
const predicted=game.projectOps();
settleTurn();
assert.deepEqual(game.s.ops,predicted);
assert.equal(game.s.receipt.extra,7e8);
assert.equal(game.s.receipt.profit,game.s.lastProfit);
assert.equal(game.s.studio.last.id,selected.id);
assert.equal(game.s.studio.last.turn,1);
assert.equal(game.s.studio.last.paid[0],0);
assert(nodes.receipt.html.includes(game.s.receipt.release.grade));
assert(nodes.receipt.html.includes('보류 대비 순이익'));
assert(nodes.pickResults.html.includes(game.s.receipt.release.grade));
assert.equal(game.bannerPlan().cost,0);
assert(!game.s.studio.offers.some(o=>o.id===selected.id));
game.s.issues=[];
nodes.proposals.children[0].onclick();
nodes.hold.children[0].onclick();
settleTurn();
assert.equal(game.s.receipt.extra,0);
assert.equal(game.s.receipt.release,null);
assert(!nodes.receipt.html.includes('보류 대비 순이익'));
assert.equal(game.s.studio.last.turn,1);
init();
const v={points:0,copies:{},miss:0},banner={id:0,rule:0,rate:.07};
const miss=()=>1;
game.pull(v,banner,199,miss);
assert.equal(v.points,199);
banner.id=1;
game.pull(v,banner,1,miss);
assert.equal(v.copies[1],1);
assert.equal(v.points,0);
banner.rule=1;
game.pull(v,banner,329,miss);
assert.equal(v.copies[1],1);
game.pull(v,banner,1,miss);
assert.equal(v.copies[1],2);
assert.equal(v.miss,0);
game.pull(v,banner,1,()=>0);
assert.equal(v.copies[1],3);
game.s.turn=30;
game.prepareTurn();game.render();
nodes.proposals.children[2].onclick();
settleTurn();
assert.equal(game.s.studio.last.turn,30);
assert(nodes.finalRelease.html.includes(game.s.receipt.release.grade));
const before={counts:[1000],sales:[10e8]};
for(const [gain,grade] of [[25,'대박'],[12,'흥행'],[3,'흑자'],[1,'본전'],[-2,'부진'],[-5,'쪽박']]){
  const after={counts:[1000],sales:[(14+gain)*1e8]};
  assert.equal(game.assessRelease({},4e8,after,before,0).grade,grade);
}
const nearCap={counts:[4999990,0,0,0],joins:0};
assert.equal(game.bringBack(nearCap,1000),10);
assert.equal(nearCap.counts[0],5000000);
init();
game.s.turn=5;game.s.studio.peak=95;game.s.studio.inactive=100000;game.s.studio.streak=2;
game.prepareTurn();game.render();
nodes.proposals.children[2].onclick();
assert.equal(game.bannerPlan().delta.fatigue,-8);
settleTurn();
assert.equal(game.s.receipt.release.returned,30000);
assert.equal(game.s.studio.streak,0);
assert(nodes.receipt.html.includes('복귀'));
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


let tested=0;const grades={};
for(let n=0;n<30;n++){
  init();
  while(!game.s.gameOver){
    const s=game.s,z=s.studio;
    assert.equal(z.selected,-1);
    assert.equal(new Set(z.offers.map(o=>o.id)).size,3);
    assert.equal(z.offers.filter(o=>o.type===2).length,s.turn%5===0?1:0);
    for(const o of z.offers){
      const c=z.roster[o.id];
      if(c.last){
        assert(s.turn-c.last>=[4,8,10][o.type]);
        assert.equal(o.cost,[2,5,8][o.type]);
        assert.equal(o.type,c.edition);
      }
    }
    z.selected=(s.turn+n)%3;
    const ids=z.offers.map(o=>o.id);
    for(const e of s.issues)s.issueChoices[e.id]=e.options[0];
    const cost=game.bannerPlan().cost+s.issues.reduce((t,e)=>t+e.options[0].cost,0);
    settleTurn();tested++;
    const result=s.receipt.release;
    assert.equal(result.net,result.sales-result.users*3000-result.cost);
    grades[result.grade]=(grades[result.grade]||0)+1;
    if(!s.gameOver)assert(z.offers.every(o=>!ids.includes(o.id)));
    assert.equal(s.lastProfit,sum(s.audience.sales)-s.users*3000-(27+cost)*1e8);
    assert.equal(s.users,sum(s.audience.counts));
    assert.equal(s.audience.sales[0],0);
    assert(s.studio.samples.flat().every(v=>v.tickets>=0&&v.points<200&&v.miss===0));
  }
}
console.log('OK pickup turns',tested,grades);
// 같은 캐릭터와 난수에서 특화 하나만 교체해 효과를 비교한다.
const saved=seed;
function trial(focus){
  seed=saved;init();
  game.s.studio.selected=0;
  game.s.studio.offers[0].focus=focus;
  const plan=game.bannerPlan(),res=game.runPickup(plan);
  return {buzz:plan.delta.buzz,growth:res.growth,paid:game.s.studio.last.paid};
}
const combat=trial('전투'),art=trial('외형'),story=trial('스토리');
assert(art.buzz>combat.buzz);
assert(story.growth>art.growth);
assert(combat.paid[3]>story.paid[3]);
for(const target of [0,1,2]){
  init();
  for(let turn=1;turn<=30;turn++){
    const z=game.s.studio;
    if(turn>1){game.s.turn=turn;game.prepareTurn()}
    assert.equal(new Set(z.offers.map(o=>o.id)).size,3);
    assert.equal(z.offers.some(o=>o.type===2),turn%5===0);
    const chosen=z.offers.find(o=>o.type===target)||z.offers[0];
    const c=z.roster[chosen.id];
    if(c.last)assert(turn-c.last>=[4,8,10][chosen.type]);
    c.last=turn;
  }
}
