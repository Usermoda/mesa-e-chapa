// Junta em www/ as telas que vão dentro do aplicativo do cliente.
// Uso: node montar.js   (o "npm run montar" chama este e depois passa tudo para o Android e o iPhone)
//
// As telas do cardápio são AS MESMAS da página da internet (pasta telas/publico): mudou lá, muda aqui.
// Só o que está em aplicativo-cliente/telas é próprio do aplicativo.
const fs = require('node:fs');
const path = require('node:path');

const TELAS = path.join(__dirname, '..', 'telas'), PROPRIAS = path.join(__dirname, 'telas'), WWW = path.join(__dirname, 'www');
const DA_PAGINA = ['base.js', 'formatos.js', 'base.css', 'icones.js', 'comida.js', 'lib/preact.js', 'lib/figtree.woff2', 'lib/LICENCA-FONTE.txt',
  ...['app.js', 'base.js', 'cardapio.js', 'pedido.js', 'acompanhar.js', 'avisos.js', 'estilo.css'].map((f) => 'publico/' + f)];

function montar(destino = WWW) {
  const copiar = (de, para) => { const alvo = path.join(destino, para); fs.mkdirSync(path.dirname(alvo), { recursive: true }); fs.copyFileSync(de, alvo); };
  fs.rmSync(destino, { recursive: true, force: true });
  for (const f of DA_PAGINA) copiar(path.join(TELAS, f), f);
  copiar(path.join(TELAS, 'icones', '512.png'), 'icone.png');
  // Este é o arquivo que o aplicativo troca: diz qual restaurante está aberto
  copiar(path.join(PROPRIAS, 'lugar.js'), 'publico/lugar.js');
  for (const f of ['index.html', 'inicio.js', 'lojas.js', 'celular.js', 'app.css', 'atualizar.html']) copiar(path.join(PROPRIAS, f), f);
  // A ponte com o celular (câmera e botão voltar). É um arquivo só, sem outras dependências
  copiar(require.resolve('@capacitor/core/dist/index.js', { paths: [__dirname] }), 'lib/capacitor.js');
  fs.writeFileSync(path.join(destino, 'licencas.txt'), licencas());
  return destino;
}

// As licenças de tudo que vai dentro do aplicativo. Os textos vêm dos próprios pacotes
function licencas() {
  const pacotes = path.join(path.dirname(require.resolve('@capacitor/core/package.json', { paths: [__dirname] })), '..'), ler = (...p) => fs.readFileSync(path.join(...p), 'utf8').replace(/\r/g, '').trim(), linha = '='.repeat(40);
  const parte = (nome, texto) => `${linha}\n${nome}\n${linha}\n\n${texto}`, doPrograma = ler(TELAS, 'licencas.txt').split(/={70}\n(?=.+\n={70}\n)/), tela = (nome) => { const p = doPrograma.find((x) => x.startsWith(nome)); if (!p) throw new Error('Licença não encontrada: ' + nome); return parte(nome, p.replace(/^.+\n={70}\n/, '').trim()); };
  return [...['core', 'android', 'ios', 'app', 'barcode-scanner', 'geolocation'].map((n) => parte('@capacitor/' + n, ler(pacotes, n, 'LICENSE'))), tela('Preact'), tela('htm'), tela('Fonte Figtree'),
    parte('Partes do Android', 'AndroidX, Kotlin e ZXing: licença Apache 2.0, https://www.apache.org/licenses/LICENSE-2.0\nML Kit, do Google: https://developers.google.com/ml-kit/terms')].join('\n\n');
}

module.exports = { montar };
if (require.main === module) console.log('Telas prontas em ' + montar());
