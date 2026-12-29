// =====================================================================
// ATUALIZAÇÃO
// Procura versão nova nas "Releases" do GitHub, baixa sozinha e instala
// quando o restaurante está parado (veja main.js) ou quando a pessoa toca
// em "Atualizar", na faixa que aparece no alto da tela. Nunca reinicia sem isso.
// O endereço do GitHub fica no package.json, em build > publish.
// =====================================================================
const { app } = require('electron');
const { Aviso } = require('../servidor/util');

const UMA_HORA = 3600e3;

function criarAtualizacao(quandoPronta) {
  const estado = { texto: 'A atualização só funciona no programa instalado.', pronta: '' }; // pronta = número da versão já baixada
  // Rodando pelo "npm start" não há o que atualizar
  if (!app.isPackaged) return { estado: () => ({ ...estado }), procurar: async () => { throw new Aviso(estado.texto); }, instalarAgora: () => {} };

  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true; // se o programa for desligado, aproveita
  autoUpdater.logger = null;
  estado.texto = 'Ainda não procurei atualização.';
  autoUpdater.on('checking-for-update', () => { estado.texto = 'Procurando atualização...'; });
  autoUpdater.on('update-not-available', () => { estado.texto = 'Você já tem a versão mais nova.'; });
  autoUpdater.on('update-available', (v) => { estado.texto = `Baixando a versão ${v.version}...`; });
  autoUpdater.on('download-progress', (p) => { estado.texto = `Baixando a versão nova: ${Math.round(p.percent)}%`; });
  autoUpdater.on('update-downloaded', (v) => {
    estado.pronta = v.version;
    estado.texto = `A versão ${v.version} está pronta. Ela entra sozinha quando o caixa estiver fechado e o computador parado.`;
    quandoPronta();
  });
  // Sem internet não é problema: só anotamos e tentamos mais tarde
  autoUpdater.on('error', (e) => {
    console.error('Atualização:', e.message);
    if (!estado.pronta) estado.texto = 'Não consegui procurar atualização. Vou tentar de novo mais tarde.';
  });

  async function procurar() {
    if (estado.pronta) return;
    const achado = await autoUpdater.checkForUpdates();
    achado?.downloadPromise?.catch(() => {}); // o erro já foi tratado no evento acima
  }
  const calado = () => procurar().catch(() => {});
  calado();
  setInterval(calado, UMA_HORA).unref();

  return {
    estado: () => ({ ...estado }),
    procurar: () => procurar().catch(() => { throw new Aviso('Não consegui procurar atualização. Confira a internet e tente de novo.'); }),
    instalarAgora: () => autoUpdater.quitAndInstall(true, true), // instala calado e abre de novo
  };
}

module.exports = { criarAtualizacao };
