/* A cena de luz da mesa (PixiJS, carregada só na tela do jogador).
   Um canvas transparente cobre a janela, sem bloquear cliques. A cada quadro:
     1. cada fonte de luz desenha seu gradiente num mapa de luz em resolução reduzida (rtLuz);
     2. a tela recebe uma camada de escuridão, o mapa de luz "apaga" essa escuridão (blend erase)
        e soma um pouco de cor quente por cima (blend add) — por isso folhas perto da luz ficam claras
        e as distantes ficam na penumbra;
     3. por cima vêm a chama e as partículas.
   O HTML continua todo funcional por baixo: o canvas só escurece e colore o que já existe.
   Preparado para a parte 3: cada fonte terá seu próprio mapa com as sombras dos objetos recortadas. */
import { Application, Container, Graphics, RenderTexture, Sprite } from 'pixi.js';
import { AMBIENTES, QUALIDADES, qualidadeAtual, reduzMovimento } from './config.js';
import { FonteLuz } from './fonte.js';
import { Particulas } from './particulas.js';
import { texChama, texLuz, texPonto } from './texturas.js';
import { PONTO_CHAMA, criarLampiao } from './lampiao.js';

export class MesaDeLuz {
  constructor() { this.fontes = []; this.sujo = true; this.ambiente = AMBIENTES.noite; this._fumacaAte = 0; this._acumBrasa = 0; this._acumCalor = 0; }

  async iniciar() {
    const q = this.q = QUALIDADES[qualidadeAtual()] || QUALIDADES.media;
    this.parado = reduzMovimento();
    const canvas = this.canvas = document.createElement('canvas');
    canvas.className = 'mesa-luz'; canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    const app = this.app = new Application();
    await app.init({ canvas, width: innerWidth, height: innerHeight, backgroundAlpha: 0, antialias: false, resolution: q.tela, autoDensity: false,
      preference: 'webgl', powerPreference: 'low-power', autoStart: false, sharedTicker: false, premultipliedAlpha: true });
    canvas.style.width = '100%'; canvas.style.height = '100%';

    this.texLuz = texLuz(); this.texPonto = texPonto();
    this.texChamaFora = texChama('rgba(255,214,120,1)', 'rgba(255,140,40,.85)');
    this.texChamaDentro = texChama('rgba(255,255,235,1)', 'rgba(255,220,140,.9)');

    // mapa de luz (resolução reduzida) e o que é desenhado nele
    this.rtLuz = RenderTexture.create({ width: innerWidth, height: innerHeight, resolution: q.mapa });
    this.camadaLuz = new Container();
    // tela final
    this.escuro = new Graphics();
    this.apaga = new Sprite(this.rtLuz); this.apaga.blendMode = 'erase';
    this.brilho = new Sprite(this.rtLuz); this.brilho.blendMode = 'add';
    this.camadaChama = new Container();
    this.camadaParticulas = new Container();
    app.stage.addChild(this.escuro, this.apaga, this.brilho, this.camadaParticulas, this.camadaChama);
    this.particulas = new Particulas(this.camadaParticulas, this.texPonto, this.parado ? 0 : Math.max(12, q.particulas + 12));

    this._desenharEscuro();
    this._ouvir();
    app.ticker.maxFPS = q.fps;
    app.ticker.add(t => this._quadro(Math.min(0.1, t.deltaMS / 1000)));
    return this;
  }

  /* fonte presa a um elemento do HTML (acompanha rolagem e mudanças de layout) */
  adicionarFonte(fonte, ancora, ponto = { x: 0.5, y: 0.5 }) {
    const luz = new Sprite(this.texLuz); luz.anchor.set(0.5); this.camadaLuz.addChild(luz);
    const item = { fonte, ancora, ponto, luz };
    if (fonte.tipo !== 'magica') {
      item.halo = new Sprite(this.texPonto); item.halo.anchor.set(0.5); item.halo.blendMode = 'add'; item.halo.tint = fonte.cor;
      item.fora = new Sprite(this.texChamaFora); item.fora.anchor.set(0.5, 0.78); item.fora.blendMode = 'add';
      item.dentro = new Sprite(this.texChamaDentro); item.dentro.anchor.set(0.5, 0.78);
      this.camadaChama.addChild(item.halo, item.fora, item.dentro);
    }
    this.fontes.push(item); this.sujo = true; this.acordar();
    return item;
  }
  alternar(item, acesa) {
    item.fonte.alternar(acesa);
    if (!acesa && !this.parado) this._fumacaAte = performance.now() + 1600;
    this.acordar();
  }

  acordar() { if (this.app && !this.app.ticker.started) this.app.ticker.start(); }

  _ouvir() {
    const marca = () => { this.sujo = true; this.acordar(); };
    this._marca = marca;
    addEventListener('scroll', marca, { passive: true });
    addEventListener('resize', this._resize = () => { this.app.renderer.resize(innerWidth, innerHeight); this.rtLuz.resize(innerWidth, innerHeight); this._desenharEscuro(); marca(); });
    this._ro = new ResizeObserver(marca); this._ro.observe(document.body);
    this._mq = matchMedia('(prefers-reduced-motion: reduce)');
    this._mq.addEventListener('change', this._mqf = () => { this.parado = this._mq.matches; if (this.parado) this.particulas.limpar(); marca(); });
  }
  _desenharEscuro() { this.escuro.clear().rect(0, 0, innerWidth, innerHeight).fill({ color: this.ambiente.cor, alpha: this.ambiente.escuridao }); }

  /* lê a posição das âncoras no HTML só quando algo mudou (rolagem, tamanho, layout) */
  _medir() {
    for (const it of this.fontes) {
      const r = it.ancora.getBoundingClientRect();
      it.fonte.x = r.left + r.width * it.ponto.x; it.fonte.y = r.top + r.height * it.ponto.y;
      it.visivel = r.width > 0;
    }
    this.sujo = false;
  }

  _quadro(dt) {
    let mudou = this.sujo;
    if (this.sujo) this._medir();
    const agora = performance.now();
    for (const it of this.fontes) if (it.fonte.passo(dt, { semTremor: this.parado })) mudou = true;
    if (!this.parado) {
      for (const it of this.fontes) {
        const f = it.fonte; if (!it.fora || !it.visivel) continue;
        const topo = f.y - 18 * Math.max(0.2, f.nivel);
        if (f.nivel > 0.6 && this.q.particulas) {
          this._acumBrasa += dt * (this.q.particulas / 6) * f.nivel;
          while (this._acumBrasa > 1) { this._acumBrasa--; if (Math.random() < 0.55) this.particulas.emitir(f.x + f.dx, topo, 'brasa'); }
          if (this.q.calor) { this._acumCalor += dt * 3; while (this._acumCalor > 1) { this._acumCalor--; this.particulas.emitir(f.x + f.dx, topo - 6, 'calor'); } }
        }
        if (agora < this._fumacaAte && Math.random() < dt * 9) this.particulas.emitir(f.x, f.y - 6, 'fumaca');
      }
      if (this.particulas.passo(dt)) mudou = true;
    }
    if (!mudou) { this.app.ticker.stop(); return; }
    this._desenhar();
  }

  _desenhar() {
    for (const it of this.fontes) {
      const f = it.fonte, l = it.luz, x = f.x + f.dx * 0.6, y = f.y + f.dy * 0.6;
      l.visible = !!it.visivel && f.nivel > 0.001; l.position.set(x, y); l.tint = f.cor; l.alpha = Math.min(1, f.forca);
      l.scale.set((f.alcance * 2) / 256);
      if (it.fora) {
        const s = Math.pow(f.nivel, 0.7), ch = f.chama, vis = !!it.visivel && s > 0.02, rot = f.dx * 0.03;
        for (const sp of [it.halo, it.fora, it.dentro]) sp.visible = vis;
        it.fora.position.set(f.x + f.dx * 0.5, f.y + 2); it.fora.rotation = rot; it.fora.scale.set(0.24 * s, 0.27 * s * ch); it.fora.alpha = 0.95;
        it.dentro.position.set(f.x + f.dx * 0.3, f.y + 2); it.dentro.rotation = rot * 0.6; it.dentro.scale.set(0.12 * s, 0.15 * s * (0.9 + 0.1 * ch)); it.dentro.alpha = 0.9;
        it.halo.position.set(f.x, f.y - 6); it.halo.scale.set(2.3 * (0.7 + 0.3 * s) * ch); it.halo.alpha = 0.32 * s;
      }
    }
    const brilho = this.fontes.reduce((m, it) => Math.max(m, it.fonte.brilho || 0), 0);
    this.brilho.alpha = brilho;
    this.app.renderer.render({ container: this.camadaLuz, target: this.rtLuz, clear: true });
    this.app.renderer.render({ container: this.app.stage });
  }

  destruir() {
    removeEventListener('scroll', this._marca); removeEventListener('resize', this._resize);
    this._ro?.disconnect(); this._mq?.removeEventListener('change', this._mqf);
    this.app?.destroy({ removeView: true }, { children: true, texture: true, textureSource: true });
    this.canvas?.remove(); this.app = null;
  }
}

/* monta a mesa: a cena + o lampião no cabeçalho */
export async function iniciarMesa() {
  const mesa = await new MesaDeLuz().iniciar();
  const lamp = criarLampiao(a => mesa.alternar(item, a));
  (document.querySelector('header.top') || document.body).appendChild(lamp.el);
  const item = mesa.adicionarFonte(new FonteLuz('lampiao', { acesa: lamp.acesa }), lamp.el, PONTO_CHAMA);
  const destruir = mesa.destruir.bind(mesa);
  mesa.destruir = () => { lamp.el.remove(); destruir(); };
  return mesa;
}
