/* Ajuste da qualidade da luz: um botãozinho de latão ao lado do lampião abre a lista
   (Automática, Alta, Média, Baixa, Desligada). Existe mesmo com a luz desligada, para poder religar. */
import { qualidadeAuto, qualidadeEscolhida } from './config.js';
import { store } from '../util.js';

const OPCOES = [['auto', 'Automática'], ['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa'], ['desligada', 'Desligada']];
const NOME = Object.fromEntries(OPCOES);

export function criarAjustes(aoMudar) {
  const caixa = document.createElement('div'); caixa.className = 'luz-ajuste';
  caixa.innerHTML = `<button type="button" class="luz-ajuste-btn" aria-haspopup="menu" aria-expanded="false" title="Qualidade da luz">
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg>
    <span class="sr">Qualidade da luz</span></button><div class="luz-ajuste-menu" role="menu" hidden></div>`;
  const btn = caixa.firstElementChild, menu = caixa.lastElementChild;
  const desenhar = () => {
    const q = qualidadeEscolhida();
    menu.innerHTML = `<p>Luz da mesa</p>` + OPCOES.map(([k, n]) => `<button type="button" role="menuitemradio" aria-checked="${k === q}" data-q="${k}">${n}${k === 'auto' ? ` <small>(${NOME[qualidadeAuto()]})</small>` : ''}</button>`).join('')
      + `<p class="luz-ajuste-dica">Arraste as folhas pela parte vazia do papel. Duplo clique devolve ao lugar.</p>`;
  };
  const abrir = a => { menu.hidden = !a; btn.setAttribute('aria-expanded', String(a)); if (a) { desenhar(); menu.querySelector('[aria-checked="true"]')?.focus(); } };
  btn.addEventListener('click', () => abrir(menu.hidden));
  menu.addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (!b) return; store.set('tri-luz-qualidade', b.dataset.q === 'auto' ? null : b.dataset.q); abrir(false); btn.focus(); aoMudar(); });
  document.addEventListener('click', e => { if (!caixa.contains(e.target)) abrir(false); });
  caixa.addEventListener('keydown', e => {
    if (e.key === 'Escape') { abrir(false); btn.focus(); }
    if (!menu.hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); const it = [...menu.querySelectorAll('[data-q]')], i = it.indexOf(document.activeElement); it[(i + (e.key === 'ArrowDown' ? 1 : it.length - 1)) % it.length].focus(); }
  });
  return caixa;
}
