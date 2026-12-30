// =====================================================================
// TESTE ONLINE: liga o programa num computador da nuvem, com dados inventados.
// Feito para o GitHub Codespaces (docs/teste-online.md). Não vai no instalador.
//   npm run online                    liga, ou mostra os endereços se já estiver ligado
//   npm run online -- --reiniciar     desliga e liga de novo, com o código atual
//   npm run online -- --zerar         apaga tudo e começa outra vez
// =====================================================================
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');

const RAIZ = path.join(__dirname, '..');
const PASTA = process.env.PASTA_TESTE || path.join(RAIZ, 'dados', 'teste-online'); // "dados" fica fora do GitHub
const PORTA = Number(process.env.PORTA || 8090), PUBLICA = PORTA + 1;
const BANCO = path.join(PASTA, 'restaurante.db'), ACESSOS = path.join(PASTA, 'acessos.json'), REGISTRO = path.join(PASTA, 'registro.txt'), PROCESSO = path.join(PASTA, 'processo.txt');
const nuvem = process.env.CODESPACE_NAME, dominio = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN || 'app.github.dev';
const endereco = (porta) => (nuvem ? `https://${nuvem}-${porta}.${dominio}` : `http://localhost:${porta}`);
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Pergunta à porta se é o nosso programa que está nela
async function responde(url) {
  try { const r = await fetch(url + '/api/prova', { redirect: 'manual', signal: AbortSignal.timeout(5000) }); return r.ok && !!(await r.json()).prova; } catch { return false; }
}

// ---------- O servidor (roda separado, para continuar ligado quando o terminal fecha) ----------
// Primeira vez: configura o restaurante de exemplo. As senhas são sorteadas aqui e nunca ficam no código.
async function preparar() {
  const senhas = Object.fromEntries(['admin', 'vendedor', 'garcom', 'motoboy'].map((u) => [u, `chapa-${crypto.randomBytes(5).toString('hex')}-${crypto.randomInt(10, 100)}`]));
  const pessoa = () => { let cookie = ''; return async (rota, corpo) => {
    const r = await fetch(`http://localhost:${PORTA}/api${rota}`, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(corpo) });
    const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0];
    const j = await r.json(); if (!r.ok) throw new Error(`${rota}: ${j.erro}`); return j;
  }; };
  const admin = pessoa();
  const { provisorias } = await admin('/instalar', { nome_restaurante: 'Lancheria Teste', qtd_mesas: 12, origem_rua: 'Rua do Centro', origem_numero: '10', senha: senhas.admin, impressora_caixa: '', impressora_cozinha: '', exemplo: true });
  const motoboy = await admin('/usuarios', { nome: 'Motoboy', papel: 'motoboy' });
  // Pela internet só entra quem já criou a própria senha: criamos agora a de cada um
  for (const p of [...provisorias, motoboy]) { const x = pessoa(); await x('/entrar', { usuario: p.usuario, senha: p.senha }); await x('/minha-senha', { senha: senhas[p.usuario] }); }
  await admin('/caixa/abrir', { valor: 20000 });
  // Cardápio online aberto o dia todo, todos os dias
  await admin('/ajustes', { online_ligado: '1', online_horarios: JSON.stringify(Array.from({ length: 7 }, () => [['00:00', '00:00']])) });
  fs.writeFileSync(ACESSOS, JSON.stringify(senhas, null, 2), { mode: 0o600 }); // por último: se existe, a preparação terminou
}

async function servir() {
  process.env.TZ = 'America/Sao_Paulo'; // a máquina da nuvem usa outro horário
  const { criarServidor } = require('../servidor/servidor');
  const s = criarServidor({ arquivoBanco: BANCO, porta: PORTA, sistema: { versao: require('../package.json').version + ' (teste)', licenca: { teste: true } } });
  await s.ouvir();
  if (!fs.existsSync(ACESSOS)) await preparar();
  // O endereço muda de um Codespace para outro, então é gravado sempre que liga
  s.banco.salvarConfig(nuvem ? { endereco_online: endereco(PORTA), online_endereco: endereco(PUBLICA) } : { endereco_online: '', online_endereco: '' });
  // Uma linha no terminal quando alguém usa, no máximo a cada 5 minutos: a máquina gratuita
  // desliga depois de um tempo sem uso, e assim ela percebe o teste que está sendo feito pelo celular
  const visto = {};
  const anotar = (nome) => (req) => {
    if ((req.method !== 'POST' && req.url !== '/') || Date.now() - (visto[nome] || 0) < 300_000) return;
    visto[nome] = Date.now(); console.log(`${new Date().toLocaleTimeString('pt-BR').slice(0, 5)}  Alguém está usando: ${nome}`);
  };
  s.servidor.on('request', anotar('sistema do restaurante')); s.publico.servidor.on('request', anotar('cardápio dos clientes'));
  process.on('SIGTERM', () => s.fechar().then(() => process.exit(0)));
  fs.writeFileSync(PROCESSO, String(process.pid)); // só agora: está pronto para usar
}

// ---------- O comando que a pessoa usa ----------
async function desligar() {
  if (await responde(`http://localhost:${PORTA}`)) {
    if (!fs.existsSync(PROCESSO)) throw new Error(`A porta ${PORTA} está com outra cópia do programa, que não é a do teste. Feche ela primeiro.`);
    const antigo = Number(fs.readFileSync(PROCESSO, 'utf8')), vivo = () => { try { process.kill(antigo, 0); return true; } catch { return false; } };
    process.kill(antigo, 'SIGTERM');
    for (let i = 0; i < 50 && vivo(); i++) await esperar(200); // até sair de vez: enquanto fecha, ele ainda segura as portas e o próximo não liga
  }
  fs.rmSync(PROCESSO, { force: true });
}

// Na nuvem, pega a versão mais nova antes de ligar. Sem internet ou com mudanças locais, segue com a que tem
function atualizar() {
  const rodar = (...c) => execFileSync(c[0], c.slice(1), { cwd: RAIZ, stdio: 'pipe', timeout: 180_000 }).toString().trim();
  try {
    const antes = rodar('git', 'rev-parse', 'HEAD'); rodar('git', 'pull', '--ff-only');
    if (rodar('git', 'diff', '--name-only', antes, 'HEAD', '--', 'package-lock.json')) rodar('npm', 'ci', '--omit=dev');
  } catch { console.log('Não deu para buscar a versão mais nova. Vou usar a que já está aqui.'); }
}

async function ligar() {
  fs.mkdirSync(PASTA, { recursive: true });
  if (await responde(`http://localhost:${PORTA}`)) { if (fs.existsSync(PROCESSO)) return; throw new Error(`A porta ${PORTA} já está em uso por outra cópia do programa.`); }
  fs.rmSync(PROCESSO, { force: true });
  // Parou no meio da primeira configuração: começa de novo, porque ninguém saberia a senha
  if (!fs.existsSync(ACESSOS)) for (const f of ['', '-wal', '-shm']) fs.rmSync(BANCO + f, { force: true });
  if (nuvem) atualizar();
  const saida = fs.openSync(REGISTRO, 'w');
  const filho = spawn(process.execPath, ['--no-warnings', __filename, '--servir'], { cwd: RAIZ, detached: true, stdio: ['ignore', saida, saida] });
  let caiu = false; filho.on('exit', () => { caiu = true; }); filho.unref();
  for (let i = 0; i < 300 && !caiu && !fs.existsSync(PROCESSO); i++) await esperar(200);
  if (!fs.existsSync(PROCESSO)) throw new Error('O programa não ligou:\n' + fs.readFileSync(REGISTRO, 'utf8'));
}

async function mostrar() {
  const s = JSON.parse(fs.readFileSync(ACESSOS, 'utf8'));
  console.log(`\nMESA E CHAPA NO AR (só para teste: use dados inventados)\n\nCardápio dos clientes, para abrir em qualquer celular:\n  ${endereco(PUBLICA)}\n\nSistema do restaurante${nuvem ? ', só para quem entra com a sua conta do GitHub' : ''}:\n  ${endereco(PORTA)}\n\nUsuário     Senha`);
  for (const [u, senha] of Object.entries(s)) console.log(`${u.padEnd(12)}${senha}`);
  if (nuvem) {
    // Só o cardápio fica público. O sistema do restaurante continua fechado
    try { execFileSync('gh', ['codespace', 'ports', 'visibility', `${PUBLICA}:public`, '-c', nuvem], { stdio: 'pipe', timeout: 30_000 }); } catch { /* conferimos logo abaixo */ }
    let aberto = false; for (let i = 0; i < 5 && !(aberto = await responde(endereco(PUBLICA))); i++) await esperar(1500);
    if (!aberto) console.log(`\nFALTA UM PASSO: abra a aba PORTS (Portas), clique com o botão direito na ${PUBLICA} e escolha\nPort Visibility > Public. Não mude a ${PORTA}.`);
  }
  console.log('');
}

// Fica mostrando o que o servidor escreve. Ctrl+C sai daqui, mas o programa continua ligado
function acompanhar() {
  let lido = 0;
  setInterval(() => {
    const b = fs.readFileSync(REGISTRO); if (b.length < lido) lido = 0;
    if (b.length > lido) { process.stdout.write(b.subarray(lido)); lido = b.length; }
  }, 2000);
}

async function principal() {
  const quer = (x) => process.argv.includes(x);
  if (quer('--servir')) return servir();
  if (quer('--reiniciar') || quer('--zerar')) await desligar();
  if (quer('--zerar')) fs.rmSync(PASTA, { recursive: true, force: true });
  await ligar(); await mostrar();
  if (process.stdout.isTTY) acompanhar();
}
principal().catch((e) => { console.error(e.message); process.exit(1); });
