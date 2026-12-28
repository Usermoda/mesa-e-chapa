// =====================================================================
// PROGRAMA DO COMPUTADOR (Electron)
// É por aqui que tudo começa. Este arquivo:
//   1. liga o servidor (pasta "servidor"), com quem os celulares conversam;
//   2. abre a janela com as telas (pasta "telas");
//   3. entrega ao servidor o que só o Windows sabe fazer: imprimir, guardar
//      senhas, escolher pasta, liberar a rede e atualizar.
// =====================================================================
const { app, BrowserWindow, Menu, Tray, dialog, nativeImage, powerSaveBlocker, safeStorage, session } = require('electron');
const path = require('node:path');
const { criarServidor } = require('../servidor/servidor');
const { criarImpressora, listarImpressoras } = require('./impressora');
const { liberarFirewall } = require('./firewall');
const { criarAtualizacao } = require('./atualizar');

const NOME = 'Mesa e Chapa';
// Para testar no computador do programador dá para trocar a porta: PORTA=9000 npm start
const PORTA = app.isPackaged ? 8090 : Number(process.env.PORTA || 8090);
const ENDERECO = `http://localhost:${PORTA}`;
const ICONE = path.join(__dirname, '..', 'telas', 'icones', '192.png');

let janela = null, bandeja = null, servidor = null, atualizacao = null;
let saindo = false; // true quando a pessoa já confirmou que quer sair

app.setAppUserModelId('br.com.mesaechapa.app'); // liga a janela ao atalho do Windows

// Só um programa aberto por vez. O segundo apenas mostra o primeiro.
if (!app.requestSingleInstanceLock()) app.exit(0);
else {
  app.on('second-instance', mostrar);
  app.whenReady().then(iniciar).catch(falhouAoAbrir);
}

async function iniciar() {
  Menu.setApplicationMenu(null);
  protegerSessao();
  atualizacao = criarAtualizacao(montarBandeja);
  criarJanela(); // antes do servidor: a impressão precisa dela
  await ligarServidor();
  janela.loadURL(ENDERECO).catch((e) => console.error('Tela:', e.message));
  montarBandeja();
  powerSaveBlocker.start('prevent-app-suspension'); // se o computador dormir, os celulares param
}

// ---------- Servidor ----------
async function ligarServidor() {
  servidor = criarServidor({ arquivoBanco: path.join(app.getPath('userData'), 'restaurante.db'), porta: PORTA, sistema: {
    versao: app.getVersion(),
    // O Windows cifra os segredos: só este usuário, neste computador, consegue ler
    cofre: { guardar: (texto) => safeStorage.encryptString(texto).toString('base64'), abrir: (guardado) => safeStorage.decryptString(Buffer.from(guardado, 'base64')) },
    impressoras: () => listarImpressoras(janela),
    escolherPasta,
    liberarFirewall,
    atualizacao: () => atualizacao.estado(),
    procurarAtualizacao: () => atualizacao.procurar(),
    reiniciar: religar,
  } });
  servidor.impressao.definirImpressora(criarImpressora(() => janela));
  await servidor.ouvir();
}

// Usado depois de restaurar uma cópia: desliga o servidor e liga com os dados novos
async function religar() {
  try {
    await servidor.fechar();
    await ligarServidor();
    await janela.loadURL(ENDERECO);
  } catch (e) { falhouAoAbrir(e); }
}

async function escolherPasta() {
  mostrar();
  const r = await dialog.showOpenDialog(janela, { title: 'Onde guardar a cópia de segurança?', buttonLabel: 'Usar esta pasta', properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? '' : r.filePaths[0];
}

async function falhouAoAbrir(erro) {
  console.error('Não abriu:', erro);
  const ocupada = erro.code === 'EADDRINUSE';
  await dialog.showMessageBox({ type: 'error', title: NOME, buttons: ['Fechar'],
    message: ocupada ? 'O programa já está aberto ou outro programa está no lugar dele.' : 'Não consegui abrir o programa.',
    detail: ocupada ? `Reinicie o computador e abra de novo. Se houver outro usuário do Windows com o programa aberto, feche lá primeiro.\n\nPara o suporte: a porta ${PORTA} está ocupada.`
      : `Seus dados não foram apagados. Reinicie o computador e tente de novo.\n\nPara o suporte: ${erro.message}\nPasta dos dados: ${app.getPath('userData')}` });
  app.exit(1);
}

// ---------- Janela ----------
// As telas não precisam de câmera, localização, avisos etc.: negamos tudo
function protegerSessao() {
  session.defaultSession.setPermissionRequestHandler((_, __, responder) => responder(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
}

function criarJanela() {
  janela = new BrowserWindow({ width: 1280, height: 800, minWidth: 360, minHeight: 560, show: false, title: NOME, icon: ICONE, backgroundColor: '#F6F4EE',
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } }); // a tela é tratada como um site comum
  const paginas = janela.webContents;
  // A janela só mostra o nosso programa: nada de abrir outros sites
  const soNosso = (evento) => { if (new URL(evento.url).origin !== ENDERECO) evento.preventDefault(); };
  paginas.on('will-navigate', soNosso);
  paginas.on('will-redirect', soNosso);
  paginas.on('will-attach-webview', (evento) => evento.preventDefault());
  paginas.setWindowOpenHandler(() => ({ action: 'deny' }));
  paginas.on('render-process-gone', () => { if (!saindo) janela.reload(); }); // se a tela travar, abre de novo
  if (!app.isPackaged) paginas.on('before-input-event', (_, tecla) => { if (tecla.type === 'keyDown' && tecla.key === 'F12') paginas.toggleDevTools(); });

  janela.once('ready-to-show', () => { janela.maximize(); janela.show(); });
  janela.on('close', (evento) => { if (!saindo) { evento.preventDefault(); perguntarAntesDeFechar(); } });
  janela.on('session-end', () => { saindo = true; if (servidor) desligar(); }); // o Windows está desligando
}

function mostrar() {
  if (!janela) return;
  if (janela.isMinimized()) janela.restore();
  janela.show(); janela.focus();
}

// ---------- Fechar ----------
let perguntando = false;
async function perguntarAntesDeFechar() {
  if (perguntando) return;
  perguntando = true;
  mostrar();
  const { response } = await dialog.showMessageBox(janela, { type: 'question', title: NOME, noLink: true,
    message: 'Se você fechar tudo, os celulares param de funcionar.',
    detail: 'Você pode esconder a janela e deixar funcionando. O programa fica no ícone verde ao lado do relógio.' + (atualizacao.estado().pronta ? '\n\nHá uma versão nova: ela será instalada quando você fechar tudo.' : ''),
    buttons: ['Deixar funcionando', 'Fechar tudo', 'Voltar'], defaultId: 0, cancelId: 2 });
  perguntando = false;
  if (response === 0) janela.hide();
  if (response === 1) app.quit();
}

// Desliga o servidor direito (guarda tudo no banco) antes de o programa sair
let desligado = false, desligando = null;
app.on('before-quit', (evento) => {
  saindo = true;
  if (desligado || !servidor) return;
  evento.preventDefault();
  desligar().then(() => app.quit());
});
function desligar() {
  desligando ??= Promise.race([servidor.fechar(), new Promise((ok) => setTimeout(ok, 5000))]).then(() => { desligado = true; });
  return desligando;
}

// ---------- Ícone ao lado do relógio ----------
function montarBandeja() {
  if (!janela) return;
  if (!bandeja) {
    bandeja = new Tray(nativeImage.createFromPath(ICONE).resize({ width: 32, height: 32, quality: 'best' }));
    bandeja.setToolTip(`${NOME}: funcionando`);
    bandeja.on('click', mostrar);
  }
  const itens = [{ label: 'Abrir', click: mostrar }];
  if (process.platform === 'win32' && app.isPackaged) itens.push({ label: 'Iniciar com o Windows', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin, click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked }) });
  if (atualizacao.estado().pronta) itens.push({ label: 'Instalar a versão nova agora', click: instalarAgora });
  itens.push({ type: 'separator' }, { label: 'Sair', click: perguntarAntesDeFechar });
  bandeja.setContextMenu(Menu.buildFromTemplate(itens));
}

async function instalarAgora() {
  mostrar();
  const { response } = await dialog.showMessageBox(janela, { type: 'question', title: NOME, noLink: true, message: 'Instalar a versão nova agora?',
    detail: 'O programa fecha e abre de novo sozinho. Os celulares param por alguns minutos.', buttons: ['Instalar agora', 'Depois'], defaultId: 1, cancelId: 1 });
  if (response !== 0) return;
  saindo = true;
  await desligar();
  atualizacao.instalarAgora();
}
