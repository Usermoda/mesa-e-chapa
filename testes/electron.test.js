// Abre o programa de verdade (Electron), com dados numa pasta temporária.
// No Linux precisa de uma tela; sem ela usamos o Xvfb (tela de mentira).
// Se nenhum dos dois existir, o teste é pulado.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { _electron } = require('playwright-core');

const RAIZ = path.join(__dirname, '..');
const windows = process.platform === 'win32';
const temXvfb = !windows && spawnSync('which', ['Xvfb']).status === 0;
const semTela = !windows && !process.env.DISPLAY && !temXvfb && 'sem tela neste computador';

let tela = null;
test.before(async () => {
  if (windows || process.env.DISPLAY || !temXvfb) return;
  tela = spawn('Xvfb', ['-displayfd', '3', '-screen', '0', '1280x800x24', '-nolisten', 'tcp'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe'] });
  process.env.DISPLAY = ':' + await new Promise((ok) => tela.stdio[3].once('data', (d) => ok(String(d).trim())));
});
test.after(() => tela?.kill());

// O programa usa a porta e a seguinte (cardápio online). Sorteamos o par numa faixa baixa, longe das portas que o
// sistema distribui sozinho: no Windows, a seguinte ia para o depurador do próprio Electron.
const livre = (porta) => new Promise((ok) => { const s = net.createServer().once('error', () => ok(false)).listen(porta, '0.0.0.0', () => s.close(() => ok(true))); });
const portaLivre = async () => { for (;;) { const p = 20000 + Math.floor(Math.random() * 10000); if (await livre(p) && await livre(p + 1)) return p; } };
const argumentos = (dados) => [RAIZ, `--user-data-dir=${dados}`, ...(windows ? [] : ['--no-sandbox'])];
const pastaNova = (t) => { const p = fs.mkdtempSync(path.join(os.tmpdir(), 'mesa-')); t.after(() => { try { fs.rmSync(p, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch { /* sobra só uma pasta temporária */ } }); return p; };

test('abre, protege a janela, responde e avisa quando a impressora não existe', { skip: semTela }, async (t) => {
  const dados = pastaNova(t), porta = await portaLivre(), url = `http://localhost:${porta}`;
  const programa = await _electron.launch({ executablePath: require('electron'), args: argumentos(dados), env: { ...process.env, PORTA: String(porta) } });
  t.after(() => programa.close().catch(() => {}));
  const pagina = await programa.firstWindow();
  await pagina.waitForURL(url + '/');

  // O servidor responde e os dados ficam na pasta certa
  const inicio = await (await fetch(url + '/api/inicio')).json();
  assert.equal(inicio.configurado, false);
  assert.equal(inicio.versao, require('../package.json').version);
  assert.ok(fs.existsSync(path.join(dados, 'restaurante.db')));

  // A tela não alcança o computador nem abre outros sites
  assert.deepEqual(await pagina.evaluate(() => [typeof window.require, typeof window.process]), ['undefined', 'undefined']);
  assert.equal(await pagina.evaluate(() => window.open('https://example.com')), null);
  await pagina.evaluate(() => { location.href = 'https://example.com'; });
  await pagina.waitForTimeout(300);
  assert.equal(pagina.url(), url + '/');
  assert.equal(await pagina.evaluate(async () => (await navigator.permissions.query({ name: 'geolocation' })).state), 'denied');

  // Instala com uma impressora que não existe e manda um teste
  let cookie = '';
  const api = async (metodo, rota, corpo) => {
    const r = await fetch(url + '/api' + rota, { method: metodo, headers: { 'Content-Type': 'application/json', cookie }, body: corpo && JSON.stringify(corpo) });
    cookie = r.headers.get('set-cookie')?.split(';')[0] || cookie;
    return r.json();
  };
  await api('POST', '/instalar', { nome_restaurante: 'Lancheria Exemplo', qtd_mesas: 5, origem_rua: 'Rua do Centro', origem_numero: '10', senha: 'panela azul 11', impressora_caixa: 'Não Existe', impressora_cozinha: 'Não Existe', exemplo: true });
  await api('POST', '/impressoes/teste', { impressora: 'Não Existe', largura: 80 });
  let papel;
  for (let i = 0; i < 50 && (!papel || papel.status === 'pendente'); i++) { await new Promise((ok) => setTimeout(ok, 200)); papel = (await api('GET', '/impressoes')).lista[0]; }
  assert.equal(papel.status, 'erro');
  assert.match(papel.erro, /Não achei a impressora "Não Existe"/);

  // Cardápio em PDF: tem o que está disponível, sem o que falta, no formato do celular, e a foto vira JPEG
  const { produtos } = await api('GET', '/cardapio'), doNome = (n) => produtos.find((x) => x.nome === n).id;
  await api('POST', `/cadastro/produtos/${doNome('Pudim')}`, { disponivel: false });
  const foto = 'data:image/webp;base64,' + await pagina.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 600; const d = c.getContext('2d'); for (let i = 0; i < 600; i += 3) { d.fillStyle = `hsl(${i},80%,50%)`; d.fillRect(i, 0, 3, 600); } return c.toDataURL('image/webp').split(',')[1]; });
  await api('POST', `/produtos/${doNome('X-Burger')}/foto`, { imagem: foto });
  const baixou = await fetch(url + '/api/cardapio-online/pdf', { headers: { cookie } }), pdf = Buffer.from(await baixou.arrayBuffer()), cru = pdf.toString('latin1');
  assert.equal(baixou.headers.get('content-type'), 'application/pdf'); assert.match(cru, /^%PDF/); assert.match(cru, /\/MediaBox \[0 0 30[56][.\d]* 54[45]/); assert.match(cru, /DCTDecode/);
  if (process.env.CAPTURAS) fs.writeFileSync(path.join(process.env.CAPTURAS, 'cardapio.pdf'), pdf);

  // Rodando sem instalar, a atualização explica em vez de falhar
  assert.match((await api('GET', '/atualizacao')).texto, /programa instalado/);

  // Fechar pelo X só minimiza: não pergunta nada, a janela continua existindo e o servidor responde
  const depois = await programa.evaluate(async ({ BrowserWindow, dialog }) => {
    let perguntou = false; dialog.showMessageBox = async () => { perguntou = true; return { response: 0 }; };
    const j = BrowserWindow.getAllWindows()[0]; let minimizou = false; const minimizar = j.minimize.bind(j); j.minimize = () => { minimizou = true; minimizar(); };
    j.close(); await new Promise((ok) => setTimeout(ok, 300));
    return { perguntou, minimizou, janelas: BrowserWindow.getAllWindows().includes(j) };
  });
  assert.deepEqual(depois, { perguntou: false, minimizou: true, janelas: true });
  assert.equal((await fetch(url + '/api/inicio')).status, 200);

  // Minimizado, um pedido do cardápio online toca o som de verdade, sem ninguém clicar antes, e pede a atenção no Windows
  const semana = JSON.stringify(Array.from({ length: 7 }, () => [['00:00', '00:00']])); await api('POST', '/ajustes', { online_horarios: semana, online_ligado: '1' });
  await pagina.context().addCookies([{ name: cookie.split('=')[0], value: cookie.split('=').slice(1).join('='), url }]); await pagina.goto(url);
  await pagina.getByRole('button', { name: /Entregas/ }).first().waitFor();
  assert.equal(await pagina.evaluate(async () => { window.toques = 0; window.addEventListener('campainha', () => window.toques++); return (await import('/campainha.js')).tocar(); }), true);
  await programa.evaluate(({ BrowserWindow }) => { const j = BrowserWindow.getAllWindows()[0]; globalThis.piscou = 0; j.isFocused = () => false; const piscar = j.flashFrame.bind(j); j.flashFrame = (sim) => { if (sim) globalThis.piscou++; piscar(sim); }; j.minimize(); });
  const cliente = `http://localhost:${porta + 1}/api`, loja = await (await fetch(cliente + '/loja')).json(), lanche = loja.produtos.find((x) => x.nome === 'X-Burger');
  const pediu = await fetch(cliente + '/pedidos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chave: 'teste-programa-1', tipo: 'retirada', nome: 'Cliente Exemplo', telefone: '(51) 90000-0000', forma_id: loja.formas[0].id, troco_para: 0, recado: '', itens: [{ produto_id: lanche.id, qtd: 1, opcoes: [], obs: '' }], total: lanche.preco }) });
  assert.equal(pediu.status, 200, await pediu.text());
  await pagina.getByRole('alert', { name: 'Pedido novo' }).waitFor(); await pagina.waitForFunction(() => window.toques >= 3, null, { timeout: 15000 }); // o primeiro foi o teste; depois repete a cada 6 segundos
  assert.equal(await programa.evaluate(() => globalThis.piscou), 1);

  // Quando o Windows desliga o programa, o servidor fecha direito
  const terminou = new Promise((ok) => programa.process().once('exit', ok));
  await programa.evaluate(({ app }) => { setTimeout(() => app.quit(), 50); }).catch(() => {});
  assert.equal(await terminou, 0);
  await assert.rejects(fetch(url + '/api/inicio'));
});

test('terminal: abre as telas do principal, espera quando ele some e volta sozinho', { skip: semTela }, async (t) => {
  const { criarServidor } = require('../servidor/servidor'), portaPrincipal = await portaLivre();
  const ligar = async (arquivoBanco) => { const s = criarServidor({ arquivoBanco, porta: portaPrincipal }); s.impressao.definirImpressora(async () => {}); await s.ouvir(); return s; };
  const dadosPrincipal = path.join(pastaNova(t), 'restaurante.db'); let principal = await ligar(dadosPrincipal); t.after(() => principal?.fechar());
  await fetch(`http://localhost:${portaPrincipal}/api/instalar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nome_restaurante: 'Lancheria Exemplo', qtd_mesas: 5, origem_rua: 'Rua do Centro', origem_numero: '10', senha: 'panela azul 11', exemplo: true }) });

  const dados = pastaNova(t), porta = await portaLivre(), url = `http://localhost:${porta}`;
  const programa = await _electron.launch({ executablePath: require('electron'), args: argumentos(dados), env: { ...process.env, PORTA: String(porta) } }); t.after(() => programa.close().catch(() => {}));
  const pagina = await programa.firstWindow(); await pagina.waitForURL(url + '/');
  await pagina.getByRole('button', { name: /^É um terminal/ }).click(); await pagina.getByLabel('Ou digite o endereço').fill(`127.0.0.1:${portaPrincipal}`); await pagina.getByRole('button', { name: 'Usar como terminal' }).click();
  await pagina.waitForURL(`http://127.0.0.1:${portaPrincipal}/`); await pagina.getByRole('heading', { name: 'Entrar' }).waitFor();
  assert.equal(await pagina.evaluate(() => localStorage.getItem('uso-computador')), 'retaguarda');
  await assert.rejects(fetch(url + '/api/inicio'), 'o terminal não fica com um servidor ligado');
  assert.equal(JSON.parse(fs.readFileSync(path.join(dados, 'terminal.json'))).endereco, `http://127.0.0.1:${portaPrincipal}`);

  // O principal desligou: explica e, quando ele volta, abre sozinho
  await principal.fechar(); principal = null; await pagina.getByRole('heading', { name: 'Não achei o computador principal' }).waitFor({ timeout: 60_000 });
  principal = await ligar(dadosPrincipal); await pagina.getByRole('heading', { name: 'Entrar' }).waitFor({ timeout: 30_000 });
  // Escolher outro principal volta para a primeira tela
  await principal.fechar(); principal = null; await pagina.getByRole('link', { name: 'Escolher outro computador principal' }).click({ timeout: 60_000 });
  await pagina.waitForURL(url + '/'); await pagina.getByRole('heading', { name: 'O que é este computador?' }).waitFor(); assert.equal(fs.existsSync(path.join(dados, 'terminal.json')), false);
});

test('porta ocupada: explica e não abre', { skip: semTela }, async (t) => {
  const ocupa = net.createServer(); await new Promise((ok) => ocupa.listen(0, '0.0.0.0', ok));
  t.after(() => ocupa.close());
  const p = spawn(require('electron'), argumentos(pastaNova(t)), { env: { ...process.env, PORTA: String(ocupa.address().port) } });
  t.after(() => p.kill());
  let saida = '';
  await new Promise((ok, falhou) => {
    // Sem este limite, um travamento aqui só aparecia como "o arquivo passou do tempo", sem dizer onde
    setTimeout(() => falhou(new Error(`Não avisou em 15 segundos. Saída: ${saida || 'nada'}`)), 15_000).unref();
    p.stderr.on('data', (d) => { saida += d; if (/Não abriu/.test(saida)) ok(); });
    p.once('exit', () => falhou(new Error('Fechou sem avisar: ' + saida)));
  });
  assert.match(saida, /EADDRINUSE/);
  await new Promise((ok) => { p.removeAllListeners('exit'); p.once('exit', ok); p.kill(); }); // o Windows só apaga a pasta com o programa fechado
});

// Estes só fazem sentido no Windows (o GitHub roda num Windows de verdade)
test('Windows: gaveta com impressora inexistente falha com o motivo', { skip: !windows && 'só no Windows' }, async (t) => {
  const saida = spawnSync(require('electron'), ['-e', "require('./electron/impressora').abrirGaveta('Nao Existe').then(()=>console.log('abriu'),(e)=>console.log(e.message))"],
    { cwd: RAIZ, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8' });
  t.diagnostic(saida.stdout + saida.stderr);
  assert.match(saida.stdout, /OpenPrinter/); // chegou até o Windows: o comando está certo
});

test('regra do firewall: só a nossa porta, só rede privada, e nada além de números', () => {
  const { comandoRegra } = require('../electron/firewall');
  assert.match(comandoRegra(8090), /-Protocol TCP -LocalPort 8090,8091 -Profile Private$/);
  for (const ruim of ['8090', '8090; calc', 0, 70_000, NaN]) assert.throws(() => comandoRegra(ruim), /Porta inválida/);
});
