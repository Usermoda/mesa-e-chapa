// Usuário e senha, tentativas erradas, atualização de quem já usa e acesso pela internet (túnel)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { abrir, SENHAS } = require('./apoio');
const { criarServidor } = require('../servidor/servidor');
const { MIGRACOES } = require('../servidor/banco');
const A = require('../servidor/acesso');

const NUVEM = { host: 'pedidos.exemplo.com.br', 'cf-connecting-ip': '203.0.113.9', 'cf-ray': 'abc-GRU' }; // o que o túnel manda
// Pedido "cru", para poder trocar os cabeçalhos. Devolve { s: status, j: resposta, cookie }
const pedir = (url, metodo, rota, corpo, cabecalhos = {}) => new Promise((ok, falhou) => {
  const r = http.request(url + rota, { method: metodo, headers: { 'Content-Type': 'application/json', ...cabecalhos } }, (x) => { let t = ''; x.on('data', (d) => { t += d; }); x.on('end', () => { let j; try { j = JSON.parse(t); } catch { j = t; } ok({ s: x.statusCode, j, cookie: x.headers['set-cookie']?.[0] || '' }); }); });
  r.on('error', falhou); r.end(corpo ? JSON.stringify(corpo) : undefined);
});
const entrar = (a, usuario, senha, cab) => pedir(a.url, 'POST', '/api/entrar', { usuario, senha }, cab);
const pinAntigo = (pin) => { const sal = crypto.randomBytes(16); return sal.toString('hex') + ':' + crypto.scryptSync(pin, sal, 32).toString('hex'); };

test('hash: não guarda a senha, muda a cada vez e confere o formato antigo', async () => {
  const h = await A.hashSenha('panela azul 1'); assert.ok(h.startsWith('scrypt$15$8$3$') && !h.includes('panela')); assert.notEqual(h, await A.hashSenha('panela azul 1'));
  assert.equal(await A.conferirSenha('panela azul 1', h), true); assert.equal(await A.conferirSenha('panela azul 2', h), false);
  assert.equal(await A.conferirSenha('1234', pinAntigo('1234')), true); assert.equal(await A.conferirSenha('1235', pinAntigo('1234')), false); assert.equal(await A.conferirSenha('x', 'z'), false);
});

test('regras de usuário, senha e endereço online', () => {
  assert.equal(A.paraUsuario('  João  Silva '), 'joao.silva'); assert.equal(A.regraUsuario('Zé'), 'ze'); assert.throws(() => A.regraUsuario('12'));
  const usados = new Set(['ana', 'ana2']); assert.equal(A.usuarioLivre('Ana', (u) => usados.has(u)), 'ana3'); assert.ok(A.usuarioLivre('李', () => false).length >= 2);
  for (const ruim of ['curta1', 'semnumeros', '12345678', 'senha1234', 'Admin@2026', 'beto2026', 'a1'.repeat(40), undefined]) assert.throws(() => A.regraSenha(ruim, 'beto'), undefined, String(ruim));
  A.regraSenha('panela azul 7', 'beto');
  assert.equal(A.enderecoOnline(' Pedidos.Exemplo.com.br/ '), 'https://pedidos.exemplo.com.br');
  for (const ruim of ['', 'http://pedidos.exemplo.com', 'https://192.168.0.1', 'https://localhost', 'https://a.com:81', 'https://a.com/x', 'https://u@a.com', 'https://caixa.local']) assert.throws(() => A.enderecoOnline(ruim), undefined, ruim);
});

test('limite: 5 erros esperam 1 minuto, e a espera dobra', () => {
  let t = 1e12; const l = A.criarLimite(() => t), k = [['x', 5, 60]]; const errar = () => { for (let i = 0; i < 5; i++) { l.conferir(k); l.errou(k); } };
  errar(); assert.throws(() => l.conferir(k), /1 minuto\./); t += 60_000; errar(); assert.throws(() => l.conferir(k), /2 minutos/); t += 120_000; l.conferir(k); l.acertou(k); errar(); assert.throws(() => l.conferir(k), /1 minuto\./);
});

test('quem já usava a 0.4 entra com a senha antiga e cria o acesso novo', async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'acesso-')), arq = path.join(pasta, 'restaurante.db'), d = new DatabaseSync(arq);
  const antes = MIGRACOES.findIndex((m) => typeof m === 'function'); for (const m of MIGRACOES.slice(0, antes)) d.exec(m);
  d.exec(`PRAGMA user_version = ${antes}; INSERT INTO config VALUES ('configurado', '1')`);
  const por = d.prepare('INSERT INTO funcionarios (nome, papel, pin_hash, trocar_pin, ativo) VALUES (?,?,?,?,?)');
  por.run('Dona Exemplo', 'admin', pinAntigo('1234'), 0, 1); por.run('João', 'garcom', pinAntigo('2222'), 0, 1); por.run('joao', 'garcom', pinAntigo('3333'), 0, 1); por.run('João', 'garcom', pinAntigo('9'), 0, 0);
  const token = 'sessao-antiga'; d.prepare('INSERT INTO sessoes VALUES (?, 1, ?)').run(crypto.createHash('sha256').update(token).digest('hex'), new Date().toISOString().slice(0, 19).replace('T', ' ')); d.close();
  const s = criarServidor({ arquivoBanco: arq, porta: 0 }), a = { url: `http://localhost:${await s.ouvir()}` };
  assert.deepEqual(s.banco.todos('SELECT usuario FROM funcionarios ORDER BY id').map((x) => x.usuario), ['dona.exemplo', 'joao', 'joao2', '']);
  // Quem estava dentro continua dentro, e só falta criar o acesso
  const eu = (await pedir(a.url, 'GET', '/api/inicio', null, { cookie: 'sessao=' + token })).j.eu; assert.deepEqual([eu.usuario, eu.trocar_pin], ['dona.exemplo', 1]);
  // Quem estava fora digita o nome e a senha antiga
  const r = await entrar(a, 'Dona Exemplo', '1234'); assert.equal(r.s, 200); const cab = { cookie: r.cookie.split(';')[0] };
  assert.equal((await pedir(a.url, 'GET', '/api/ajustes', null, cab)).s, 511);
  assert.equal((await pedir(a.url, 'POST', '/api/minha-senha', { pin: '4444' }, cab)).j.erro, 'O programa foi atualizado. Feche esta tela e abra de novo.'); // tela antiga ainda aberta
  assert.equal((await pedir(a.url, 'POST', '/api/minha-senha', { usuario: 'dona', senha: 'panela azul 1' }, cab)).s, 200);
  assert.equal((await entrar(a, 'dona', '1234')).s, 401); assert.equal((await entrar(a, 'dona', 'panela azul 1')).s, 200);
  await s.fechar(); fs.rmSync(pasta, { recursive: true, force: true });
});

test('trocar a senha pede a atual e derruba os outros aparelhos', async () => {
  const a = await abrir({ papel: null, movimento: false });
  const um = { cookie: (await entrar(a, 'garcom', SENHAS.garcom)).cookie.split(';')[0] }, dois = { cookie: (await entrar(a, 'garcom', SENHAS.garcom)).cookie.split(';')[0] };
  const trocar = (corpo) => pedir(a.url, 'POST', '/api/minha-senha', corpo, um);
  assert.equal((await trocar({ senha: 'panela nova 1' })).j.erro, 'A senha atual está errada.'); assert.equal((await trocar({ senha: SENHAS.garcom, atual: SENHAS.garcom })).s, 400);
  assert.equal((await trocar({ usuario: 'Vendedor', senha: 'panela nova 1', atual: SENHAS.garcom })).s, 409);
  assert.equal((await trocar({ senha: 'panela nova 1', atual: SENHAS.garcom })).s, 200); assert.equal((await pedir(a.url, 'GET', '/api/mesas', null, dois)).s, 401);
  // Nem o Admin recebe o hash
  assert.ok(!JSON.stringify(await a.admin('GET', '/ajustes')).includes('scrypt$')); assert.equal((await pedir(a.url, 'GET', '/api/inicio')).j.usuarios.length, 0);
  await a.fechar();
});

test('internet: desligada não abre; ligada exige senha criada e não trava o restaurante', async () => {
  let resposta = 'outra'; let a;
  const buscarOnline = async (u) => { assert.equal(u, 'https://pedidos.exemplo.com.br/api/prova'); return new Response(JSON.stringify(resposta === 'certa' ? (await pedir(a.url, 'GET', '/api/prova', null, NUVEM)).j : { prova: 'x' })); };
  a = await abrir({ papel: null, movimento: false, sistema: { buscarOnline } });
  for (const r of ['/', '/api/inicio', '/base.js']) assert.equal((await pedir(a.url, 'GET', r, null, NUVEM)).s, 403, r);
  await assert.rejects(a.admin('POST', '/online', { endereco: 'pedidos.exemplo.com.br' }), /ainda não chega/); assert.equal((await a.admin('GET', '/celulares')).online, '');
  resposta = 'certa'; await a.admin('POST', '/online', { endereco: 'pedidos.exemplo.com.br' });
  const c = await a.admin('GET', '/celulares'); assert.equal(c.online, 'https://pedidos.exemplo.com.br'); assert.match(c.qr_online, /^data:image/); assert.ok(Array.isArray(c.enderecos));
  // O túnel roda neste computador, mas o que vem por ele não vale como "computador principal"
  const i = (await pedir(a.url, 'GET', '/api/inicio', null, NUVEM)).j; assert.deepEqual([i.local, i.internet], [false, true]);
  assert.equal((await pedir(a.url, 'GET', '/api/inicio', null, { ...NUVEM, host: 'localhost:8090' })).j.local, false);
  const certo = await entrar(a, 'admin', SENHAS.admin, NUVEM); assert.equal(certo.s, 200); assert.match(certo.cookie, /; Secure/); assert.doesNotMatch((await entrar(a, 'admin', SENHAS.admin)).cookie, /Secure/);
  assert.equal((await pedir(a.url, 'DELETE', '/api/online', null, { ...NUVEM, cookie: certo.cookie.split(';')[0] })).s, 400);
  // Senha provisória só vale no Wi-Fi, e a resposta é igual à de senha errada
  const p = await a.admin('POST', '/usuarios', { nome: 'Moto', papel: 'motoboy' }), fora = await entrar(a, 'moto', p.senha, NUVEM), errada = await entrar(a, 'ninguem', 'x', NUVEM);
  assert.deepEqual([fora.s, fora.j], [errada.s, errada.j]); assert.equal(fora.s, 401); assert.equal((await entrar(a, 'moto', p.senha)).s, 200);
  // Várias tentativas juntas também esbarram no limite, e quem está no restaurante continua entrando
  const muitas = await Promise.all(Array.from({ length: 8 }, () => entrar(a, 'garcom', 'errada', NUVEM))); assert.deepEqual(muitas.map((x) => x.s).sort(), [401, 401, 401, 401, 401, 429, 429, 429]);
  assert.equal((await entrar(a, 'garcom', SENHAS.garcom, NUVEM)).s, 429); assert.equal((await entrar(a, 'garcom', SENHAS.garcom)).s, 200);
  await a.admin('DELETE', '/online'); assert.equal((await pedir(a.url, 'GET', '/', null, NUVEM)).s, 403); await a.fechar();
});

test('tela: ligar e desligar o uso pela internet', async (t) => {
  let a; a = await abrir({ largura: 1280, altura: 900, sistema: { buscarOnline: async () => new Response(JSON.stringify((await pedir(a.url, 'GET', '/api/prova')).j)) } }); t.after(a.fechar);
  const p = a.pagina; p.setDefaultTimeout(8000); const foto = (n) => process.env.FOTOS && p.screenshot({ path: `${process.env.FOTOS}/v5-${n}.png` });
  await p.locator('.casca').waitFor(); await p.evaluate(() => { location.hash = 'ajustes/celulares'; });
  await p.getByLabel('Endereço do túnel').fill('http://errado'); await p.getByRole('button', { name: 'Testar e ligar' }).click(); await p.getByText('Endereço inválido').waitFor(); await foto('internet-desligada');
  await p.getByLabel('Endereço do túnel').fill('https://pedidos.exemplo.com.br'); await p.getByRole('button', { name: 'Testar e ligar' }).click(); await p.getByAltText('Código para abrir pela internet').waitFor(); await p.locator('.recado').waitFor({ state: 'detached' }); await foto('internet-ligada');
  for (const [width, height] of [[360, 640], [911, 460]]) { await p.setViewportSize({ width, height }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.cartao')].every((c) => c.scrollWidth <= c.clientWidth + 1))); await foto('internet-' + width); }
  await p.getByRole('button', { name: 'Desligar', exact: true }).click(); await p.locator('dialog').getByRole('button', { name: 'Desligar', exact: true }).click(); await p.getByLabel('Endereço do túnel').waitFor(); assert.deepEqual(a.erros, []);
});
