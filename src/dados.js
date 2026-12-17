/* Mesa de dados: fórmulas, rolagens e animação. */
import { $, STATS, clamp, esc, mod, store, toast, uid } from './util.js';
import { S, ownerNameOf, ui } from './estado.js';
import { pic } from './imagens.js';
import { find, paint, write } from './banco.js';
import { myPub } from './jogador.js';
import { fmtTime } from './chat.js';
import { setView } from './acesso.js';
import { obsMode } from './overlays.js';
import { d20Of, showCheck } from './teste-cd.js';

/* ---------- dice: rolls/<id> in Firestore; each seat (master + every character) has a felt box where its last roll lands ---------- */
const DIE_SIDES=[4,6,8,10,12,20,100];
const DIE_SHAPE={4:'50,8 94,88 6,88',6:'12,12 88,12 88,88 12,88',8:'50,4 95,50 50,96 5,50',10:'50,4 94,40 50,96 6,40',12:'50,4 95,36 78,93 22,93 5,36',20:'50,3 93,27 93,73 50,97 7,73 7,27',100:'50,4 94,40 50,96 6,40'};
const ABBR_STAT={FOR:'str',STR:'str',DES:'dex',DEX:'dex',CON:'con',INT:'int',SAB:'wis',WIS:'wis',CAR:'cha',CHA:'cha'};
const isStat=k=>STATS.some(x=>x[0]===k);
const statName=k=>(STATS.find(x=>x[0]===k)||['',''])[1];
export const statMod=(c,k)=>isStat(k)?Math.floor(((Number(c&&c[k])||10)-10)/2):0;
export const num=v=>Math.trunc(Number(v))||0;
const dropOf=g=>Number.isInteger(g.drop)?g.drop:-1;
const dieLbl=s=>'d'+(s===100?'%':s);
const dieSvg=s=>`<svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="${DIE_SHAPE[s]||DIE_SHAPE[6]}"/></svg>`;
let rolls=[],localRolls=[],rollsSeen=null,rollsErr='';
export const freshIds=new Set();
const diceUI={n:1,adv:0,san:false,bonus:0,expr:'',stat:store.get('tri-dice-stat')||'',hidden:store.get('tri-dice-hidden')==='1',logOpen:false,clearAsk:false,dc:0};
export function rnd(s){const a=new Uint32Array(1),lim=Math.floor(4294967296/s)*s;do crypto.getRandomValues(a);while(a[0]>=lim);return a[0]%s+1}
/* "2d6+3", "1d20 + FOR - 1", "d%": dice, signed numbers and attribute abbreviations; any other text is ignored */
function parseFormula(str,c){
  const p={groups:[],flat:0,touched:false};
  const src=String(str||'').toUpperCase().replace(/\s+/g,'').replace(/D%/g,'D100');
  const re=/([+-]?)(?:(\d*)D(\d+)|(\d+)|(FOR|STR|DES|DEX|CON|INT|SAB|WIS|CAR|CHA))/g;let m;
  while((m=re.exec(src))){const sg=m[1]==='-'?-1:1;
    if(m[3]){if(p.groups.length<6)p.groups.push({n:clamp(m[2]||1,1,20),s:clamp(m[3],2,100),neg:sg<0});p.touched=true}
    else if(m[4]){if(m[1]){p.flat+=sg*clamp(m[4],0,999);p.touched=true}}
    else if(m[1]||m.index===0){p.flat+=sg*statMod(c,ABBR_STAT[m[5]]);p.touched=true}}
  return p;
}
export const exprOf=p=>(p.groups||[]).map((g,i)=>(g.neg?'-':i?'+':'')+g.n+dieLbl(g.s)).join('')+(p.flat?(p.flat>0?'+':'')+p.flat:'');
/* a skill rolls its "Dados" plus the chosen attribute's modifier; with only a modifier it becomes a d20 test */
export function skillParse(s,c){
  const p=parseFormula(s.dice,c);if(isStat(s.stat)){p.flat+=statMod(c,s.stat);p.touched=true}
  if(!p.groups.length){if(!p.touched)return null;p.groups.push({n:1,s:20,neg:false})}
  return p;
}
/* advantage/disadvantage rolls the first single d20 twice and drops one */
function makeRoll(p,adv){
  let total=p.flat,used=0;
  const groups=p.groups.map(g=>{const r=Array.from({length:g.n},()=>rnd(g.s));let drop=-1;
    if(adv&&!used&&g.s===20&&g.n===1&&!g.neg){r.push(rnd(20));drop=adv>0?(r[0]>=r[1]?1:0):(r[0]<=r[1]?1:0);used=adv}
    const sum=r.reduce((a,v,i)=>a+(i===drop?0:v),0);total+=g.neg?-sum:sum;return{s:g.s,r,drop,neg:!!g.neg}});
  return{groups,total,adv:used};
}
function natOf(r){
  const g=(r.groups||[]).find(g=>num(g.s)===20&&!g.neg&&(g.r||[]).length-(dropOf(g)>=0?1:0)===1);if(!g)return 0;
  const v=num(g.r.find((_,i)=>i!==dropOf(g)));return v===20?1:v===1?-1:0;
}
const breakdown=r=>(r.groups||[]).map((g,i)=>{const d=dropOf(g);return (g.neg?' − ':i?' + ':'')+'['+(g.r||[]).map((v,j)=>j===d?`<s>${num(v)}</s>`:num(v)).join(', ')+']'}).join('')+(num(r.flat)?(num(r.flat)>0?' + ':' − ')+Math.abs(num(r.flat)):'');
const myChar=()=>{const p=myPub();return p?find('chars',p.id)||null:null};
export function canRollFor(col,c){if(!S.db||!c)return false;if(col==='mnpcs')return S.unlocked;if(col!=='chars')return false;if(S.unlocked)return true;const p=myPub();return !!p&&p.id===c.id}
export function rollerIdentity(c,col){
  if(c&&col==='mnpcs')return{charId:'master',who:String(c.name||'NPC').slice(0,80),from:'master'};
  if(c&&col==='chars')return{charId:c.id,who:String(c.name||'Personagem').slice(0,80),from:S.unlocked?'master':'player'};
  if(S.unlocked)return{charId:'master',who:'Mestre',from:'master'};
  const p=myPub();return p?{charId:p.id,who:String(p.name||'Jogador').slice(0,80),from:'player'}:null;
}
function markFresh(id){freshIds.add(id);setTimeout(()=>{freshIds.delete(id);renderDice()},2600)}
export async function doRoll(p,label,who,opts={}){
  if(!S.db||!who){toast('Entre com Google e escolha seu personagem para rolar.');return}
  if(!p.groups.length){toast('A fórmula precisa de dados, ex.: 1d20+3.');return}
  /* "Dano de sanidade" vale para qualquer dado: o total sai da sanidade do personagem que rolou */
  const san=!opts.noAdv&&diceUI.san,target=san?sanTarget(who):null;
  if(san&&!target){toast('Dano de sanidade só vale para personagens de jogador.');return}
  const res=makeRoll(p,opts.noAdv||san?0:diceUI.adv),id=uid();if(!opts.noAdv){diceUI.adv=0;diceUI.san=false}
  const dmg=san?Math.max(0,res.total):0,dc=!san&&diceUI.dc&&d20Of(res)?diceUI.dc:0;
  const doc={...who,label:String(label||'').slice(0,80),expr:(exprOf(p)+(san?' · dano de sanidade':res.adv>0?' · vantagem':res.adv<0?' · desvantagem':'')).slice(0,80),groups:res.groups,flat:p.flat,total:res.total,uid:S.me?S.me.uid:'',at:Date.now(),...(san?{sanDmg:dmg}:{}),...(dc?{dc}:{})};
  markFresh(id);
  if(S.unlocked&&diceUI.hidden){localRolls=[{id,...doc,secret:true},...localRolls].slice(0,20);announce(localRolls[0]);showCheck(localRolls[0]);if(san)applySanDamage(target,dmg);renderDice();return doc}
  try{await S.db.collection('rolls').doc(id).set(doc)}
  catch(e){freshIds.delete(id);toast(e&&e.code==='invalid_argument'?'O banco recusou a rolagem: confira se as regras novas do Firestore foram publicadas.':'Não foi possível rolar agora. Tente de novo.');renderDice();return null}
  if(san)applySanDamage(target,dmg);
  showCheck(doc);
  renderDice();return doc;
}
/* the character a sanity-damage roll hits: the one it was rolled for (NPCs and the master's own seat have no sanity) */
const sanTarget=who=>who&&who.charId&&who.charId!=='master'?find('chars',who.charId)||null:null;
/* from the table the master has no character: the hit goes to the player sheet open on screen */
const openSheetChar=()=>find('chars',ui.view==='master'?ui.mpSel:ui.sel)||null;
function applySanDamage(c,dmg){
  const nm=c.name||'Personagem',old=clamp(c.sanity??100,0,100);
  if(dmg<=0){toast(nm+': nenhum dano de sanidade.');return}
  const v=Math.max(0,old-dmg);if(v===old){toast(nm+' já está com sanidade 0.');return}
  write('chars',c.id,{sanity:v});
  /* write() only mirrors the public summary for the master; the player updates it here (rules allow lowering it) */
  if(!S.unlocked){const pp=S.pub.find(x=>x.id===c.id);if(pp)pp.sanity=v;S.db.collection('public').doc(c.id).update({sanity:v}).catch(()=>{})}
  toast(`${nm} perdeu ${dmg} de sanidade (${old} → ${v}).`+(v===0?' Entrou em ruptura!':''));
}
/* rolls from the table: "Rolar com" (players) and the bonus apply to every die rolled here */
function trayRoll(p,label){
  const c=S.unlocked?null:myChar(),st=c&&isStat(diceUI.stat)?diceUI.stat:'';
  if(st){p.flat+=statMod(c,st);label+=' + '+statName(st)}
  if(diceUI.bonus)p.flat+=diceUI.bonus;
  /* the master's sanity-damage roll lands on the seat of the character it hits */
  const t=S.unlocked&&diceUI.san?openSheetChar():null;
  if(S.unlocked&&diceUI.san&&!t){toast('Abra a ficha de um jogador para aplicar dano de sanidade.');return}
  if(t)label='Dano de sanidade · '+label;
  doRoll(p,label,t?rollerIdentity(t,'chars'):rollerIdentity());
}
export function sheetRoll(col,c,d){
  if(!canRollFor(col,c)){toast('Só o dono do personagem e o mestre rolam por esta ficha.');return}
  const who=rollerIdentity(c,col);
  if(d.rollStat){if(isStat(d.rollStat))doRoll({groups:[{n:1,s:20,neg:false}],flat:statMod(c,d.rollStat)},'Teste de '+statName(d.rollStat),who);return}
  const s=(c.skills||[]).find(x=>x.id===d.rollSkill),p=s&&skillParse(s,c);if(p)doRoll(p,s.name||'Habilidade',who);
}
export function watchRolls(){
  if(!S.db||obsMode||watchRolls.on)return;watchRolls.on=true;
  S.db.collection('rolls').orderBy('at','desc').limit(40).onSnapshot(s=>{
    const list=s.docs.map(d=>({id:d.id,...d.data()}));rollsErr='';
    if(rollsSeen&&S.unlocked){rollsSincePrune+=list.filter(r=>!rollsSeen.has(r.id)).length;if(rollsSincePrune>=20){rollsSincePrune=0;pruneRolls()}}
    if(rollsSeen)for(const r of list)if(!rollsSeen.has(r.id)&&num(r.at)>Date.now()-20000){if(!freshIds.has(r.id))markFresh(r.id);announce(r);if(r.uid!==(S.me&&S.me.uid)&&(natOf(r)||num(r.dc)))showCheck(r)}
    rollsSeen=new Set(list.map(r=>r.id));rolls=list;renderDice();
  },e=>{rollsErr=e&&e.code==='invalid_argument'?'perm':'net';renderDice()});
}
/* the master's device keeps the table small: only the newest 60 rolls survive */
let rollsSincePrune=0;
export async function pruneRolls(){try{const s=await S.db.collection('rolls').orderBy('at','desc').get();for(const d of s.docs.slice(60))await S.db.collection('rolls').doc(d.id).delete()}catch(e){}}
async function clearRolls(){
  try{const s=await S.db.collection('rolls').get();await Promise.all(s.docs.map(d=>S.db.collection('rolls').doc(d.id).delete()));localRolls=[];toast('Mesa de dados limpa.')}
  catch(e){toast('Não foi possível limpar a mesa.')}
  renderDice();
}
export const seatList=()=>[{id:'master',name:'Mestre'},...S.pub.map(p=>({id:p.id,name:p.name||'Personagem',portrait:p.portrait,sub:ownerNameOf(p)}))];
/* no modo pergaminho os dados de cada papel são 3D (mesa3d.js): o canvas leva os dados como "lados:valor:marcas" */
const felt3dOn=()=>document.body.classList.contains('pmode')&&!obsMode;
function felt3d(r,fresh){
  if(!felt3dOn())return '';const n=natOf(r);
  const spec=(r.groups||[]).slice(0,6).flatMap(g=>{const d=dropOf(g),s=clamp(g.s,2,100);return (g.r||[]).slice(0,8).map((v,j)=>`${s}:${clamp(v,0,999)}:${j===d?'d':''}${j!==d&&s===20&&n>0&&!g.neg?'c':''}`)}).join(',');
  return `<canvas class="felt3d" aria-hidden="true" data-d="${spec}" data-k="${esc(String(r.id||r.at||''))}"${fresh?' data-fresh="1"':''}></canvas>`;
}
let mesa3d=null;
function paint3d(root){
  const cvs=[...root.querySelectorAll('canvas.felt3d:not([data-on])')];if(!cvs.length)return;
  (mesa3d||(mesa3d=import('./mesa3d.js'))).then(m=>{for(const cv of cvs){
    if(!cv.isConnected||cv.dataset.on)continue;const felt=cv.parentElement,pr=parseFloat(getComputedStyle(felt).paddingRight)||0;
    let h=0;for(const ch of cv.dataset.k||'')h=(h*31+ch.charCodeAt(0))>>>0;
    try{if(m.paintFelt(cv,{spec:cv.dataset.d,seed:(h%100003)/100003,fresh:cv.dataset.fresh==='1',area:{w:felt.clientWidth-pr+8}})){cv.dataset.on='1';felt.classList.add('on3d')}}catch(e){}
  }}).catch(()=>{});
}
function diceHTML(r,fresh){
  let i=0;const n=natOf(r);
  return (r.groups||[]).slice(0,6).map(g=>{const s=clamp(g.s,2,100),d=dropOf(g);
    return (g.r||[]).slice(0,21).map((v,j)=>{const val=clamp(v,0,999),kept=j!==d;
      const cls=['die','d'+s,fresh?'fresh':'',kept?'':'drop',kept&&s===20&&n&&!g.neg?(n>0?'crit':'fumble'):''].filter(Boolean).join(' ');
      return `<span class="${cls}" style="--i:${i++}" data-s="${s}" data-v="${val}">${dieSvg(s)}<b>${val}</b></span>`}).join('')}).join('');
}
export function seatHTML(seat,r,mine){
  const fresh=!!r&&freshIds.has(r.id),n=r?natOf(r):0;
  const sub=r&&r.who&&r.who!==seat.name?r.who:seat.sub;
  const ini=seat.id==='master'?'M':String(seat.name||'?').split(/\s+/).filter(w=>/^[A-ZÀ-Þ]/.test(w)).slice(0,2).map(w=>w[0]).join('')||String(seat.name||'?').charAt(0).toUpperCase();
  const head=`<div class="seat-head" data-ini="${esc(ini)}">${seat.id==='master'?'<span class="seat-gm" aria-hidden="true">♛</span>':pic(seat)}<span><b>${esc(seat.name)}</b>${sub?`<small>${esc(sub)}</small>`:''}</span></div>`;
  if(!r)return `<div class="seat${mine?' me':''}">${head}<div class="seat-felt"><span class="seat-idle">Nenhuma rolagem</span></div></div>`;
  /* um dado só (contando o da vantagem descartado como fora) e sem bônus: o próprio dado já é o resultado */
  const kept=(r.groups||[]).reduce((a,g)=>a+(g.r||[]).length-(dropOf(g)>=0?1:0),0),simple=kept===1&&!num(r.flat);
  return `<div class="seat${mine?' me':''}${fresh?' fresh':''}${simple?' simple':''}${n>0?' crit':n<0?' fumble':''}">${head}<div class="seat-felt" title="${esc(r.label||r.expr)}">${diceHTML(r,fresh)}${felt3d(r,fresh)}</div>
    <div class="seat-res"><span class="seat-lbl" title="${esc(r.label)}">${r.secret?'🔒 ':''}${esc(r.label||r.expr)}</span><b class="seat-total">${num(r.total)}</b></div>
    <div class="seat-expr">${esc(r.expr)}${r.sanDmg!=null?` · <em class="san-dmg">−${num(r.sanDmg)} sanidade</em>`:''}${n>0?' · <em>Crítico!</em>':n<0?' · <em>Falha crítica</em>':''}</div></div>`;
}
function rollerHTML(){
  if(!rollerIdentity())return '<p class="hint">Entre com Google e escolha seu personagem para rolar.</p>';
  const c=S.unlocked?null:myChar();
  return `<div class="roller">
    <div class="roller-row"><div class="qty" role="group" aria-label="Quantidade de dados"><button class="btn sm" data-dq="-1" aria-label="Menos um dado" ${diceUI.n<=1?'disabled':''}>−</button><b>${diceUI.n}</b><button class="btn sm" data-dq="1" aria-label="Mais um dado" ${diceUI.n>=20?'disabled':''}>+</button></div>
      <div class="dbtns">${DIE_SIDES.map(s=>`<button class="dbtn" data-die="${s}" title="Rolar ${diceUI.n}${dieLbl(s)}">${dieSvg(s)}<span>${diceUI.n>1?diceUI.n:''}${dieLbl(s)}</span></button>`).join('')}</div></div>
    <div class="roller-row">${c?`<label class="field inline">Rolar com<select id="dStat"><option value="">Nada</option>${STATS.map(([k,n])=>`<option value="${k}"${diceUI.stat===k?' selected':''}>${n} (${mod(c[k]??10)})</option>`).join('')}</select></label>`:''}
      <label class="field inline">Bônus<input id="dBonus" type="number" min="-99" max="99" value="${diceUI.bonus}"></label>
      <label class="field inline" title="Classe de Dificuldade do próximo teste de d20 (0 = sem CD)">CD<input id="dDC" type="number" min="0" max="40" value="${diceUI.dc||''}" placeholder="—"></label>
      <div class="seg" role="group" aria-label="Modo da próxima rolagem">${[[0,'Normal','Rolagem normal'],[1,'Vantagem','Vale para o próximo d20'],[-1,'Desvantagem','Vale para o próximo d20'],['san','Dano de sanidade',S.unlocked?'A próxima rolagem (qualquer dado) tira sanidade do personagem da ficha aberta':'A próxima rolagem (qualquer dado) tira sanidade do seu personagem']].map(([v,l,t])=>{const on=v==='san'?diceUI.san:!diceUI.san&&diceUI.adv===v;return `<button type="button" class="${on?'on':''}${v==='san'?' san':''}" data-adv="${v}" aria-pressed="${on}" title="${t}">${l}</button>`}).join('')}</div>
      ${S.unlocked?`<label class="row lbl"><input type="checkbox" id="dHidden"${diceUI.hidden?' checked':''}> Rolagem oculta (só você vê)</label>`:''}</div>
    <form class="roller-row" id="dForm"><input id="dExpr" value="${esc(diceUI.expr)}" placeholder="Fórmula livre: 2d6+1d4+3, 1d20+FOR…" maxlength="60" aria-label="Fórmula livre"><button class="btn gold">Rolar</button></form></div>`;
}
export function animateDice(root){
  paint3d(root);
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  root.querySelectorAll('.die.fresh').forEach(d=>{const s=num(d.dataset.s)||6,v=d.dataset.v,b=d.querySelector('b'),end=performance.now()+620+num(d.style.getPropertyValue('--i'))*70;
    const t=setInterval(()=>{if(!d.isConnected||performance.now()>=end){clearInterval(t);b.textContent=v;return}b.textContent=1+Math.floor(Math.random()*s)},55)});
}
function trayInView(){const t=$('diceTray');if(!t||t.hidden||!t.offsetParent)return false;const b=t.getBoundingClientRect();return b.bottom>80&&b.top<innerHeight-80}
/* a roll that lands while the table is off screen pops up in the corner */
function announce(r){
  // na tela de entrada (antes de logar ou escolher personagem) os dados rolados não aparecem
  if(obsMode||trayInView()||document.body.classList.contains('kz-on'))return;const f=$('diceFeed');if(!f)return;
  const seat=seatList().find(s=>s.id===r.charId)||{id:String(r.charId||''),name:r.who||'?'};
  const el=document.createElement('div');el.className='dice-pop';el.style.cursor='pointer';el.title='Abrir a mesa de dados';el.innerHTML=seatHTML(seat,r,false);
  el.addEventListener('click',()=>{if(!$('diceTray').offsetParent&&ui.view!=='group')setView('group');const t=$('diceTray');if(!t.hidden)t.scrollIntoView({behavior:'smooth',block:'center'})});
  f.prepend(el);while(f.children.length>3)f.lastElementChild.remove();animateDice(el);
  setTimeout(()=>{el.classList.add('out');setTimeout(()=>el.remove(),400)},5000);
}
/* the master sees the table inside the Jogadores tab (slot #mpDiceSlot); everywhere else it lives in the Grupo view */
export function placeTray(){
  const t=$('diceTray'),slot=document.getElementById('mpDiceSlot');if(!t)return;
  if(slot&&S.unlocked&&ui.view==='master'&&ui.mtab==='players'){if(t.parentElement!==slot)slot.appendChild(t)}
  else if(t.parentElement!==$('groupView'))$('groupView').insertBefore(t,$('sheetLayout'));
}
export function renderDice(){
  const tray=$('diceTray');if(!tray||obsMode)return;placeTray();
  const show=!!S.db&&!!S.me&&!document.body.classList.contains('kz-on')&&(S.unlocked||(!S.me.anon&&!!myPub()));
  tray.hidden=!show;if(!show)return;
  if(!tray.firstElementChild)tray.innerHTML='<div class="dt-head" id="dHead"></div><div class="seats" id="dSeats"></div><div id="dRoller"></div><div id="dLog"></div>';
  const set=(el,h)=>{if(el._h!==h){el._h=h;el.innerHTML=h}};
  set($('dHead'),`<h2>Mesa de dados</h2>${S.unlocked?'':'<span class="dt-live">Ao vivo</span>'}${rollsErr==='perm'?'<span class="hint warn">O banco bloqueou as rolagens: publique as regras novas do Firestore.</span>':rollsErr?'<span class="hint warn">Sem conexão com a mesa de dados.</span>':''}${S.unlocked?(diceUI.clearAsk?'<span class="row"><span class="hint">Apagar todas as rolagens?</span><button class="btn sm danger" data-dclear="yes">Apagar</button><button class="btn sm" data-dclear="no">Cancelar</button></span>':'<button class="btn sm" data-dclear="ask">Limpar mesa</button>'):''}`);
  const all=[...localRolls,...rolls].sort((a,b)=>num(b.at)-num(a.at)),mineId=S.unlocked?'master':(myPub()||{}).id,box=$('dSeats'),seats=seatList();
  const keep=new Set(seats.map(s=>s.id));[...box.children].forEach(el=>{if(!keep.has(el.dataset.seat))el.remove()});
  seats.forEach((s,i)=>{let el=[...box.children].find(x=>x.dataset.seat===s.id);if(!el){el=document.createElement('div');el.dataset.seat=s.id}
    if(box.children[i]!==el)box.insertBefore(el,box.children[i]||null);
    const h=seatHTML(s,all.find(r=>r.charId===s.id),s.id===mineId);if(el._h!==h){el._h=h;el.innerHTML=h;animateDice(el)}});
  const rl=$('dRoller'),rh=rollerHTML();if(rl._h!==rh){rl._h=rh;paint(rl,rh)}
  const last=all[0];
  set($('dLog'),all.length?`${last?`<span class="dlog-last">Última: ${esc(String(last.who||'').split(' ')[0])} · ${esc(last.label||last.expr||'')} = ${num(last.total)}</span>`:''}<details class="dlog"${diceUI.logOpen?' open':''}><summary>Histórico (${all.length})</summary><ol>${all.slice(0,40).map(r=>{const n=natOf(r);return `<li><span class="t">${fmtTime(r.at)}</span> <b>${esc(r.who)}</b> · ${r.secret?'🔒 ':''}${esc(r.label||r.expr)}: ${breakdown(r)} = <b>${num(r.total)}</b>${r.sanDmg!=null?` · −${num(r.sanDmg)} sanidade`:''}${n>0?' ✦ crítico':n<0?' ✖ falha crítica':''}</li>`}).join('')}</ol></details>`:'');
}
$('diceTray').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.die){const s=clamp(d.die,2,100);trayRoll({groups:[{n:diceUI.n,s,neg:false}],flat:0},diceUI.n+dieLbl(s));return}
  if(d.dq){diceUI.n=clamp(diceUI.n+Number(d.dq),1,20);renderDice();return}
  if(d.adv!==undefined){diceUI.san=d.adv==='san';diceUI.adv=diceUI.san?0:Number(d.adv)||0;renderDice();return}
  if(d.dclear&&S.unlocked){diceUI.clearAsk=d.dclear==='ask';if(d.dclear==='yes')clearRolls();renderDice()}
});
$('diceTray').addEventListener('change',e=>{const t=e.target;
  if(t.id==='dStat'){diceUI.stat=isStat(t.value)?t.value:'';store.set('tri-dice-stat',diceUI.stat||null)}
  else if(t.id==='dHidden'){diceUI.hidden=t.checked;store.set('tri-dice-hidden',t.checked?'1':null)}});
$('diceTray').addEventListener('input',e=>{const t=e.target;if(t.id==='dBonus')diceUI.bonus=clamp(t.value,-99,99);else if(t.id==='dDC')diceUI.dc=clamp(t.value||0,0,40);else if(t.id==='dExpr')diceUI.expr=t.value.slice(0,60)});
$('diceTray').addEventListener('submit',e=>{if(e.target.id!=='dForm')return;e.preventDefault();
  const p=parseFormula(diceUI.expr,S.unlocked?null:myChar());if(!p.groups.length){toast('Escreva uma fórmula com dados, ex.: 2d6+3.');return}
  trayRoll(p,diceUI.expr.trim().slice(0,40))});
$('diceTray').addEventListener('toggle',e=>{if(e.target.matches('details.dlog'))diceUI.logOpen=e.target.open},true);
