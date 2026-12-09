/* Folhas que se movem sobre a mesa: o retrato, a ficha e a mesa de dados podem ser arrastados
   com o mouse pela parte vazia do papel. Enquanto é levantada, a folha sobe (data-luz-ergue),
   e a sombra calculada cresce e acompanha o movimento; ao soltar, ela desce de novo.
   Duplo clique numa parte vazia devolve a folha ao lugar; o botão "Arrumar a mesa" no cabeçalho devolve todas.
   As posições ficam guardadas neste aparelho.
   Botões, campos, abas e links continuam funcionando normalmente (não iniciam arraste). */
import { store } from '../util.js';

const CHAVE = 'tri-mesa-pos', ERGUE = 36, LIMITE = 4;
const INTERATIVO = 'button,a,input,select,textarea,label,summary,details,[contenteditable],.tabs,.lampiao,.stat-roll';

/* o que pode ser arrastado; "onde" é o elemento que guarda a posição (persiste entre redesenhos) */
const ALVOS = [
  { sel: 'body.pmode .pp-card', chave: () => 'retrato', onde: el => el.closest('#myHud'), aplicar: (o, x, y) => o.style.setProperty('--mv-retrato', `${x}px ${y}px`) },
  /* placas do herói (nome/sanidade, emblema, CA e faixa de inspiração) se movem juntas, como uma peça só */
  { sel: 'body.pmode .pp-main', chave: () => 'placas', onde: el => el.closest('#myHud'), aplicar: (o, x, y) => o.style.setProperty('--mv-placas', `${x}px ${y}px`) },
  /* painel da live (só existe quando o mestre liga a transmissão; o HTML interno é recriado, a posição fica no #liveStream) */
  { sel: 'body.pmode #liveStream .stream', chave: () => 'live', fixo: '#liveStream', onde: el => el.closest('#liveStream'), aplicar: (o, x, y) => o.style.setProperty('--mv-live', `${x}px ${y}px`) },
  { sel: 'body.pmode #sheetLayout', chave: () => 'ficha' },
  { sel: 'body.pmode #diceTray', chave: () => 'dados' },
];
const padrao = (o, x, y) => { o.style.translate = x || y ? `${x}px ${y}px` : ''; };

let pos = {};
try { pos = JSON.parse(store.get(CHAVE) || '{}') || {}; } catch (e) { pos = {}; }
/* a mesa de dados se move inteira: descarta posições antigas de bilhetes soltos */
for (const k of Object.keys(pos)) if (!ALVOS.some(a => k === a.chave())) delete pos[k];
store.set(CHAVE, Object.keys(pos).length ? JSON.stringify(pos) : null);
const salvar = () => { store.set(CHAVE, Object.keys(pos).length ? JSON.stringify(pos) : null); atualizarBotao(); };

function alvoDe(t) {
  if (t.closest(INTERATIVO)) return null;
  for (const a of ALVOS) { const el = t.closest(a.sel); if (el) { const onde = a.onde ? a.onde(el) : el; if (onde) return { a, el, onde, k: a.chave(el) }; } }
  return null;
}
function por(alvo, x, y) { (alvo.a.aplicar || padrao)(alvo.onde, x, y); }
/* reaplica posições guardadas (partes da página são recriadas a cada redesenho) */
export function aplicarPosicoes() {
  /* contêineres fixos recebem a posição mesmo antes do conteúdo existir (ex.: a live ligada depois) */
  for (const a of ALVOS) if (a.fixo) { const o = document.querySelector(a.fixo); if (o) { const p = pos[a.chave()] || [0, 0]; a.aplicar(o, p[0], p[1]); } }
  for (const a of ALVOS) for (const el of document.querySelectorAll(a.sel)) {
    const onde = a.onde ? a.onde(el) : el; if (!onde) continue;
    const p = pos[a.chave(el)] || [0, 0]; (a.aplicar || padrao)(onde, p[0], p[1]);
  }
}

function erguer(el, ate) {   // anima a altura extra (a sombra cresce/encolhe junto)
  cancelAnimationFrame(el._ergueRaf);
  const de = Number(el.dataset.luzErgue) || 0, t0 = performance.now(), dur = ate ? 140 : 220;
  const passo = t => { const k = Math.min(1, (t - t0) / dur), v = de + (ate - de) * (1 - Math.pow(1 - k, 3));
    if (v > 0.5) el.dataset.luzErgue = v.toFixed(1); else delete el.dataset.luzErgue;
    if (k < 1) el._ergueRaf = requestAnimationFrame(passo); else if (!ate) el.classList.remove('erguida'); };
  if (ate) el.classList.add('erguida');
  el._ergueRaf = requestAnimationFrame(passo);
}

/* devolve a folha ao lugar padrão deslizando (a classe .voltando liga a transição) */
function voltar(onde, aplicar) {
  clearTimeout(onde._voltaT); onde.classList.add('voltando'); aplicar(onde, 0, 0);
  onde._voltaT = setTimeout(() => onde.classList.remove('voltando'), 450);
}
export function arrumarMesa() {
  if (arr) return;
  for (const a of ALVOS) for (const el of document.querySelectorAll(a.sel)) {
    const onde = a.onde ? a.onde(el) : el; if (onde && pos[a.chave(el)]) voltar(onde, a.aplicar || padrao);
  }
  pos = {}; salvar();
}

/* botão "Arrumar a mesa" no cabeçalho: só existe na mesa e fica apagado quando nada saiu do lugar */
let botao = null;
function atualizarBotao() { if (botao) botao.disabled = !Object.keys(pos).length; }
function porBotao() {
  const hd = document.querySelector('header.top .top-right'); if (!hd) return;
  if (!botao) {
    botao = document.createElement('button'); botao.type = 'button'; botao.className = 'mesa-arrumar';
    botao.title = 'Devolve o retrato, as placas do herói, a live, a ficha e a mesa de dados ao lugar padrão';
    botao.innerHTML = '<span aria-hidden="true"></span>Arrumar a mesa';
    botao.addEventListener('click', arrumarMesa);
  }
  if (botao.parentElement !== hd) hd.insertBefore(botao, hd.querySelector('#acct'));
  atualizarBotao();
}

let ligado = false, arr = null;
export function ligarArrastar() {
  porBotao();
  if (ligado) return; ligado = true;
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('dblclick', onDbl, true);
  document.addEventListener('dragstart', onDrag, true);
  aplicarPosicoes();
}
function onDrag(e) { if (document.body.classList.contains('pmode') && e.target.closest?.(ALVOS.map(a => a.sel).join(','))) e.preventDefault(); }
export function desligarArrastar() {
  botao?.remove();
  if (!ligado) return; ligado = false;
  document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('dblclick', onDbl, true); document.removeEventListener('dragstart', onDrag, true);
}
function onDown(e) {
  if (e.button !== 0 || e.pointerType === 'touch' || !document.body.classList.contains('pmode')) return;
  const alvo = alvoDe(e.target); if (!alvo) return;
  const p = pos[alvo.k] || [0, 0];
  arr = { alvo, x0: e.clientX, y0: e.clientY, px: p[0], py: p[1], ativo: false, id: e.pointerId };
  addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
}
function onMove(e) {
  if (!arr || e.pointerId !== arr.id) return;
  const dx = e.clientX - arr.x0, dy = e.clientY - arr.y0;
  if (!arr.ativo) {
    if (Math.hypot(dx, dy) < LIMITE) return;
    arr.ativo = true; document.body.classList.add('arrastando');
    getSelection()?.removeAllRanges();
    erguer(arr.alvo.el, ERGUE);
  }
  e.preventDefault();
  arr.x = Math.max(-2000, Math.min(2000, arr.px + dx)); arr.y = Math.max(-2000, Math.min(2000, arr.py + dy));
  por(arr.alvo, arr.x, arr.y);
}
function onUp(e) {
  if (!arr || e.pointerId !== arr.id) return;
  removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp);
  if (arr.ativo) {
    pos[arr.alvo.k] = [Math.round(arr.x), Math.round(arr.y)]; salvar();
    erguer(arr.alvo.el, 0);
    document.body.classList.remove('arrastando');
    // o clique que termina um arraste não deve acionar nada (e só ele: o bloqueio sai no próximo ciclo)
    const engole = ev => { ev.stopPropagation(); ev.preventDefault(); };
    addEventListener('click', engole, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', engole, true), 0);
  }
  arr = null;
}
function onDbl(e) {
  if (!document.body.classList.contains('pmode')) return;
  const alvo = alvoDe(e.target); if (!alvo || !pos[alvo.k]) return;
  delete pos[alvo.k]; salvar();
  voltar(alvo.onde, alvo.a.aplicar || padrao);
  getSelection()?.removeAllRanges();
}
