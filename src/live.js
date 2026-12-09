/* Live do VDO.Ninja: o mestre cola o link na aba "Live" da Área do Mestre e os jogadores assistem no topo da aba Grupo.
   Fica em session/live.stream = {url, on}. Só links de VISUALIZAÇÃO são aceitos: um link de envio (push) vira link de
   visualização, e links de diretor ou de sala sem "view"/"scene" são recusados, para nenhum jogador abrir a câmera sem querer. */
import { $, clamp, esc, store, toast } from './util.js';
import { S, ui } from './estado.js';
import { write } from './banco.js';

const HOSTS=/(^|\.)(vdo\.ninja|obs\.ninja)$/i;
const first=(p,keys)=>{for(const k of keys)if(p.has(k))return p.get(k)||'';return null};

/* recebe o que o mestre colou e devolve {url} pronto para o iframe dos jogadores, ou {err} explicando o problema */
export function viewerUrl(input){
  let s=String(input||'').trim();
  if(!s)return {err:'Cole o link do VDO.Ninja.'};
  /* só o ID da transmissão (ex.: abc123): monta o link de visualização */
  if(/^[\w-]{1,80}$/.test(s))return {url:'https://vdo.ninja/?view='+encodeURIComponent(s)};
  if(!/^https?:\/\//i.test(s))s='https://'+s;
  let u;try{u=new URL(s)}catch(e){return {err:'Esse link não parece válido.'}}
  if(!HOSTS.test(u.hostname))return {err:'O link precisa ser do VDO.Ninja (vdo.ninja).'};
  u.protocol='https:';
  const p=u.searchParams;
  if(first(p,['director','dir'])!==null)return {err:'Esse é o link do diretor. Use o link de visualização (o que tem "view=" ou "scene=").'};
  const view=first(p,['view','v','pull']),scene=first(p,['scene','scn']),room=first(p,['room','r','roomid']),push=first(p,['push','id','permaid']);
  if(view===null&&scene===null){
    if(push){/* link de quem transmite: troca pelo link de quem assiste, mantendo a senha se houver */
      const out=new URL('https://'+u.hostname+u.pathname);out.searchParams.set('view',push);
      for(const k of ['password','pw','audience','room','r'])if(p.has(k))out.searchParams.set(k,p.get(k));
      return {url:out.toString(),converted:true};
    }
    if(room!==null)return {err:'Esse é o link para entrar na sala (ele abre a câmera de quem clicar). Use o link de visualização ("view=" ou "scene=").'};
    return {err:'Não achei o ID da transmissão no link. Use o link que tem "view=".'};
  }
  /* link de visualização: tira qualquer parâmetro de envio por segurança */
  for(const k of ['push','id','permaid','webcam','screenshare','director','dir'])p.delete(k);
  return {url:u.toString()};
}

const stream=()=>S.live.stream||{};
const hiddenKey='tri-live-oculta';

/* ---------- jogadores: painel no topo da aba Grupo ---------- */
export function renderStream(){
  const box=$('liveStream');if(!box)return;
  const st=stream(),v=st.on&&st.url?viewerUrl(st.url):{},url=v.url||'',hide=store.get(hiddenKey)===url&&!!url;
  const key=url+'|'+hide;if(box._k===key)return;box._k=key;
  box.hidden=!url;
  document.body.classList.toggle('live-on',!!url&&!hide);
  if(!url){box.innerHTML='';return}
  box.classList.toggle('mini',hide);
  /* oculta: vira só um botão flutuante, sem ocupar lugar na tela (os quadros voltam ao layout padrão) */
  if(hide){box.innerHTML=`<button class="stream-pill" data-stream-toggle title="Mostrar a live"><span class="rec" aria-hidden="true"></span>Ao vivo · Mostrar</button>`;return}
  box.innerHTML=`<div class="panel stream">
    <div class="stream-head"><h2><span class="rec" aria-hidden="true"></span>Ao vivo</h2>
      <div class="row"><a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener" title="Se o vídeo ficar parado ou sem som, clique nele uma vez.">Abrir em outra aba</a><button class="btn sm" data-stream-toggle>Ocultar</button></div></div>
    <div class="stream-frame"><iframe src="${esc(url)}" title="Transmissão ao vivo" allow="autoplay; fullscreen; picture-in-picture" referrerpolicy="no-referrer"></iframe></div>
    <span class="stream-resize" title="Arraste para mudar o tamanho da live (duplo clique volta ao normal)" aria-hidden="true"></span>
  </div>`;
  liveSize();
}
/* tamanho da live (tema Pergaminho): a alça no canto de baixo à esquerda muda a largura do painel e o vídeo acompanha em 16:9;
   a borda direita fica parada e o painel cresce para a esquerda, por cima da ficha (a live fica na coluna da direita).
   Fica guardado neste aparelho, no #liveStream (que não é recriado), em --live-w; duplo clique na alça volta ao padrão.
   O lugar da live na coluna mantém a altura padrão (--live-h0): o painel redimensionado flutua por cima e não empurra a mesa de dados. */
const SIZE_KEY='tri-live-w',H0_KEY='tri-live-h0';
function liveSize(w=Number(store.get(SIZE_KEY))||0){const b=$('liveStream');if(!b)return;const h0=Number(store.get(H0_KEY))||0;
  if(w)b.style.setProperty('--live-w',w+'px');else b.style.removeProperty('--live-w');
  if(w&&h0)b.style.setProperty('--live-h0',h0+'px');else b.style.removeProperty('--live-h0');
  b.classList.toggle('sized',!!w&&!!h0)}
document.addEventListener('pointerdown',e=>{
  const h=e.target.closest&&e.target.closest('#liveStream .stream-resize');if(!h||e.button!==0)return;e.preventDefault();
  const box=$('liveStream'),r=h.closest('.stream').getBoundingClientRect(),w0=r.width,x0=e.clientX,max=Math.max(280,r.right-12);let w=w0;
  /* primeira vez: guarda a altura do lugar padrão da live, que fica reservado na coluna */
  if(!box.classList.contains('sized'))store.set(H0_KEY,String(Math.round(box.getBoundingClientRect().height)));
  try{h.setPointerCapture(e.pointerId)}catch(err){}
  document.body.classList.add('redimensionando');
  const mv=ev=>{w=Math.round(clamp(w0-(ev.clientX-x0),280,max));liveSize(w)};
  const up=()=>{h.removeEventListener('pointermove',mv);h.removeEventListener('pointerup',up);h.removeEventListener('pointercancel',up);
    document.body.classList.remove('redimensionando');if(w!==w0)store.set(SIZE_KEY,String(w))};
  h.addEventListener('pointermove',mv);h.addEventListener('pointerup',up);h.addEventListener('pointercancel',up);
});
document.addEventListener('dblclick',e=>{if(!e.target.closest||!e.target.closest('#liveStream .stream-resize'))return;store.set(SIZE_KEY,null);store.set(H0_KEY,null);liveSize(0)});
document.addEventListener('click',e=>{
  if(!e.target.closest('#liveStream [data-stream-toggle]'))return;
  const st=stream(),url=(viewerUrl(st.url).url)||'';
  store.set(hiddenKey,store.get(hiddenKey)===url?null:url);renderStream();
});

/* ---------- mestre: aba "Live" ---------- */
let testing=false;
export function liveTabHTML(){
  const st=stream(),v=st.url?viewerUrl(st.url):{};
  const status=!st.url?'Nenhum link configurado.':v.err?'O link salvo tem um problema: '+v.err:st.on?'Os jogadores estão vendo a live no topo da aba Grupo.':'A live está desligada para os jogadores.';
  return `<div class="panel sheet live-desk"><h2>Live (VDO.Ninja)</h2>
    ${S.canWrite?'':'<div class="notice">Você está só como Visualizador: dá para ver, mas as mudanças não salvam.</div>'}
    <p class="hint">No VDO.Ninja, comece a transmitir e copie o link de <b>visualização</b> (o que tem <code>?view=</code>). Pode colar também o seu link de envio (<code>?push=</code>): o site troca para o de visualização. Nunca use o link de diretor.</p>
    <form class="live-form" data-liveform><label class="field">Link do VDO.Ninja<input id="liveUrl" type="text" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://vdo.ninja/?view=…" value="${esc(st.url||'')}"></label>
      <button class="btn gold" type="submit">Salvar link</button></form>
    ${v.url&&v.url!==st.url?`<div class="field"><b style="color:var(--ink)">Link que os jogadores vão abrir</b><div class="linkrow"><code>${esc(v.url)}</code></div></div>`:''}
    <label class="row lbl"><input type="checkbox" id="liveOn" ${st.on?'checked':''} ${v.url?'':'disabled'}> Mostrar a live para os jogadores</label>
    <p class="hint live-status${st.on&&v.url?' on':''}">${esc(status)}</p>
    ${v.url?`<div class="row"><button class="btn" data-live-test>${testing?'Fechar teste':'Testar aqui'}</button><span class="hint">O teste toca o áudio da live: se for você transmitindo, abaixe o volume para não dar eco.</span></div>`:''}
    ${v.url&&testing?`<div class="stream-frame"><iframe src="${esc(v.url)}" title="Teste da live" allow="autoplay; fullscreen; picture-in-picture" referrerpolicy="no-referrer"></iframe></div>`:''}
  </div>`;
}
function saveUrl(rerender){
  const inp=$('liveUrl');if(!inp)return;const val=inp.value.trim().slice(0,1000);
  if(!val){write('session','live',{stream:{url:'',on:false}});testing=false;toast('Link removido. A live saiu da tela dos jogadores.');rerender();renderStream();return}
  const v=viewerUrl(val);if(v.err){toast(v.err);return}
  write('session','live',{stream:{...stream(),url:val}});
  toast(v.converted?'Link salvo. Troquei o link de envio pelo de visualização.':'Link salvo.');rerender();renderStream();
}
export function wireLiveTab(mb,rerender){
  mb.addEventListener('submit',e=>{if(!S.unlocked||ui.mtab!=='live'||!e.target.matches('[data-liveform]'))return;e.preventDefault();saveUrl(rerender)});
  mb.addEventListener('change',e=>{if(!S.unlocked||ui.mtab!=='live'||e.target.id!=='liveOn')return;
    const on=e.target.checked;write('session','live',{stream:{...stream(),on}});toast(on?'Live ligada para os jogadores.':'Live desligada para os jogadores.');rerender();renderStream()});
  mb.addEventListener('click',e=>{if(!S.unlocked||ui.mtab!=='live')return;if(e.target.closest('[data-live-test]')){testing=!testing;rerender()}});
}
export const leaveLiveTab=()=>{testing=false};
