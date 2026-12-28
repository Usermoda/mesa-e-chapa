// Gera todos os ícones a partir de build/icone.svg.  Uso: node build/icones.js
// Precisa do Google Chrome instalado. Rode só quando mudar o desenho.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const raiz = path.join(__dirname, '..');
const svg = fs.readFileSync(path.join(__dirname, 'icone.svg'), 'utf8');
// Versão "máscara": o Android recorta as bordas, então o fundo vai até o canto
// e o desenho encolhe para caber no círculo central (80% da largura).
const mascara = svg.replace('rx="104"', '').replace('translate(0 -12)', 'translate(256 256) scale(.72) translate(-256 -268)');

// Um arquivo .ico é um índice seguido de várias imagens PNG
function montarIco(imagens) {
  const indice = Buffer.alloc(6 + imagens.length * 16);
  indice.writeUInt16LE(1, 2); indice.writeUInt16LE(imagens.length, 4);
  let posicao = indice.length;
  imagens.forEach(({ tamanho, png }, i) => {
    const b = 6 + i * 16;
    indice[b] = tamanho % 256; indice[b + 1] = tamanho % 256; // 256 é escrito como 0
    indice.writeUInt16LE(1, b + 4); indice.writeUInt16LE(32, b + 6);
    indice.writeUInt32LE(png.length, b + 8); indice.writeUInt32LE(posicao, b + 12);
    posicao += png.length;
  });
  return Buffer.concat([indice, ...imagens.map((x) => x.png)]);
}

(async () => {
  const navegador = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const pagina = await navegador.newPage();
  const desenhar = async (texto, tamanho) => {
    await pagina.setViewportSize({ width: tamanho, height: tamanho });
    await pagina.setContent(`<style>body{margin:0}svg{display:block;width:${tamanho}px;height:${tamanho}px}</style>${texto}`);
    return pagina.screenshot({ omitBackground: true });
  };
  const icones = path.join(raiz, 'telas', 'icones');
  fs.mkdirSync(icones, { recursive: true });
  const grande = await desenhar(svg, 512);
  fs.writeFileSync(path.join(__dirname, 'icon.png'), grande);
  fs.writeFileSync(path.join(icones, '512.png'), grande);
  fs.writeFileSync(path.join(icones, '192.png'), await desenhar(svg, 192));
  fs.writeFileSync(path.join(icones, 'mascara.png'), await desenhar(mascara, 512));
  const imagens = [];
  for (const tamanho of [16, 24, 32, 48, 64, 128, 256]) imagens.push({ tamanho, png: await desenhar(svg, tamanho) });
  fs.writeFileSync(path.join(__dirname, 'icon.ico'), montarIco(imagens));
  await navegador.close();
})();
