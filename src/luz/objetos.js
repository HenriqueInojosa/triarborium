/* Objetos da mesa que recebem luz e projetam sombra.
   A ponte entre o HTML e a cena: aqui se diz QUAIS elementos são "coisas sobre a mesa" e a que altura
   estão; a cena só recebe retângulos (posição e tamanho na janela) quando algo muda.
   Para tornar qualquer elemento novo um objeto com sombra, basta dar a ele data-luz-altura="12"
   (altura em px sobre a mesa: papel ~4, placa ~12, tábua ~14). */

/* recorte: partes do elemento que não são o objeto (ex.: o rótulo acima da tábua de dados) */
export const OCLUSORES = [
  { sel: '[data-luz-altura]' },
  { sel: 'body.pmode .pg-seal', altura: 5 },
  { sel: 'body.pmode .views button', altura: 6 },
  { sel: 'body.pmode header.top .chat-fab', altura: 6 },
  { sel: 'body.pmode .pp-card', altura: 9 },
  { sel: 'body.pmode .pp-plate', altura: 12 },
  { sel: 'body.pmode .pp-emb', altura: 12 },
  { sel: 'body.pmode .pp-ca', altura: 10 },
  { sel: 'body.pmode .pp-strip', altura: 7 },
  { sel: 'body.pmode #sheet .pbody', altura: 8 },
  { sel: 'body.pmode #sheet > .tabs button', altura: 5 },
  { sel: 'body.pmode #diceTray', altura: 14, recorte: { top: 56 } },
  { sel: 'body.pmode #diceTray .seat', altura: 19 },   // bilhete (5) sobre a tábua (14)
  { sel: 'body.pmode #dRoller .roller', altura: 23 },  // folha do rolador (9) sobre a tábua
  { sel: 'body.pmode .dt-live', altura: 6 },
];

export class Objetos {
  constructor(raiz = document.body) { this.raiz = raiz; this.itens = []; this.rects = []; this.listaSuja = true; }
  /* refaz a lista de elementos (o HTML da ficha e da mesa é redesenhado com frequência) */
  _listar() {
    const vistos = new Set(); this.itens = [];
    for (const o of OCLUSORES) for (const el of this.raiz.querySelectorAll(o.sel)) {
      if (vistos.has(el)) continue; vistos.add(el);
      this.itens.push({ el, altura: o.altura ?? (Number(el.dataset.luzAltura) || 8), recorte: o.recorte });
    }
    this.listaSuja = false;
  }
  /* retângulos em px da janela; ignora o que está escondido ou bem fora da tela */
  medir() {
    if (this.listaSuja) this._listar();
    const W = innerWidth, H = innerHeight, m = 400, out = [];
    for (const it of this.itens) {
      if (!it.el.isConnected) { this.listaSuja = true; continue; }
      const r = it.el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
      let x = r.left, y = r.top, w = r.width, h = r.height;
      if (it.recorte) { const c = it.recorte; x += c.left || 0; y += c.top || 0; w -= (c.left || 0) + (c.right || 0); h -= (c.top || 0) + (c.bottom || 0); }
      if (x > W + m || y > H + m || x + w < -m || y + h < -m || w <= 0 || h <= 0) continue;
      // folha levantada (sendo arrastada): sobe junto com o que está em cima dela
      const ergue = it.el.closest('[data-luz-ergue]'), extra = ergue ? Number(ergue.dataset.luzErgue) || 0 : 0;
      out.push({ x, y, w, h, altura: it.altura + extra });
    }
    this.rects = out; return out;
  }
}

/* sombra de um retângulo de altura h iluminado por uma luz pontual em (lx,ly) a altura H:
   cada canto é projetado na mesa para longe da luz; a sombra é o contorno (casco convexo)
   do retângulo + cantos projetados. O próprio retângulo é recortado depois (ele está por cima da sombra). */
export function sombraDe(r, lx, ly, H, h) {
  if (h >= H - 1) h = H - 1;
  const k = H / (H - h), c = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
  const pts = c.concat(c.map(([x, y]) => [lx + (x - lx) * k, ly + (y - ly) * k]));
  return casco(pts);
}
/* casco convexo (monotone chain) */
function casco(p) {
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  hi.pop(); lo.pop(); return lo.concat(hi).flat();
}
