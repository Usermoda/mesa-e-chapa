// =====================================================================
// PROGRAMA DO COMPUTADOR (Electron)
// É por aqui que tudo começa. Este arquivo:
//   1. liga o servidor (pasta "servidor"), com quem os celulares conversam;
//   2. abre a janela com as telas (pasta "telas");
//   3. entrega ao servidor o que só o Windows sabe fazer: imprimir, guardar
//      senhas, escolher pasta, liberar a rede e atualizar.
// Se este computador é só um terminal, ele não liga servidor nenhum: abre as telas
// do computador principal (veja terminal.js).
// =====================================================================
const { app, BrowserWindow, Menu, Notification, Tray, dialog, nativeImage, powerMonitor, powerSaveBlocker, safeStorage, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { criarServidor } = require('../servidor/servidor');
const { criarImpressora, listarImpressoras } = require('./impressora');
const { fazerPdf } = require('./pdf');
const { criarWhatsApp } = require('./whatsapp');
const { liberarFirewall } = require('./firewall');
const { criarAtualizacao } = require('./atualizar');
const { lerTerminal, gravarTerminal, abrirTerminal } = require('./terminal');
const { procurar } = require('../servidor/rede');

const NOME = 'Mesa e Chapa';
// Para testar no computador do programador dá para trocar a porta: PORTA=9000 npm start
const PORTA = app.isPackaged ? 8090 : Number(process.env.PORTA || 8090);
const ENDERECO = `http://localhost:${PORTA}`;
const ICONE = path.join(__dirname, '..', 'telas', 'icones', '192.png');

let janela = null, bandeja = null, servidor = null, atualizacao = null, terminal = null, whatsapp = null;
let acordado; // número do pedido ao Windows para não dormir
let saindo = false; // true quando o Windows está desligando ou uma versão nova vai entrar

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
  atualizacao = criarAtualizacao(() => { montarBandeja(); servidor?.avisar('inicio'); });
  criarJanela(); // antes do servidor: a impressão precisa dela
  const guardado = lerTerminal(PASTA());
  if (guardado) ligarTerminal(guardado);
  else { await ligarServidor(); janela.loadURL(ENDERECO).catch((e) => console.error('Tela:', e.message)); }
  ligarComWindows();
  montarBandeja();
}

// ---------- Terminal ----------
const PASTA = () => app.getPath('userData');
function ligarTerminal(dados) {
  terminal = abrirTerminal({ janela, pasta: PASTA(), terminal: dados, trocar: () => deixarDeSerTerminal().catch(falhouAoAbrir) });
}
// Escolhido na primeira configuração. O banco vazio que foi criado aqui fica parado, sem uso
async function virarTerminal(dados) {
  try { gravarTerminal(PASTA(), dados); await servidor.fechar(); servidor = null; whatsapp?.parar(); ligarTerminal(dados); montarBandeja(); } catch (e) { falhouAoAbrir(e); }
}
// Volta para a primeira tela, onde a pessoa escolhe de novo o que este computador é
async function deixarDeSerTerminal() {
  terminal.parar(); terminal = null; gravarTerminal(PASTA(), null);
  await ligarServidor(); await janela.loadURL(ENDERECO); montarBandeja();
}
async function perguntarTroca() {
  mostrar();
  const { response } = await dialog.showMessageBox(janela, { type: 'question', title: NOME, noLink: true, message: 'Escolher outro computador principal?',
    detail: 'Este computador volta para a primeira tela. Nenhuma venda é apagada: tudo está guardado no computador principal.', buttons: ['Escolher outro', 'Cancelar'], defaultId: 1, cancelId: 1 });
  if (response === 0 && terminal) deixarDeSerTerminal().catch(falhouAoAbrir);
}

// ---------- Servidor ----------
async function ligarServidor() {
  servidor = criarServidor({ arquivoBanco: path.join(PASTA(), 'restaurante.db'), porta: PORTA, sistema: {
    versao: app.getVersion(),
    // O Windows cifra os segredos: só este usuário, neste computador, consegue ler
    cofre: { guardar: (texto) => safeStorage.encryptString(texto).toString('base64'), abrir: (guardado) => safeStorage.decryptString(Buffer.from(guardado, 'base64')) },
    impressoras: () => listarImpressoras(janela),
    escolherPasta,
    pdf: fazerPdf,
    whatsapp: whatsapp ??= criarWhatsApp(),
    liberarFirewall,
    atualizacao: () => atualizacao.estado(),
    procurarAtualizacao: () => atualizacao.procurar(),
    instalarAtualizacao: instalarSemPerguntar,
    reiniciar: religar,
    pedidoNovo: avisarPedido,
    virarTerminal,
    procurarPrincipais: () => procurar({ porta: PORTA }),
  } });
  servidor.impressao.definirImpressora(criarImpressora(() => janela));
  await servidor.ouvir();
  acordado ??= powerSaveBlocker.start('prevent-app-suspension'); // se o computador dormir, os celulares param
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
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false } }); // minimizado, o som continua no ritmo certo; a tela é tratada como um site comum. "autoplay": o som de pedido novo toca sem ninguém tocar na tela antes
  const paginas = janela.webContents;
  // A janela só mostra o nosso programa: nada de abrir outros sites
  const soNosso = (evento) => { if (new URL(evento.url).origin !== (terminal ? terminal.origem() : ENDERECO)) evento.preventDefault(); };
  paginas.on('will-navigate', soNosso);
  paginas.on('will-redirect', soNosso);
  paginas.on('will-attach-webview', (evento) => evento.preventDefault());
  // Só a conversa do WhatsApp com um cliente sai daqui, e abre no navegador do Windows
  paginas.setWindowOpenHandler(({ url }) => { if (/^https:\/\/wa\.me\/(\d{10,15}(\?text=|$)|\?text=)/.test(url)) shell.openExternal(url).catch(() => {}); return { action: 'deny' }; });
  paginas.on('render-process-gone', () => { if (!saindo) janela.reload(); }); // se a tela travar, abre de novo
  if (!app.isPackaged) paginas.on('before-input-event', (_, tecla) => { if (tecla.type === 'keyDown' && tecla.key === 'F12') paginas.toggleDevTools(); });

  janela.once('ready-to-show', () => { janela.maximize(); janela.show(); });
  // Fechar no X só minimiza: os celulares dependem deste programa ligado
  janela.on('close', (evento) => { if (!saindo) { evento.preventDefault(); janela.minimize(); } });
  janela.on('session-end', () => { saindo = true; if (servidor) desligar(); }); // o Windows está desligando
}

// Chegou pedido e o programa está minimizado ou atrás de outra janela: aviso do Windows e ícone piscando.
// O som sai da tela (telas/campainha.js). Clicar no aviso abre o programa, que mostra o pedido.
let avisoPedido = null;
function avisarPedido(texto) {
  if (!janela || janela.isFocused()) return;
  janela.flashFrame(true); janela.once('focus', () => janela.flashFrame(false));
  if (!Notification.isSupported()) return;
  avisoPedido?.close();
  avisoPedido = new Notification({ title: 'Pedido novo', body: texto, icon: ICONE, silent: true });
  avisoPedido.on('click', mostrar); avisoPedido.show();
}

function mostrar() {
  if (!janela) return;
  if (janela.isMinimized()) janela.restore();
  janela.show(); janela.focus();
}

// ---------- Desligar (Windows desligando ou versão nova entrando) ----------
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

// Na primeira vez, liga o "Iniciar com o Windows". Depois vale o que a pessoa escolher no ícone.
function ligarComWindows() {
  const marca = path.join(app.getPath('userData'), 'inicia-com-windows');
  if (process.platform !== 'win32' || !app.isPackaged || fs.existsSync(marca)) return;
  app.setLoginItemSettings({ openAtLogin: true });
  fs.writeFileSync(marca, '1');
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
  if (terminal) itens.push({ label: 'Escolher outro computador principal', click: perguntarTroca });
  if (atualizacao.estado().pronta) itens.push({ label: 'Instalar a versão nova agora', click: instalarAgora });
  bandeja.setContextMenu(Menu.buildFromTemplate(itens));
}

async function instalarAgora() {
  mostrar();
  const { response } = await dialog.showMessageBox(janela, { type: 'question', title: NOME, noLink: true, message: 'Instalar a versão nova agora?',
    detail: terminal ? 'O programa fecha e abre de novo sozinho. Só este computador para.' : 'O programa fecha e abre de novo sozinho. Os celulares param por alguns minutos.', buttons: ['Instalar agora', 'Depois'], defaultId: 1, cancelId: 1 });
  if (response !== 0) return;
  instalarSemPerguntar();
}

// O programa fica sempre aberto, então a versão nova entra sozinha quando o restaurante está
// parado: caixa fechado, nenhuma conta aberta e ninguém mexendo há 10 minutos.
async function instalarSemPerguntar() {
  if (saindo || !atualizacao.estado().pronta) return;
  saindo = true;
  if (servidor) await desligar();
  atualizacao.instalarAgora();
}
setInterval(() => { try { if ((terminal || servidor?.parado(10)) && powerMonitor.getSystemIdleTime() > 600) instalarSemPerguntar(); } catch (e) { console.error('Atualização:', e.message); } }, 5 * 60_000).unref();
