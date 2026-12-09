/* Configuração da iluminação da mesa (tema Pergaminho).
   Tudo que é "ajuste fino" fica aqui, para que novas fontes de luz, ambientes e níveis de qualidade
   entrem sem mexer no motor (cena.js). */
import { store } from '../util.js';

/* Tipos de fonte de luz. Cada lampião, vela ou tocha é uma FonteLuz criada a partir de um destes. 
   raio: alcance da luz em px de tela · intensidade: 0..1 (quanto da escuridão ela "apaga")
   brilho: quanto de cor quente ela soma por cima · tremor: oscilação natural (0 = luz parada)
   altura: altura da chama sobre a mesa, em px; usada nas sombras (parte 3) */
export const TIPOS_LUZ = {
  lampiao: { cor: 0xffa452, raio: 2100, intensidade: 1, brilho: 0.46, tremor: 1, altura: 140 },
  vela:    { cor: 0xffc27a, raio: 520,  intensidade: 0.8, brilho: 0.22, tremor: 1.4, altura: 120 },
  tocha:   { cor: 0xff8a3a, raio: 1300, intensidade: 1, brilho: 0.38, tremor: 1.8, altura: 320 },
  magica:  { cor: 0x8fb8ff, raio: 700,  intensidade: 0.85, brilho: 0.35, tremor: 0.35, altura: 200 },
};

/* Ambiente: a cor e a força da escuridão onde nenhuma luz alcança. */
export const AMBIENTES = {
  noite: { cor: 0x0c0603, escuridao: 0.84 },
  dia:   { cor: 0x1a1208, escuridao: 0.18 },
};

/* Qualidade: resolução do mapa de luz (fração da tela), resolução da camada final,
   limite de quadros por segundo e quantidade de partículas da chama. */
export const QUALIDADES = {
  alta:  { mapa: 0.5,  tela: 1,    fps: 60, particulas: 36, calor: true, suave: 7 },
  media: { mapa: 0.35, tela: 1,    fps: 30, particulas: 18, calor: true, suave: 5 },
  baixa: { mapa: 0.25, tela: 0.75, fps: 30, particulas: 0,  calor: false, suave: 3 },
};

export function qualidadeAuto() {
  // se nesta sessão a luz já ficou pesada e foi rebaixada sozinha, mantém o nível mais leve
  const rebaixada = store.get('tri-luz-rebaixada', sessionStorage); if (rebaixada) return rebaixada;
  const cpu = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 8;
  if (mem <= 2 || cpu <= 2) return 'baixa';
  if (mem <= 4 || cpu <= 4 || matchMedia('(max-width:640px)').matches) return 'media';
  return 'alta';
}
/* 'auto', 'alta', 'media', 'baixa' ou 'desligada' (sem canvas nenhum) — guardado neste aparelho */
export const qualidadeEscolhida = () => store.get('tri-luz-qualidade') || 'auto';
export const qualidadeAtual = () => { const q = qualidadeEscolhida(); return q === 'auto' ? qualidadeAuto() : q; };
export const reduzMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
