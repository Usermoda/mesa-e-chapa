// =====================================================================
// ÍCONE DO CARDÁPIO ONLINE na tela de início do celular do cliente.
// O logo do restaurante pode ter qualquer formato, e o celular pede um quadrado sem nada
// transparente. Quem desenha é a tela do gestor ou do Admin, sozinha, ao abrir o programa e
// quando o logo ou a cor mudam: o servidor manda "icone_falta" em /api/inicio e guarda o resultado.
// =====================================================================
import { api, sobreCor } from '/base.js';

const LADO = 512;
// O mesmo desenho de build/icone.svg, sem o fundo: quem não tem logo fica com ele na cor do restaurante
const HAMBURGUER = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><g transform="translate(0 -12)"><path d="M116 206C116 128 178 80 256 80s140 48 140 126c0 10-8 18-18 18H134c-10 0-18-8-18-18z" fill="#FFC45C"/><rect x="96" y="244" width="320" height="38" rx="19" fill="#FFF"/><path d="M124 302h264v6c0 24-18 40-42 40H166c-24 0-42-16-42-40z" fill="#FFC45C"/><path d="M78 368h356c12 0 20 8 20 20s-8 20-20 20h-28v30c0 10-8 18-20 18s-20-8-20-18v-30H146v30c0 10-8 18-20 18s-20-8-20-18v-30H78c-12 0-20-8-20-20s8-20 20-20z" fill="#FFF"/></g></svg>`;

const abrir = async (endereco) => { const i = new Image(); i.src = endereco; await i.decode(); return i; };
const quadro = (l, a) => { const q = document.createElement('canvas'); q.width = l; q.height = a; return q; };

// Que cor vai atrás do logo?
//   logo com fundo próprio (os quatro cantos iguais): a cor desse fundo, para não aparecer a emenda
//   logo claro em fundo transparente: a cor do restaurante, senão ele some no branco
//   o resto: branco
function corDoFundo(logo, cor) {
  const q = quadro(64, 64), x = q.getContext('2d'); x.drawImage(logo, 0, 0, 64, 64);
  const p = x.getImageData(0, 0, 64, 64).data, ponto = (c, l) => [...p.subarray((l * 64 + c) * 4, (l * 64 + c) * 4 + 4)];
  const cantos = [ponto(1, 1), ponto(62, 1), ponto(1, 62), ponto(62, 62)];
  if (cantos.every((c) => c[3] > 250 && c.every((v, i) => Math.abs(v - cantos[0][i]) < 12))) return `rgb(${cantos[0].slice(0, 3)})`;
  let soma = 0, peso = 0; for (let i = 0; i < p.length; i += 4) { soma += (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) * p[i + 3]; peso += p[i + 3]; }
  const vazado = cantos.some((c) => c[3] < 250);
  return vazado && peso && soma / peso > 200 && sobreCor(cor) === '#FFFFFF' ? cor : '#FFFFFF';
}

// parte = quanto do quadrado o desenho ocupa. O PNG precisa ser leve: se passar do limite, diminui
function desenhar(imagem, fundo, parte) {
  for (const lado of [LADO, 384, 256, 192]) {
    const q = quadro(lado, lado), x = q.getContext('2d'), e = (lado * parte) / Math.max(imagem.width, imagem.height), l = imagem.width * e, a = imagem.height * e;
    x.imageSmoothingQuality = 'high'; x.fillStyle = fundo; x.fillRect(0, 0, lado, lado); x.drawImage(imagem, (lado - l) / 2, (lado - a) / 2, l, a);
    const texto = q.toDataURL('image/png'); if (texto.length < 450_000) return texto;
  }
  throw new Error('O ícone ficou grande demais.');
}

export async function fazerIcone(marca, { logo, cor }) {
  const imagem = await abrir(logo || 'data:image/svg+xml,' + encodeURIComponent(HAMBURGUER)), fundo = logo ? corDoFundo(imagem, cor) : sobreCor(cor) === '#FFFFFF' ? cor : '#17211C'; // o desenho tem partes brancas
  // Dois tamanhos: o Android corta as bordas em círculo, então o segundo desenho cabe inteiro no meio
  const fora = Math.hypot(imagem.width, imagem.height) / Math.max(imagem.width, imagem.height); // canto do logo, em relação ao lado
  await api('/icone-online', { marca, normal: desenhar(imagem, fundo, logo ? 0.84 : 1), mascara: desenhar(imagem, fundo, logo ? 0.78 / fora : 0.72) });
}
