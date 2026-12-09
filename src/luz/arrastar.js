/* Folhas que se movem sobre a mesa: o retrato, a ficha, a tábua de dados e cada bilhete dela podem ser
   arrastados com o mouse pela parte vazia do papel. Enquanto é levantada, a folha sobe (data-luz-ergue),
   e a sombra calculada cresce e acompanha o movimento; ao soltar, ela desce de novo.
   Duplo clique numa parte vazia devolve a folha ao lugar. As posições ficam guardadas neste aparelho.
   Botões, campos, abas e links continuam funcionando normalmente (não iniciam arraste). */
import { store } from '../util.js';

const CHAVE = 'tri-mesa-pos', ERGUE = 36, LIMITE = 4;
const INTERATIVO = 'button,a,input,select,textarea,label,summary,details,[contenteditable],.tabs,.lampiao,.stat-roll';

/* o que pode ser arrastado; "onde" é o elemento que guarda a posição (persiste entre redesenhos) */
const ALVOS = [
  { sel: 'body.pmode .pp-card', chave: () => 'retrato', onde: el => el.closest('#myHud'), aplicar: (o, x, y) => o.style.setProperty('--mv-retrato', `${x}px ${y}px`) },
  { sel: 'body.pmode #sheetLayout', chave: () => 'ficha' },
  { sel: 'body.pmode #diceTray .seat', chave: el => 'bilhete:' + (el.parentElement?.dataset.seat || ''), onde: el => el.parentElement },
  { sel: 'body.pmode #diceTray', chave: () => 'dados' },
];
const padrao = (o, x, y) => { o.style.translate = x || y ? `${x}px ${y}px` : ''; };

let pos = {};
try { pos = JSON.parse(store.get(CHAVE) || '{}') || {}; } catch (e) { pos = {}; }
const salvar = () => store.set(CHAVE, Object.keys(pos).length ? JSON.stringify(pos) : null);

function alvoDe(t) {
  if (t.closest(INTERATIVO)) return null;
  for (const a of ALVOS) { const el = t.closest(a.sel); if (el) { const onde = a.onde ? a.onde(el) : el; if (onde) return { a, el, onde, k: a.chave(el) }; } }
  return null;
}
function por(alvo, x, y) { (alvo.a.aplicar || padrao)(alvo.onde, x, y); }
/* reaplica posições guardadas (o HTML dos bilhetes é recriado quando entram jogadores novos) */
export function aplicarPosicoes() {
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

let ligado = false, arr = null;
export function ligarArrastar() {
  if (ligado) return; ligado = true;
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('dblclick', onDbl, true);
  document.addEventListener('dragstart', onDrag, true);
  aplicarPosicoes();
}
function onDrag(e) { if (document.body.classList.contains('pmode') && e.target.closest?.(ALVOS.map(a => a.sel).join(','))) e.preventDefault(); }
export function desligarArrastar() {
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
  alvo.onde.classList.add('voltando'); por(alvo, 0, 0); setTimeout(() => alvo.onde.classList.remove('voltando'), 450);
  getSelection()?.removeAllRanges();
}
