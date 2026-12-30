// =====================================================================
// WHATSAPP
// Abre o WhatsApp Web numa janela escondida, com a peça WA-JS do WPPConnect
// dentro dela. É o mesmo que deixar o WhatsApp Web aberto no computador: a
// pessoa lê o código uma vez, e a ligação fica guardada na pasta do programa.
//
// Este arquivo só conversa com o WhatsApp. Quem decide o que mandar, para
// quem e quando é servidor/whatsapp.js.
//
// NÃO é a ferramenta oficial da Meta. O WhatsApp pode mudar a página (e isto
// para até atualizarmos a WA-JS) ou bloquear o número.
// =====================================================================
const { app, BrowserWindow, session } = require('electron');
const fs = require('node:fs');

// Para testar sem o WhatsApp de verdade, só no computador do programador
const PAGINA = (!app.isPackaged && process.env.WHATSAPP_TESTE) || 'https://web.whatsapp.com/';
const OLHAR = 3000; // de quanto em quanto tempo vê a situação
const DEMORA = 120_000; // sem código e sem entrar por este tempo: abre a página de novo

// ---------- O que roda dentro da página ----------
const PREPARAR = `(() => {
  if (window.mesaEChapa) return; window.mesaEChapa = { lidas: [] };
  // Só respostas curtas saem da página: servem para reconhecer quem respondeu NÃO. O resto da conversa não é lido.
  WPP.on('chat.new_message', async (m) => { try {
    const texto = String(m.body || '').trim(); if (m.id?.fromMe || m.type !== 'chat' || !texto || texto.length > 20) return;
    let de = String(m.from?._serialized || m.from); if (de.endsWith('@lid')) { const c = await WPP.contact.getPnLidEntry(de); de = c?.phoneNumber?._serialized || ''; }
    if (/^\\d+@c\\.us$/.test(de)) window.mesaEChapa.lidas.push({ telefone: de.split('@')[0], texto });
  } catch { /* uma mensagem estranha não atrapalha as outras */ } });
})()`;
const VER = `(async () => {
  if (!window.WPP) return { falta: true };
  if (!WPP.isReady) return {};
  const dentro = WPP.conn.isAuthenticated();
  if (!dentro) { if (WPP.conn.isIdle()) await WPP.conn.refreshQR(); return { codigo: (await WPP.conn.getAuthCode())?.fullCode || '' }; }
  return { dentro, pronto: WPP.conn.isMainReady(), numero: String(WPP.conn.getMyUserId()?.user || ''), lidas: window.mesaEChapa ? window.mesaEChapa.lidas.splice(0) : [] };
})()`;
const mandar = (d) => `(async (d) => {
  const quem = await WPP.contact.queryWidExists(d.telefone + '@c.us'); if (!quem) return { semWhatsApp: true };
  const para = quem.wid._serialized || String(quem.wid);
  if (d.pdf) await WPP.chat.sendFileMessage(para, 'data:application/pdf;base64,' + d.pdf, { type: 'document', filename: d.arquivo, mimetype: 'application/pdf', caption: d.texto });
  else await WPP.chat.sendTextMessage(para, d.texto);
  return { ok: true };
})(${JSON.stringify(d)})`;

function criarWhatsApp() {
  let janela = null, relogio = null, olhando = false, aberta = 0, mudou = () => {}, aoLer = () => {};
  let estado = { situacao: 'desligado', codigo: '', numero: '' };
  const por = (novo) => { const antes = JSON.stringify(estado); estado = { situacao: 'desligado', codigo: '', numero: '', ...novo }; if (JSON.stringify(estado) !== antes) mudou(); };
  const sessao = () => session.fromPartition('persist:whatsapp'); // separada das telas, guardada no computador
  // Se a página travar, a resposta nunca chega: por isso o limite
  const rodar = (codigo, limite = 20_000) => { let t; return Promise.race([janela.webContents.executeJavaScript(codigo), new Promise((_, falhou) => { t = setTimeout(() => falhou(new Error('O WhatsApp não respondeu.')), limite); })]).finally(() => clearTimeout(t)); };

  async function olhar() {
    if (olhando || !janela || janela.webContents.isLoading()) return;
    olhando = true; const minha = janela;
    try {
      let r = await rodar(VER);
      if (r.falta) {
        await rodar("window.WPPConfig = { deviceName: 'Mesa e Chapa', disableGoogleAnalytics: true, poweredBy: null, linkPreviewApiServers: null }; 0");
        await rodar(fs.readFileSync(require.resolve('@wppconnect/wa-js'), 'utf8') + '\n;0'); r = {};
      }
      if (minha !== janela) return; // desligaram enquanto a página respondia
      if (r.pronto) { await rodar(PREPARAR); por({ situacao: 'conectado', numero: r.numero }); }
      else if (r.codigo || r.dentro) por(r.codigo ? { situacao: 'codigo', codigo: r.codigo } : { situacao: 'abrindo' });
      else if (Date.now() - aberta > DEMORA) { por({ situacao: 'parado' }); abrir(); } // a página pode ter mudado, ou veio pela metade
      else if (estado.situacao !== 'parado') por({ situacao: 'abrindo' });
      for (const m of r.lidas || []) aoLer(m);
    } catch (e) { if (minha === janela) { console.error('WhatsApp:', e.message); por({ situacao: 'parado' }); } } finally { olhando = false; }
  }

  function ligar() {
    if (janela) return;
    por({ situacao: 'abrindo' });
    const s = sessao();
    s.setPermissionRequestHandler((_, __, responder) => responder(false)); s.setPermissionCheckHandler(() => false);
    s.on('will-download', recusar);
    // backgroundThrottling false: sem isso o WhatsApp acha que a página está escondida e não mostra o código
    janela = new BrowserWindow({ show: false, width: 1100, height: 760, webPreferences: { session: s, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
    const p = janela.webContents, casa = new URL(PAGINA).origin;
    p.setUserAgent(p.getUserAgent().replace(/ (?:Electron|mesa-e-chapa|Mesa e Chapa|MesaeChapa)\/\S+/gi, '')); // o WhatsApp Web só abre em navegador que ele conhece, e este é um Chromium
    p.setAudioMuted(true); p.setWindowOpenHandler(() => ({ action: 'deny' }));
    const soCasa = (e) => { if (new URL(e.url).origin !== casa) e.preventDefault(); }; p.on('will-navigate', soCasa); p.on('will-redirect', soCasa);
    p.on('render-process-gone', () => { por({ situacao: 'parado' }); setTimeout(abrir, 10_000).unref(); });
    p.on('did-fail-load', (_, codigo, __, ___, principal) => { if (!principal || codigo === -3) return; por({ situacao: 'sem_internet' }); setTimeout(abrir, 30_000).unref(); });
    abrir(); relogio = setInterval(olhar, OLHAR); relogio.unref();
  }
  const recusar = (e) => e.preventDefault();
  const abrir = () => { aberta = Date.now(); janela?.loadURL(PAGINA).catch(() => {}); }; // o erro já chega em did-fail-load

  function parar() { clearInterval(relogio); sessao().off('will-download', recusar); const j = janela; janela = null; if (j && !j.isDestroyed()) j.destroy(); por({ situacao: 'desligado' }); }

  return {
    estado: () => estado, ligar, parar,
    ouvir: (f) => { mudou = f.mudou; aoLer = f.leu; },
    // Sai da conta: some da lista de aparelhos conectados do celular, e a ligação guardada é apagada
    async sair() { if (estado.situacao === 'conectado') await rodar('WPP.conn.logout()').catch((e) => console.error('Sair do WhatsApp:', e.message)); parar(); await sessao().clearStorageData(); },
    async enviar({ telefone, texto, pdf, arquivo }) {
      if (estado.situacao !== 'conectado') throw Object.assign(new Error('O WhatsApp não está conectado.'), { desconectado: true });
      const r = await rodar(mandar({ telefone, texto, arquivo, pdf: pdf ? pdf.toString('base64') : '' }), 90_000);
      if (r.semWhatsApp) throw Object.assign(new Error('Este número não tem WhatsApp.'), { semWhatsApp: true });
    },
  };
}

module.exports = { criarWhatsApp };
