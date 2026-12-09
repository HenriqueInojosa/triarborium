/* A cena de luz da mesa (PixiJS, carregada só na tela do jogador).
   Um canvas transparente cobre a janela, sem bloquear cliques. A cada quadro:
     1. cada fonte de luz desenha seu gradiente num mapa de luz em resolução reduzida (rtLuz);
     2. a tela recebe uma camada de escuridão, o mapa de luz "apaga" essa escuridão (blend erase)
        e soma um pouco de cor quente por cima (blend add) — por isso folhas perto da luz ficam claras
        e as distantes ficam na penumbra;
     3. por cima vêm a chama e as partículas.
   O HTML continua todo funcional por baixo: o canvas só escurece e colore o que já existe.
   Sombras: cada fonte tem seu próprio mapa. Nele a luz é desenhada e as sombras dos objetos da mesa
   (objetos.js) são "apagadas" dela, já borradas para ficarem macias. A geometria das sombras só é
   recalculada quando um objeto ou a luz muda de lugar (rolagem, layout, arrastar), nunca a cada quadro. */
import { Application, BlurFilter, Container, Graphics, RenderTexture, Sprite } from 'pixi.js';
import { AMBIENTES, QUALIDADES, qualidadeAtual, reduzMovimento } from './config.js';
import { FonteLuz } from './fonte.js';
import { Particulas } from './particulas.js';
import { texChama, texLuz, texPonto } from './texturas.js';
import { criarLampiao, PALCO } from './lampiao.js';
import { store } from '../util.js';
import { Objetos, sombraDe } from './objetos.js';

export class MesaDeLuz {
  constructor() { this.objetos = new Objetos(); this.fontes = []; this.sujo = true; this.ambiente = AMBIENTES.noite; this._fumacaAte = 0; this.forcaSombra = 0.9; this._acumBrasa = 0; this._acumCalor = 0; this.animados = []; }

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
    document.body.classList.add('luz-ativa');
    app.ticker.maxFPS = q.fps;
    app.ticker.add(t => this._quadro(Math.min(0.1, t.deltaMS / 1000)));
    return this;
  }

  /* fonte presa a um elemento do HTML (acompanha rolagem e mudanças de layout) */
  adicionarFonte(fonte, ancora, ponto = { x: 0.5, y: 0.5 }, { semChama = false } = {}) {
    const luz = new Sprite(this.texLuz); luz.anchor.set(0.5);
    const sombra = new Container();
    const blur = new BlurFilter({ strength: this.q.suave, quality: this.q.mapa >= 0.5 ? 3 : 2 });
    blur.blendMode = 'erase'; blur.resolution = this.q.mapa; sombra.filters = [blur]; sombra.alpha = this.forcaSombra;
    const cont = new Container(); cont.addChild(luz, sombra);
    const rt = RenderTexture.create({ width: innerWidth, height: innerHeight, resolution: this.q.mapa });
    const spr = new Sprite(rt); spr.blendMode = 'add'; this.camadaLuz.addChild(spr);
    const item = { fonte, ancora, ponto, luz, sombra, cont, rt, spr };
    if (fonte.tipo !== 'magica') {
      item.halo = new Sprite(this.texPonto); item.halo.anchor.set(0.5); item.halo.blendMode = 'add'; item.halo.tint = fonte.cor;
      this.camadaChama.addChild(item.halo);
    }
    // a chama desenhada pela cena só aparece se a fonte não tiver chama própria (o lampião 3D tem)
    if (fonte.tipo !== 'magica' && !semChama) {
      item.fora = new Sprite(this.texChamaFora); item.fora.anchor.set(0.5, 0.78); item.fora.blendMode = 'add';
      item.dentro = new Sprite(this.texChamaDentro); item.dentro.anchor.set(0.5, 0.78);
      this.camadaChama.addChild(item.fora, item.dentro);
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
    addEventListener('resize', this._resize = () => { this.app.renderer.resize(innerWidth, innerHeight); this.rtLuz.resize(innerWidth, innerHeight); for (const it of this.fontes) it.rt.resize(innerWidth, innerHeight); this._desenharEscuro(); marca(); });
    this._ro = new ResizeObserver(marca); this._ro.observe(document.body);
    // o HTML da ficha e da mesa é redesenhado: refaz a lista de objetos (no máximo uma vez por quadro)
    this._mo = new MutationObserver(() => { this.objetos.listaSuja = true; marca(); });
    this._mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'style', 'data-luz-ergue'] });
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
    const rects = this.objetos.medir();
    for (const it of this.fontes) this._sombras(it, rects);
    this.sujo = false;
  }

  /* sombras de uma fonte: por nível de altura, do mais baixo ao mais alto, desenha as sombras e depois
     limpa as superfícies que estão acima delas (uma sombra cai na mesa e em objetos mais baixos, nunca em cima
     de um objeto mais alto). Cada sombra é desenhada em 3 camadas de comprimento crescente: mais escura
     perto do objeto e mais clara na ponta, o que dá a sensação de profundidade. */
  _sombras(it, rects) {
    const f = it.fonte, H = f.altura || 260, g = it.sombra;
    g.removeChildren().forEach(c => c.destroy());
    if (!it.visivel || !rects.length) return;
    const niveis = [...new Set(rects.map(r => r.altura))].sort((a, b) => a - b);
    for (const nv of niveis) {
      const sg = new Graphics();
      for (const r of rects) if (r.altura === nv) for (const fr of [0.34, 0.67, 1]) sg.poly(sombraDe(r, f.x, f.y, H, r.altura * fr)).fill({ color: 0x000000, alpha: 0.55 });
      const corte = new Graphics(); corte.blendMode = 'erase';
      for (const r of rects) if (r.altura >= nv) corte.rect(r.x, r.y, r.w, r.h).fill({ color: 0x000000, alpha: 1 });
      g.addChild(sg, corte);
    }
  }

  /* qualidade automática: se os quadros ficam lentos por alguns segundos, avisa para baixar um nível */
  _medirPeso(ms) {
    if (!this.aoPesar) return;
    this._ema = this._ema == null ? ms : this._ema * 0.95 + ms * 0.05;
    const limite = 1000 / this.q.fps * 1.6;
    if (this._ema > limite) { this._pesado = (this._pesado || 0) + ms; if (this._pesado > 4000) { const f = this.aoPesar; this.aoPesar = null; setTimeout(f, 0); } }
    else this._pesado = 0;
  }

  _quadro(dt) {
    if (!this.app) return;
    this._medirPeso(dt * 1000);
    let mudou = this.sujo;
    if (this.sujo) this._medir();
    const agora = performance.now();
    for (const it of this.fontes) if (it.fonte.passo(dt, { semTremor: this.parado })) mudou = true;
    if (!this.parado) {
      for (const it of this.fontes) {
        const f = it.fonte; if (!it.halo || !it.visivel) continue;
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
    for (const anima of this.animados) if (anima(dt)) mudou = true;
    if (!mudou) { this.app.ticker.stop(); return; }
    this._desenhar();
  }

  _desenhar() {
    for (const it of this.fontes) {
      const f = it.fonte, l = it.luz, x = f.x + f.dx * 0.6, y = f.y + f.dy * 0.6;
      it.spr.visible = l.visible = !!it.visivel && f.nivel > 0.001; l.position.set(x, y); l.tint = f.cor; l.alpha = Math.min(1, f.forca);
      l.scale.set((f.alcance * 2) / 256);
      const s = Math.pow(f.nivel, 0.7), ch = f.chama, vis = !!it.visivel && s > 0.02, rot = f.dx * 0.03;
      if (it.halo) { it.halo.visible = vis; it.halo.position.set(f.x, f.y - 4); it.halo.scale.set((it.fora ? 2.3 : 1.7) * (0.7 + 0.3 * s) * ch); it.halo.alpha = (it.fora ? 0.32 : 0.22) * s; }
      if (it.fora) {
        it.fora.visible = it.dentro.visible = vis;
        it.fora.position.set(f.x + f.dx * 0.5, f.y + 2); it.fora.rotation = rot; it.fora.scale.set(0.24 * s, 0.27 * s * ch); it.fora.alpha = 0.95;
        it.dentro.position.set(f.x + f.dx * 0.3, f.y + 2); it.dentro.rotation = rot * 0.6; it.dentro.scale.set(0.12 * s, 0.15 * s * (0.9 + 0.1 * ch)); it.dentro.alpha = 0.9;
      }
    }
    const brilho = this.fontes.reduce((m, it) => Math.max(m, it.fonte.brilho || 0), 0);
    this.brilho.alpha = brilho;
    for (const it of this.fontes) if (it.spr.visible) this.app.renderer.render({ container: it.cont, target: it.rt, clear: true });
    this.app.renderer.render({ container: this.camadaLuz, target: this.rtLuz, clear: true });
    this.app.renderer.render({ container: this.app.stage });
  }

  destruir() {
    this.app?.ticker.stop();
    removeEventListener('scroll', this._marca); removeEventListener('resize', this._resize);
    this._ro?.disconnect(); this._mo?.disconnect(); this._mq?.removeEventListener('change', this._mqf);
    this.app?.destroy({ removeView: true }, { children: true, texture: true, textureSource: true });
    this.canvas?.remove(); this.app = null; document.body.classList.remove('luz-ativa');
  }
}

/* monta a mesa: a cena + o lampião no canto do cabeçalho.
   Em qualidade alta ou média, num aparelho com tela larga, o lampião é o modelo 3D (Three.js, arquivo
   separado no build); nos demais casos, a imagem do mesmo modelo. */
export async function iniciarMesa() {
  const mesa = await new MesaDeLuz().iniciar();
  let palco = null;
  const quer3d = mesa.q !== QUALIDADES.baixa && matchMedia('(min-width:1000px)').matches;
  if (quer3d) {
    try {
      const { PalcoLampiao } = await import('./palco-lampiao.js');
      if (!mesa.app) return mesa; // a mesa foi desmontada enquanto o 3D carregava
      palco = new PalcoLampiao({ ...PALCO, acesa: store.get('tri-lampiao') !== 'apagado', resolucao: Math.min(devicePixelRatio || 1, mesa.q === QUALIDADES.alta ? 2 : 1.25) });
    } catch (e) { console.warn('Lampião 3D indisponível, usando imagem:', e); palco = null; }
  }
  const lamp = criarLampiao(a => mesa.alternar(item, a), { palco });
  // O lampião fica no <body>, acima da camada de luz (a página inteira está num contexto de empilhamento
  // abaixo dela), e é posicionado sobre o canto do cabeçalho; acompanha mudanças de tamanho e layout.
  document.body.appendChild(lamp.el);
  document.body.classList.add('com-lampiao');
  const cab = document.querySelector('header.top');
  const posicionar = () => {
    if (!cab || !lamp.el.isConnected) return;
    const r = cab.getBoundingClientRect(), estreito = innerWidth < 1000;
    const w = lamp.el.offsetWidth, h = lamp.el.offsetHeight;
    const x = estreito ? r.right - w - 4 : r.left + 4, y = estreito ? r.top - 6 : r.bottom + 46 - h;
    lamp.el.style.left = `${Math.round(x + scrollX)}px`; lamp.el.style.top = `${Math.round(y + scrollY)}px`;
  };
  posicionar();
  const roCab = new ResizeObserver(posicionar); if (cab) roCab.observe(cab);
  addEventListener('resize', posicionar);
  const item = mesa.adicionarFonte(new FonteLuz('lampiao', { acesa: lamp.acesa }), lamp.el, lamp.ponto, { semChama: true });
  if (palco) mesa.animados.push(dt => { const mudando = palco.passo(dt); return mesa.parado ? palco.emTransicao : mudando; });
  const destruir = mesa.destruir.bind(mesa);
  mesa.destruir = () => { roCab.disconnect(); removeEventListener('resize', posicionar); palco?.destruir(); lamp.el.remove(); document.body.classList.remove('com-lampiao'); destruir(); };
  return mesa;
}
