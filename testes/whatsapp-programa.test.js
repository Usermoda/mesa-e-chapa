// A janela escondida do WhatsApp no programa de verdade (Electron), com uma página de mentira no lugar do WhatsApp Web.
// Confere a WA-JS entrando na página, o código, o envio, a resposta do cliente e a saída. NÃO prova que o WhatsApp real aceita.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { _electron } = require('playwright-core');

const windows = process.platform === 'win32', temXvfb = !windows && spawnSync('which', ['Xvfb']).status === 0;
let tela = null;
test.before(async () => {
  if (windows || process.env.DISPLAY || !temXvfb) return;
  tela = spawn('Xvfb', ['-displayfd', '3', '-screen', '0', '1280x800x24', '-nolisten', 'tcp'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe'] });
  process.env.DISPLAY = ':' + await new Promise((ok) => tela.stdio[3].once('data', (d) => ok(String(d).trim())));
});
test.after(() => tela?.kill());

// O WhatsApp de mentira: as mesmas funções que electron/whatsapp.js usa
const FALSO = `window.dentro = false; window.saiu = []; window.ouvintes = [];
  window.WPP = { isReady: true, on: (n, f) => ouvintes.push(f), conn: { isAuthenticated: () => dentro, isIdle: () => false, isMainReady: () => dentro, getAuthCode: async () => ({ fullCode: 'codigo-de-teste' }), getMyUserId: () => ({ user: '5551900000001' }), logout: async () => { dentro = false; document.title = 'saiu'; } },
    contact: { queryWidExists: async (n) => (n.startsWith('5551900000009') ? null : { wid: { _serialized: n } }), getPnLidEntry: async () => ({ phoneNumber: { _serialized: '5551900000000@c.us' } }) },
    chat: { sendTextMessage: async (...a) => { saiu.push(a); }, sendFileMessage: async (...a) => { saiu.push(a); } } }; 0`;

test('WhatsApp: abre escondido, põe a WA-JS, mostra o código, manda e sai', { skip: !windows && !process.env.DISPLAY && !temXvfb && 'sem tela neste computador' }, async (t) => {
  let navegador = ''; const site = http.createServer((req, res) => { navegador = req.headers['user-agent']; res.writeHead(200, { 'Content-Type': 'text/html', 'Content-Security-Policy': "default-src 'self'; script-src 'self'" }); res.end('<!doctype html><title>zap</title>'); });
  await new Promise((ok) => site.listen(0, '127.0.0.1', ok)); t.after(() => { site.closeAllConnections(); site.close(); });
  const endereco = `http://127.0.0.1:${site.address().port}/`, dados = fs.mkdtempSync(path.join(os.tmpdir(), 'mesa-zap-')), porta = 30000 + Math.floor(Math.random() * 2000) * 2, url = `http://localhost:${porta}`;
  t.after(() => { try { fs.rmSync(dados, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch { /* pasta temporária */ } });
  const programa = await _electron.launch({ executablePath: require('electron'), args: [path.join(__dirname, '..'), `--user-data-dir=${dados}`, ...(windows ? [] : ['--no-sandbox'])], env: { ...process.env, PORTA: String(porta), WHATSAPP_TESTE: endereco } });
  t.after(() => programa.close().catch(() => {})); const principal = await programa.firstWindow(); await principal.waitForURL(url + '/');
  let cookie = ''; const api = async (rota, corpo) => { const r = await fetch(url + '/api' + rota, { method: corpo ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', cookie }, body: corpo && JSON.stringify(corpo) }); cookie = r.headers.get('set-cookie')?.split(';')[0] || cookie; return r.json(); };
  const ate = async (f) => { for (let i = 0; i < 100; i++) { const r = await f().catch(() => null); if (r) return r; await new Promise((ok) => setTimeout(ok, 200)); } throw new Error('demorou: ' + f); };
  const naPagina = (js) => programa.evaluate(({ BrowserWindow }, [casa, codigo]) => { const j = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith(casa)); return j ? j.webContents.executeJavaScript(codigo) : null; }, [endereco, js]);
  await api('/instalar', { nome_restaurante: 'Lancheria Exemplo', qtd_mesas: 5, origem_rua: 'Rua do Centro', origem_numero: '10', senha: 'panela azul 11', exemplo: true });
  assert.equal((await api('/whatsapp')).situacao, 'desligado'); assert.equal(await naPagina('1'), null); // desligado não abre nada

  await api('/whatsapp/ligar', { ciente: true }); await ate(() => naPagina('typeof window.WPP?.chat?.sendTextMessage === "function"')); // a WA-JS de verdade entrou, mesmo com a página proibindo scripts de fora
  assert.equal((await naPagina('WPP.version')), require('../package.json').dependencies['@wppconnect/wa-js']);
  assert.deepEqual(await naPagina('[typeof window.require, typeof window.process, WPPConfig.disableGoogleAnalytics]'), ['undefined', 'undefined', true]); assert.match(navegador, /Chrome\/\d+/); assert.doesNotMatch(navegador, /Electron|chapa/i);
  assert.equal(await programa.evaluate(({ BrowserWindow }, casa) => BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith(casa)).isVisible(), endereco), false);

  await naPagina(FALSO); assert.match((await ate(async () => { const z = await api('/whatsapp'); return z.situacao === 'codigo' && z; })).qr, /^data:image\/png/);
  await naPagina('dentro = true'); await ate(async () => { const z = await api('/whatsapp'); return z.situacao === 'conectado' && z.numero === '5551900000001'; });
  assert.deepEqual(await api('/whatsapp/teste', { telefone: '51900000002', texto: 'Oi, {nome}', com_pdf: true }), { ok: true });
  const [para, arquivo, opcoes] = (await naPagina('saiu'))[0]; assert.equal(para, '5551900000002@c.us'); assert.match(Buffer.from(arquivo.split(',')[1], 'base64').toString('latin1'), /^%PDF/); assert.equal(opcoes.filename, 'Cardapio Lancheria Exemplo.pdf'); assert.match(opcoes.caption, /^Oi, Cliente\n\nPara não receber/);
  assert.match((await api('/whatsapp/teste', { telefone: '51900000009', texto: 'Oi' })).erro, /não tem WhatsApp/);

  // Só respostas curtas, dos outros, saem da página
  await naPagina(`Promise.all([['Não', false], ['Uma conversa comprida que ninguém precisa ler', false], ['parar', true]].map(([body, fromMe]) => ouvintes[0]({ body, type: 'chat', id: { fromMe }, from: '123@lid' }))).then(() => 0)`);
  assert.equal(await naPagina('ouvintes.length'), 1); assert.ok((await naPagina('JSON.stringify(mesaEChapa.lidas)')).match(/^\[(\{"telefone":"5551900000000","texto":"Não"\})?\]$/));

  assert.deepEqual(await api('/whatsapp/sair', {}), { ok: true }); assert.equal((await api('/whatsapp')).situacao, 'desligado'); assert.equal(await naPagina('1'), null);
});
