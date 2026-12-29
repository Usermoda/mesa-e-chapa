// Gera os ícones e a tela de abertura do Android e do iPhone a partir de build/icone.svg.  Uso: node gerar-icones.js
// Precisa do Google Chrome e do "npm ci" da pasta de cima. Rode só quando mudar o desenho.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const svg = fs.readFileSync(path.join(__dirname, '..', 'build', 'icone.svg'), 'utf8');
const ANDROID = path.join(__dirname, 'android/app/src/main/res'), IPHONE = path.join(__dirname, 'ios/App/App/Assets.xcassets');
// O iPhone recorta os cantos sozinho e não aceita transparência: o fundo vai até a borda
const quadrado = svg.replace('rx="104"', ''), redondo = svg.replace('rx="104"', 'rx="256"').replace('translate(0 -12)', 'translate(256 256) scale(.8) translate(-256 -268)');
const abertura = svg.replace('<rect id="fundo" width="512" height="512" rx="104" fill="#0B6B45"/>', '<rect width="512" height="512" fill="#0A4A31"/>').replace('translate(0 -12)', 'translate(256 256) scale(.2) translate(-256 -268)');

(async () => {
  const navegador = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] }), pagina = await navegador.newPage();
  const desenhar = async (desenho, tamanho, arquivo, omitBackground = false) => {
    await pagina.setViewportSize({ width: tamanho, height: tamanho });
    await pagina.setContent(`<style>body{margin:0}svg{display:block;width:${tamanho}px;height:${tamanho}px}</style>${desenho}`);
    await pagina.screenshot({ path: arquivo, omitBackground });
  };
  for (const [pasta, lado] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) {
    await desenhar(svg, lado, path.join(ANDROID, `mipmap-${pasta}`, 'ic_launcher.png'), true);
    await desenhar(redondo, lado, path.join(ANDROID, `mipmap-${pasta}`, 'ic_launcher_round.png'), true);
  }
  await desenhar(quadrado, 1024, path.join(IPHONE, 'AppIcon.appiconset', 'AppIcon-512@2x.png'));
  await desenhar(abertura, 2732, path.join(IPHONE, 'Splash.imageset', 'abertura.png'));
  await navegador.close();
})();
