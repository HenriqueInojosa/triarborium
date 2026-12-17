/* Teste dramático de d20: painel em arco com a Classe de Dificuldade, o d20 girando e o veredito
   ("Sucesso crítico", "Sucesso", "Falha", "Falha crítica"). Só aparece para testes de um d20. */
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

/* face de frente de um icosaedro: hexágono, triângulo central e as facetas em volta */
const HEX=[[50,3],[93,27],[93,73],[50,97],[7,73],[7,27]];
const TRI=[[50,25],[75,67],[25,67]];
const EDGES=[[0,0],[0,5],[0,1],[1,1],[1,2],[1,3],[2,3],[2,4],[2,5]];
const FACES=[[50,16,'18',-28],[28,36,'2',-62],[72,36,'4',62],[17,56,'12',-90],[83,56,'14',90],[50,82,'8',0]];
const dieSVG=()=>`<svg viewBox="0 0 100 100" class="tcd-svg" aria-hidden="true">
  <defs>
    <linearGradient id="tcdGlass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c9c6d6" stop-opacity=".55"/><stop offset=".5" stop-color="#6c6680" stop-opacity=".55"/><stop offset="1" stop-color="#2a2636" stop-opacity=".75"/></linearGradient>
    <linearGradient id="tcdFace" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e4e1ee" stop-opacity=".5"/><stop offset="1" stop-color="#8a8499" stop-opacity=".35"/></linearGradient>
  </defs>
  <polygon points="${HEX.map(p=>p.join(',')).join(' ')}" fill="url(#tcdGlass)" stroke="#e9e4f5" stroke-opacity=".75" stroke-width="1.4" stroke-linejoin="round"/>
  <polygon points="${TRI.map(p=>p.join(',')).join(' ')}" fill="url(#tcdFace)" stroke="#f3efff" stroke-opacity=".9" stroke-width="1.2" stroke-linejoin="round"/>
  ${EDGES.map(([t,h])=>`<line x1="${TRI[t][0]}" y1="${TRI[t][1]}" x2="${HEX[h][0]}" y2="${HEX[h][1]}" stroke="#e9e4f5" stroke-opacity=".55" stroke-width="1"/>`).join('')}
  ${FACES.map(([x,y,n,a])=>`<text x="${x}" y="${y}" transform="rotate(${a} ${x} ${y})" class="tcd-face">${n}</text>`).join('')}
</svg>`;

/* arabescos de cobre nos cantos de cima da moldura e as volutas escuras atrás do dado */
const CURL='M4 60 C4 28 20 8 52 6 M10 60 C12 34 26 16 52 14 M52 6 l8 -4 M30 12 c-6 6 -4 16 4 16 c6 0 6 -8 0 -8';
const FRAME=`<svg class="tcd-curl l" viewBox="0 0 64 64" aria-hidden="true"><path d="${CURL}"/></svg>
  <svg class="tcd-curl r" viewBox="0 0 64 64" aria-hidden="true"><path d="${CURL}"/></svg>
  <svg class="tcd-curl bl" viewBox="0 0 64 64" aria-hidden="true"><path d="${CURL}"/></svg>
  <svg class="tcd-curl br" viewBox="0 0 64 64" aria-hidden="true"><path d="${CURL}"/></svg>`;
const WING='M100 60 C80 40 56 40 40 52 C52 50 62 52 70 58 C54 54 40 58 30 68 C46 62 60 64 72 70 C60 70 50 76 44 84 C60 74 80 72 100 76';
const WINGS=`<svg class="tcd-wings" viewBox="0 0 200 120" aria-hidden="true"><path d="${WING}"/><path d="${WING}" transform="translate(200 0) scale(-1 1)"/></svg>`;

const VERDICT={
  crit:['Sucesso','crítico'],
  ok:['Sucesso',''],
  fail:['Falha',''],
  fumble:['Falha','crítica'],
};

let queue=[],busy=false;
export function showCheck(r){
  if(!r||!d20Of(r))return;
  queue.push(r);if(queue.length>3)queue.shift();
  if(!busy)next();
}
function next(){const r=queue.shift();if(!r){busy=false;return}busy=true;play(r)}

function play(r){
  const nat=d20Of(r),total=num(r.total),dc=num(r.dc);
  const kind=nat===20?'crit':nat===1?'fumble':dc?(total>=dc?'ok':'fail'):'';
  const mod=total-nat;
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el=document.createElement('div');
  el.className='tcd'+(kind?' tcd-'+kind:'')+(calm?' tcd-calm':'');
  el.setAttribute('role','dialog');el.setAttribute('aria-label','Resultado do teste');
  const [v1,v2]=kind?VERDICT[kind]:['Total',String(total)];
  el.innerHTML=`<div class="tcd-frame">${FRAME}<div class="tcd-panel">
    <div class="tcd-head">${dc?`<small>Classe de<br>Dificuldade</small><b class="tcd-dc">${dc}</b>`:`<small>${esc(r.label||'Teste')}</small><b class="tcd-dc tcd-who">${esc(String(r.who||'').split(' ')[0])}</b>`}</div>
    <div class="tcd-knot"></div>
    <div class="tcd-stage">
      <div class="tcd-glow"></div>${WINGS}<div class="tcd-burst">${Array.from({length:14},(_,i)=>`<i style="--a:${i*360/14}deg;--d:${(i%3)*40}ms"></i>`).join('')}</div>
      <div class="tcd-die">${dieSVG()}<b class="tcd-n">${calm?nat:1+Math.floor(Math.random()*20)}</b></div>
    </div>
    <div class="tcd-verdict"><span>${esc(v1)}</span>${v2?`<span>${esc(v2)}</span>`:''}</div>
    <div class="tcd-sum">${dc?`${esc(r.label||'Teste')} · `:''}${nat}${mod?` ${mod>0?'+':'−'} ${Math.abs(mod)}`:''} = <b>${total}</b></div>
  </div></div>`;
  document.body.appendChild(el);
  const n=el.querySelector('.tcd-n');
  let done=false;
  const close=()=>{if(done)return;done=true;el.classList.add('out');setTimeout(()=>{el.remove();next()},450)};
  el.addEventListener('click',close);
  addEventListener('keydown',function k(e){if(e.key==='Escape'){removeEventListener('keydown',k);close()}});
  if(calm){el.classList.add('landed','told');setTimeout(close,3500);return}
  /* o número troca enquanto o dado gira e desacelera até parar no resultado */
  const t0=performance.now(),spin=1500;let last=0;
  const tick=now=>{
    if(!el.isConnected)return;
    const p=(now-t0)/spin;
    if(p>=1){n.textContent=nat;el.classList.add('landed');setTimeout(()=>el.classList.add('told'),420);setTimeout(close,4200);return}
    const gap=50+p*p*220;
    if(now-last>gap){last=now;let v;do v=1+Math.floor(Math.random()*20);while(v===num(n.textContent));n.textContent=v}
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
