// =====================================================================
// TERMINAL: um computador que não guarda nada e abre as telas do computador principal
// Serve para um segundo caixa ou para a gerência (retaguarda). O arquivo terminal.json, na pasta dos
// dados, diz qual é o principal. Sem esse arquivo, este computador é o principal.
// Se o principal sumir da rede, aparece telas/terminal.html e o programa continua procurando sozinho,
// inclusive em outro endereço: o roteador às vezes troca o número dos computadores.
// =====================================================================
const fs = require('node:fs');
const path = require('node:path');
const { quemE, procurar } = require('../servidor/rede');

const PAGINA = path.join(__dirname, '..', 'telas', 'terminal.html');

function lerTerminal(pasta) {
  try { const t = JSON.parse(fs.readFileSync(path.join(pasta, 'terminal.json'), 'utf8')); return /^https?:\/\/[^/]+$/.test(t.endereco) ? t : null; } catch { return null; }
}
function gravarTerminal(pasta, t) {
  const arquivo = path.join(pasta, 'terminal.json');
  if (!t) return fs.rmSync(arquivo, { force: true });
  fs.writeFileSync(arquivo + '.tmp', JSON.stringify(t)); fs.renameSync(arquivo + '.tmp', arquivo); // troca de uma vez: se faltar luz, não fica pela metade
}

// janela = a janela do programa; trocar() = a pessoa quer escolher outro computador principal
function abrirTerminal({ janela, pasta, terminal, trocar, intervalo = 5000 }) {
  const paginas = janela.webContents;
  let semResposta = 0, fora = false, vendo = false, parou = false;

  // "uso" (completo ou retaguarda) vai só na primeira vez. Depois vale o que a pessoa mudar em Ajustes > Computadores
  const abrir = () => {
    fora = false; semResposta = 0;
    return janela.loadURL(terminal.endereco + (terminal.uso ? `/?uso=${terminal.uso}` : '/')).then(() => { if (terminal.uso && !fora && !parou) { delete terminal.uso; gravarTerminal(pasta, terminal); } }).catch(() => {}); // o erro é tratado em "falhou"
  };
  const mostrarFora = () => { if (fora || parou) return; fora = true; janela.loadFile(PAGINA).catch(() => {}); };
  const falhou = (_, codigo, __, ___, principal) => { if (principal && codigo !== -3) mostrarFora(); }; // -3 = a própria tela trocou de página
  const pediu = (_, url) => { if (fora && url.endsWith('#trocar')) trocar(); };

  // Vigia: o principal responde? Se não, avisa e procura na rede pelo mesmo restaurante
  async function vigiar() {
    if (vendo || parou) return; vendo = true;
    try {
      if (await quemE(terminal.endereco, 4000)) { if (fora) await abrir(); semResposta = 0; return; }
      semResposta++;
      // A própria tela já avisa que perdeu a conexão; depois de algumas tentativas, sai dela
      if (semResposta >= 4) mostrarFora();
      if (terminal.id && semResposta % 6 === 3 && terminal.endereco.startsWith('http:')) {
        const achado = (await procurar({ porta: Number(new URL(terminal.endereco).port) || 80 })).find((x) => x.id === terminal.id);
        if (achado && !parou) { terminal.endereco = achado.endereco; gravarTerminal(pasta, terminal); await abrir(); }
      }
    } finally { vendo = false; }
  }
  paginas.on('did-fail-load', falhou); paginas.on('did-navigate-in-page', pediu);
  const relogio = setInterval(vigiar, intervalo);
  abrir();
  return { origem: () => terminal.endereco, parar: () => { parou = true; clearInterval(relogio); paginas.off('did-fail-load', falhou); paginas.off('did-navigate-in-page', pediu); } };
}

module.exports = { lerTerminal, gravarTerminal, abrirTerminal };
