/* O lampião em si: um botão de verdade no HTML (clicável, acessível pelo teclado e leitor de tela),
   desenhado em SVG. A chama, a luz e as partículas são desenhadas pela cena (PixiJS) por cima dele. */
import { store } from '../util.js';

const SVG = `<svg viewBox="0 0 64 112" width="64" height="112" aria-hidden="true">
  <defs>
    <linearGradient id="lpLatao" x1="0" x2="1"><stop offset="0" stop-color="#5a3a17"/><stop offset=".35" stop-color="#c9a25a"/><stop offset=".55" stop-color="#e8cf8f"/><stop offset=".8" stop-color="#8a6327"/><stop offset="1" stop-color="#4a2f12"/></linearGradient>
    <linearGradient id="lpEscuro" x1="0" x2="1"><stop offset="0" stop-color="#2a1a0c"/><stop offset=".5" stop-color="#6b4a22"/><stop offset="1" stop-color="#22150a"/></linearGradient>
    <radialGradient id="lpVidro" cx=".5" cy=".62" r=".7"><stop offset="0" class="lp-vidro-c" stop-color="#ffd99a" stop-opacity=".55"/><stop offset=".6" stop-color="#c98d45" stop-opacity=".22"/><stop offset="1" stop-color="#3a2410" stop-opacity=".35"/></radialGradient>
  </defs>
  <path d="M22 13c0-8 20-8 20 0" fill="none" stroke="url(#lpLatao)" stroke-width="3" stroke-linecap="round"/>
  <rect x="29" y="12" width="6" height="7" rx="1.5" fill="url(#lpLatao)"/>
  <path d="M18 28l6-10h16l6 10z" fill="url(#lpLatao)"/>
  <rect x="15" y="27" width="34" height="5" rx="2" fill="url(#lpEscuro)"/>
  <path class="lp-vidro" d="M19 32h26l3 46H16z" fill="url(#lpVidro)" stroke="#2a1a0c" stroke-width=".8"/>
  <path d="M21 35l2 40" stroke="rgba(255,240,210,.35)" stroke-width="2" stroke-linecap="round"/>
  <g stroke="url(#lpLatao)" stroke-width="2.4"><path d="M19 32l-3 46"/><path d="M45 32l3 46"/><path d="M32 32v46" stroke-width="1.2" opacity=".55"/></g>
  <rect x="28" y="66" width="8" height="10" rx="1" fill="#3a2410"/>
  <rect x="13" y="77" width="38" height="6" rx="2" fill="url(#lpEscuro)"/>
  <path d="M15 83h34l-4 14H19z" fill="url(#lpLatao)"/>
  <rect x="11" y="96" width="42" height="7" rx="2.5" fill="url(#lpEscuro)"/>
  <ellipse cx="32" cy="106" rx="22" ry="3" fill="rgba(0,0,0,.35)"/>
</svg>`;

/* onde a chama fica, em fração do desenho (o pavio, dentro do vidro) */
export const PONTO_CHAMA = { x: 32 / 64, y: 62 / 112 };

export function criarLampiao(onAlternar) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'lampiao'; b.innerHTML = SVG;
  const acesa = store.get('tri-lampiao') !== 'apagado';
  const marcar = a => { b.classList.toggle('acesa', a); b.setAttribute('aria-pressed', String(a)); b.setAttribute('aria-label', a ? 'Apagar o lampião' : 'Acender o lampião'); b.title = a ? 'Apagar o lampião' : 'Acender o lampião'; };
  marcar(acesa);
  b.addEventListener('click', () => { const a = !b.classList.contains('acesa'); marcar(a); store.set('tri-lampiao', a ? null : 'apagado'); onAlternar(a); });
  return { el: b, acesa };
}
