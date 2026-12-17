/* Teste dramático de d20 no estilo do v2: painel em arco de pergaminho numa moldura de couro, a CD no topo,
   o d20 em 3D girando até parar no resultado e o veredito ("Sucesso crítico", "Sucesso", "Falha", "Falha crítica").
   Só aparece para testes de um d20. */
import { esc } from './util.js';

const num=v=>Math.trunc(Number(v))||0;
const dropOf=g=>Number.isInteger(g.drop)?g.drop:-1;

/* o d20 que decide o teste: o único d20 positivo mantido (a vantagem descartada não conta) */
export function d20Of(r){
  const gs=(r&&r.groups)||[];
  const kept=gs.reduce((a,g)=>a+(g.r||[]).length-(dropOf(g)>=0?1:0),0);
  const g=gs.find(g=>num(g.s)===20&&!g.neg);
  if(!g||kept!==1)return 0;
  return num((g.r||[]).find((_,i)=>i!==dropOf(g)));
}

const VERDICT={crit:['Sucesso','Crítico'],ok:['Sucesso',''],fail:['Falha',''],fumble:['Falha','Crítica']};
const SPIN=2400,TELL=SPIN+300,STAY=TELL+4000;

let queue=[],busy=false,diePromise=null;
const loadDie=()=>diePromise||(diePromise=Promise.all([import('./dado3d.js'),document.fonts?document.fonts.load("40px 'IM Fell English'").catch(()=>{}):0]).then(([m])=>m));

export function showCheck(r){
  if(!r||!d20Of(r))return;
  queue.push(r);if(queue.length>3)queue.shift();
  if(!busy)next();
}
function next(){const r=queue.shift();if(!r){busy=false;return}busy=true;play(r).catch(()=>{busy=false;next()})}

/* monta o painel e devolve frame(t), que desenha o instante t (ms) da animação */
export async function buildCheck(r){
  const nat=d20Of(r),total=num(r.total),dc=num(r.dc);
  const kind=nat===20?'crit':nat===1?'fumble':dc?(total>=dc?'ok':'fail'):'';
  const mod=total-nat;
  const el=document.createElement('div');
  el.className='tcd'+(kind?' tcd-'+kind:'');
  el.setAttribute('role','dialog');el.setAttribute('aria-label','Resultado do teste');
  const [v1,v2]=kind?VERDICT[kind]:['Total',String(total)];
  el.innerHTML=`<div class="tcd-frame"><div class="tcd-panel">
    <div class="tcd-head">${dc?`<small>Classe de Dificuldade</small><b class="tcd-dc">${dc}</b>`:`<small>${esc(r.label||'Teste')}</small><b class="tcd-dc tcd-who">${esc(String(r.who||'').split(' ')[0])}</b>`}</div>
    <div class="tcd-rule"></div>
    <div class="tcd-stage"><div class="tcd-glow"></div></div>
    <div class="tcd-verdict"><span>${esc(v1)}</span>${v2?`<span>${esc(v2)}</span>`:''}</div>
    ${kind==='crit'||kind==='fumble'?`<div class="tcd-seal">${nat}</div>`:''}
    <div class="tcd-sum">${dc?`${esc(r.label||'Teste')} · `:''}${nat}${mod?` ${mod>0?'+':'−'} ${Math.abs(mod)}`:''} = <b>${total}</b></div>
  </div></div><canvas class="tcd-die"></canvas>`;
  document.body.appendChild(el);
  const m=await loadDie(),die=m.createDie(el.querySelector('.tcd-die'));
  /* o dado para no centro do palco do painel (que sobe animado: mede a posição final) */
  const st=el.querySelector('.tcd-stage'),place=()=>{const b=st.getBoundingClientRect(),f=el.querySelector('.tcd-frame'),tr=getComputedStyle(f).transform;const dy=tr&&tr!=='none'?new DOMMatrix(tr).m42:0;const pn=el.querySelector('.tcd-panel').getBoundingClientRect(),rl=el.querySelector('.tcd-rule').getBoundingClientRect();die.bounds(pn.left+10,rl.bottom-dy+4,pn.right-10,pn.bottom-dy-10);die.anchor(b.left+b.width/2,b.top+b.height/2-dy)};
  place();addEventListener('resize',place);
  die.set(nat,(num(r.at)%997)/997||Math.random());
  const frame=t=>{
    const p=Math.min(1,t/SPIN);
    el.classList.toggle('landed',t>=SPIN);el.classList.toggle('told',t>=TELL);
    const g=t<SPIN?0:Math.max(0,1-(t-SPIN)/900)*(kind==='crit'?1:kind==='ok'?.5:0);
    die.draw(p,g);
  };
  return {el,frame,die,place};
}

async function play(r){
  const {el,frame,die,place}=await buildCheck(r);
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let done=false;
  const onKey=e=>{if(e.key==='Escape')close()};
  const close=()=>{if(done)return;done=true;removeEventListener('keydown',onKey);removeEventListener('resize',place);el.classList.add('out');setTimeout(()=>{die.dispose();el.remove();next()},450)};
  el.addEventListener('click',close);addEventListener('keydown',onKey);
  if(calm){frame(TELL+1);setTimeout(close,3500);return}
  const t0=performance.now();
  const tick=now=>{if(done||!el.isConnected)return;const t=now-t0;frame(t);if(t>=STAY){close();return}if(t<TELL+1000)requestAnimationFrame(tick);else setTimeout(()=>requestAnimationFrame(tick),200)};
  requestAnimationFrame(tick);
}
