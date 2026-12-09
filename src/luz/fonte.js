/* Uma fonte de luz: posição, cor, alcance e intensidade, com tremor natural de chama e
   transição suave entre acesa e apagada. Não sabe nada de PixiJS: a cena lê os valores a cada quadro. */
import { TIPOS_LUZ } from './config.js';

/* ruído suave 1D (valores aleatórios interpolados), para a chama não parecer um seno */
function ruido(seed = Math.random() * 1000) {
  const v = Array.from({ length: 64 }, () => Math.random() * 2 - 1);
  return t => { t += seed; const i = Math.floor(t), f = t - i, a = v[i & 63], b = v[(i + 1) & 63]; const s = f * f * (3 - 2 * f); return a + (b - a) * s; };
}

export class FonteLuz {
  constructor(tipo = 'lampiao', extra = {}) {
    Object.assign(this, TIPOS_LUZ[tipo] || TIPOS_LUZ.lampiao, extra);
    this.tipo = tipo;
    this.x = 0; this.y = 0;            // centro da chama, em px da janela
    this.acesa = extra.acesa ?? true;
    this.nivel = this.acesa ? 1 : 0;   // 0 apagada … 1 acesa (anima até o alvo)
    this.chama = 1;                    // tremor atual (multiplica intensidade e tamanho da chama)
    this.dx = 0; this.dy = 0;          // pequeno balanço da chama
    this._n1 = ruido(); this._n2 = ruido(); this._rajada = 0; this._t = Math.random() * 100;
  }
  alternar(acesa = !this.acesa) { this.acesa = acesa; this._rajada = acesa ? 0.35 : 0; }
  /* avança dt segundos; devolve true enquanto algo muda (a cena pode parar de desenhar quando tudo para) */
  passo(dt, { semTremor = false } = {}) {
    // apagada e já escura: nada muda, a cena pode parar de desenhar
    if (!this.acesa && this.nivel === 0) return false;
    const alvo = this.acesa ? 1 : 0, antes = this.nivel;
    // acender é mais rápido que apagar; apagar some aos poucos, como chama ficando sem ar
    const vel = this.acesa ? 1.5 : 0.75;
    this.nivel += (alvo - this.nivel) * Math.min(1, dt * vel * 3);
    if (Math.abs(alvo - this.nivel) < 0.002) this.nivel = alvo;
    if (semTremor || !this.tremor) { this.chama = 1; this.dx = this.dy = 0; return this.nivel !== antes; }
    this._t += dt;
    const t = this._t, k = this.tremor;
    // rajadas de ar de vez em quando: a chama abaixa e volta
    if (this.acesa && Math.random() < dt * 0.25) this._rajada = Math.max(this._rajada, 0.08 + Math.random() * 0.12);
    this._rajada *= Math.exp(-dt * 3.5);
    this.chama = 1 + k * (0.045 * this._n1(t * 2.1) + 0.03 * this._n2(t * 7.3) + 0.015 * Math.sin(t * 13.7)) - this._rajada * 0.6;
    this.dx = k * 1.2 * this._n2(t * 1.3); this.dy = k * 0.6 * this._n1(t * 2.7);
    return true;
  }
  /* valores efetivos deste quadro */
  get forca() { return this.intensidade * this.nivel * this.chama; }
  get alcance() { return this.raio * (0.55 + 0.45 * this.nivel) * (0.985 + 0.015 * this.chama); }
}
