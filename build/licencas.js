// Junta em telas/licencas.txt as licenças de tudo que vai dentro do programa.
// Uso: node build/licencas.js   (rode de novo quando mudar alguma dependência)
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const ler = (...p) => fs.readFileSync(path.join(raiz, ...p), 'utf8').replace(/\r/g, '').trim();
const partes = [];
const juntar = (nome, texto) => partes.push(`${'='.repeat(70)}\n${nome}\n${'='.repeat(70)}\n\n${texto}`);

// Texto padrão da licença MIT, para pacotes que só dizem "MIT" sem trazer o texto
const MIT = (dono) => `The MIT License (MIT)

Copyright (c) ${dono}

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

juntar('Electron', ler('node_modules', 'electron', 'LICENSE'));
juntar('Chromium, Node.js e demais partes do Electron', 'As licenças completas são instaladas junto com o programa, na pasta dele no computador,\nnos arquivos LICENSE.electron.txt e LICENSES.chromium.html.\nO Node.js é distribuído sob a licença MIT: Copyright Node.js contributors. https://nodejs.org');
juntar('SQLite', 'O SQLite é de domínio público. https://www.sqlite.org/copyright.html\n\nThe author disclaims copyright to this source code. In place of a legal notice, here is a blessing:\n\n   May you do good and not evil.\n   May you find forgiveness for yourself and forgive others.\n   May you share freely, never taking more than you give.');
juntar('Preact (telas/lib/preact.js)', MIT('2015-present Jason Miller'));
juntar('htm (telas/lib/preact.js)', ler('node_modules', 'htm', 'LICENSE'));
juntar('Fonte Figtree', ler('telas', 'lib', 'LICENCA-FONTE.txt'));
juntar('Fonte Roboto Mono (papel da impressora)', ler('telas', 'lib', 'LICENCA-FONTE-PAPEL.txt'));

// Dependências do programa e as dependências delas
const vistos = new Map();
function visitar(nome, deOnde) {
  // Procura como o Node procura: na pasta do pacote e depois nas de cima
  let pasta = deOnde;
  while (!fs.existsSync(path.join(pasta, 'node_modules', nome, 'package.json'))) {
    if (pasta === path.dirname(pasta)) throw new Error(`Falta instalar: ${nome}`);
    pasta = path.dirname(pasta);
  }
  pasta = path.join(pasta, 'node_modules', nome);
  if (vistos.has(pasta)) return;
  const ficha = JSON.parse(fs.readFileSync(path.join(pasta, 'package.json'), 'utf8'));
  vistos.set(pasta, ficha);
  for (const d of Object.keys(ficha.dependencies || {})) visitar(d, pasta);
}
for (const d of Object.keys(JSON.parse(ler('package.json')).dependencies)) visitar(d, raiz);

const ordem = [...vistos].sort((a, b) => (a[1].name < b[1].name ? -1 : 1));
for (const [pasta, ficha] of ordem) {
  const arquivo = fs.readdirSync(pasta).find((f) => /^(licen[cs]e|copying)/i.test(f));
  const autor = typeof ficha.author === 'string' ? ficha.author : ficha.author?.name;
  if (!arquivo && ficha.license !== 'MIT') throw new Error(`Sem texto de licença: ${ficha.name} (${ficha.license})`);
  if (!arquivo) console.log(`${ficha.name}: sem arquivo de licença, usei o texto padrão MIT`);
  const texto = arquivo ? fs.readFileSync(path.join(pasta, arquivo), 'utf8').replace(/\r/g, '').trim() : MIT((autor || `autores de ${ficha.name}`).replace(/\s*<[^>]*>/, ''));
  juntar(`${ficha.name} ${ficha.version} (${ficha.license})`, texto);
}

fs.writeFileSync(path.join(raiz, 'telas', 'licencas.txt'), `Este programa usa peças feitas por outras pessoas. Abaixo estão as licenças delas.\n\n${partes.join('\n\n\n')}\n`);
console.log(`${partes.length} licenças em telas/licencas.txt`);
