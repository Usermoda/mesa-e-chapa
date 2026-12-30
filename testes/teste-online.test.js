// O comando "npm run online": liga com dados inventados, como faz no GitHub Codespaces
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');
const path = require('node:path');
const { promisify } = require('node:util');
const { spawn } = require('node:child_process');
const rodar = promisify(require('node:child_process').execFile);

const COMANDO = path.join(__dirname, '..', 'build', 'teste-online.js');
const livre = (p) => new Promise((ok) => { const s = net.createServer().once('error', () => ok(false)).listen(p, () => s.close(() => ok(true))); });

test('liga com senhas sorteadas, guarda os dados e só o cardápio atende sem entrar', async () => {
  let porta = 18090; while (!(await livre(porta)) || !(await livre(porta + 1))) porta += 2;
  const pasta = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'online-')), 'teste');
  const ligar = async (nome, ...mais) => (await rodar(process.execPath, ['--no-warnings', COMANDO, ...mais], { env: { ...process.env, PORTA: String(porta), PASTA_TESTE: pasta, CODESPACE_NAME: nome } })).stdout;
  let nuvem = {}; // cabeçalho que a nuvem coloca no que vem da internet
  const pedir = async (p, rota, corpo, cookie = '') => { const r = await fetch(`http://localhost:${p}/api${rota}`, { method: corpo ? 'POST' : 'GET', headers: { ...nuvem, cookie, ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, body: corpo && JSON.stringify(corpo) }); return { status: r.status, dados: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0] }; };
  const senhas = () => JSON.parse(fs.readFileSync(path.join(pasta, 'acessos.json'), 'utf8'));
  const processo = () => Number(fs.readFileSync(path.join(pasta, 'processo.txt'), 'utf8'));
  try {
    await ligar(''); const s = senhas();
    nuvem = { 'x-forwarded-for': '203.0.113.9' }; assert.equal((await pedir(porta, '/entrar', { usuario: 'admin', senha: s.admin })).status, 403); nuvem = {}; // fora da nuvem, o uso pela internet fica desligado
    for (const [u, senha] of Object.entries(s)) {
      const r = await fetch(`http://localhost:${porta}/api/entrar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: u, senha }) });
      assert.equal(r.status, 200, u); assert.equal((await r.json()).trocar_pin, 0, u);
    }
    // Um pedido do cliente
    const { produtos, bairros, formas, aberto } = (await pedir(porta + 1, '/loja')).dados; assert.equal(aberto, true);
    const p = produtos.find((x) => x.nome === 'X-Salada'), b = bairros[0];
    const novo = await pedir(porta + 1, '/pedidos', { chave: 'teste-online-1', tipo: 'entrega', nome: 'Ana Exemplo', telefone: '51900000010', endereco: { rua: 'Rua das Flores', numero: '45', bairro_id: b.id, complemento: '', referencia: '' }, forma_id: formas[0].id, troco_para: 0, recado: '', itens: [{ produto_id: p.id, qtd: 1, opcoes: [], obs: '' }], total: p.preco + b.taxa });
    assert.equal(novo.status, 200, JSON.stringify(novo.dados));
    // Desliga e liga de novo: mesmas senhas, e o pedido continua lá
    await ligar('', '--reiniciar'); assert.deepEqual(senhas(), s);
    const eu = await fetch(`http://localhost:${porta}/api/entrar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'admin', senha: s.admin }) });
    const entregas = await fetch(`http://localhost:${porta}/api/entregas`, { headers: { cookie: eu.headers.get('set-cookie').split(';')[0] } }); assert.equal((await entregas.json()).length, 1);
    // Pelo endereço do cardápio não se chega no sistema, e no sistema ninguém entra sem senha
    assert.equal((await pedir(porta + 1, '/ajustes')).status, 404); assert.equal((await pedir(porta + 1, '/entrar', { usuario: 'admin', senha: s.admin })).status, 404);
    // Como na nuvem: os dois endereços já ficam ligados e as senhas valem pela internet
    process.kill(processo(), 'SIGTERM'); while (!(await livre(porta)) || !(await livre(porta + 1))) await new Promise((ok) => setTimeout(ok, 100));
    fs.rmSync(path.join(pasta, 'processo.txt'));
    spawn(process.execPath, ['--no-warnings', COMANDO, '--servir'], { env: { ...process.env, PORTA: String(porta), PASTA_TESTE: pasta, CODESPACE_NAME: 'nome-de-teste', GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN: '' }, stdio: 'ignore' });
    while (!fs.existsSync(path.join(pasta, 'processo.txt'))) await new Promise((ok) => setTimeout(ok, 100));
    nuvem = { 'x-forwarded-for': '203.0.113.9' };
    const dono = await pedir(porta, '/entrar', { usuario: 'admin', senha: s.admin }); assert.equal(dono.status, 200);
    assert.equal((await pedir(porta, '/cardapio-online', null, dono.cookie)).dados.endereco, `https://nome-de-teste-${porta + 1}.app.github.dev`);
    assert.equal((await pedir(porta + 1, '/loja')).status, 200); nuvem = {};
    // Recomeçar do zero troca as senhas
    await ligar('', '--zerar'); assert.notEqual(senhas().admin, s.admin);
  } finally { try { process.kill(processo(), 'SIGTERM'); } catch { /* já desligado: o erro que importa é o de cima */ } }
});
