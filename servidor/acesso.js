// =====================================================================
// ACESSO: usuário, senha, limite de tentativas e o que chega pela internet
// A senha NUNCA é guardada. Guardamos só o "hash": um cálculo que não dá para desfazer.
// Para conferir, repetimos o cálculo com a senha digitada e comparamos os resultados.
// =====================================================================
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { Aviso, exigir } = require('./util');

const scrypt = promisify(crypto.scrypt); // esta forma não trava o servidor enquanto calcula

// ---------- Senha ----------
// Força do cálculo, conforme a recomendação da OWASP (N=2^15, r=8, p=3). Fica escrita junto do hash:
// se um dia aumentarmos, as senhas antigas continuam conferindo com a força delas.
const FORCA = { n: 15, r: 8, p: 3 };
const calcular = (senha, sal, { n, r, p }) => scrypt(String(senha).normalize('NFKC'), sal, 32, { N: 2 ** n, r, p, maxmem: 256 * 2 ** n * r });

async function hashSenha(senha) {
  const sal = crypto.randomBytes(16); // "sal": sorteado para cada pessoa, então duas senhas iguais têm hashes diferentes
  const hash = await calcular(senha, sal, FORCA);
  return ['scrypt', FORCA.n, FORCA.r, FORCA.p, sal.toString('hex'), hash.toString('hex')].join('$');
}

async function conferirSenha(senha, guardado) {
  const novo = guardado.split('$');
  // Até a versão 0.4 o formato era "sal:hash", com a força padrão do Node (N=2^14, r=8, p=1)
  const [forca, sal, hash] = novo[0] === 'scrypt' ? [{ n: +novo[1], r: +novo[2], p: +novo[3] }, novo[4], novo[5]] : [{ n: 14, r: 8, p: 1 }, ...guardado.split(':')];
  const certo = Buffer.from(hash || '', 'hex');
  if (certo.length !== 32) return false;
  return crypto.timingSafeEqual(await calcular(senha, Buffer.from(sal, 'hex'), forca), certo);
}

// Regras da senha que a pessoa cria. As mesmas regras aparecem na tela, em telas/base.js (problemaSenha).
const FACEIS = /^(senha|password|admin|mudar|teste|garcom|motoboy|vendedor|caixa|abcd?|qwer(ty)?|asdf|brasil)[\W_]*\d*[\W_]*$/;
function regraSenha(senha, usuario) {
  exigir(typeof senha === 'string', 'O programa foi atualizado. Feche esta tela e abra de novo.');
  exigir(senha.length >= 8, 'A senha precisa ter pelo menos 8 letras e números.');
  exigir(senha.length <= 64, 'A senha pode ter no máximo 64 letras e números.');
  exigir(/\p{L}/u.test(senha) && /\d/.test(senha), 'Misture letras e números na senha.');
  const limpa = semAcento(senha);
  exigir(!FACEIS.test(limpa) && !(usuario && limpa.replace(/[\d\W_]+$/, '') === usuario.replace(/[\d\W_]+$/, '')), 'Esta senha é muito fácil de adivinhar. Escolha outra.');
  return senha;
}
const senhaProvisoria = () => String(crypto.randomInt(100000, 1000000)); // 6 números, fácil de ditar

// ---------- Usuário ----------
const semAcento = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// "João Silva" vira "joao.silva". Fazemos isso também ao entrar: maiúscula, acento e espaço não atrapalham.
const paraUsuario = (t) => semAcento(t ?? '').trim().replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '').slice(0, 30);
function regraUsuario(t) {
  const u = paraUsuario(t);
  exigir(u.length >= 2 && /[a-z]/.test(u), 'O usuário precisa ter pelo menos 2 letras.');
  return u;
}
// Um usuário livre a partir do nome: joao, joao2, joao3...
function usuarioLivre(nome, ocupado) {
  const p = paraUsuario(nome), base = p.length >= 2 && /[a-z]/.test(p) ? p : ('pessoa' + p).slice(0, 30);
  for (let i = 1; ; i++) { const u = i === 1 ? base : base.slice(0, 30 - String(i).length) + i; if (!ocupado(u)) return u; }
}

// ---------- De onde veio o pedido ----------
// O túnel do Cloudflare roda neste mesmo computador. Então o que vem da internet chega como se fosse
// daqui (127.0.0.1), e só se reconhece pelos cabeçalhos que o Cloudflare coloca ou pelo endereço usado.
const DAQUI = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];
const dominio = (host) => { const h = String(host || '').replace(/:\d+$/, ''); return h.includes('.') && /[a-z]/i.test(h) && !/\.(local|lan|home|localhost)$/i.test(h) && !h.startsWith('['); };
const daInternet = (req) => ['cf-connecting-ip', 'cf-ray', 'x-forwarded-for', 'forwarded'].some((k) => req.headers[k]) || dominio(req.headers.host);
const nesteComputador = (req) => DAQUI.includes(req.socket.remoteAddress); // o túnel também chega por aqui
const local = (req) => DAQUI.includes(req.socket.remoteAddress) && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '') && !daInternet(req);

// "https://Pedidos.MinhaLoja.com.br/" vira "https://pedidos.minhaloja.com.br"
function enderecoOnline(t) {
  let u; try { u = new URL(/^[a-z]+:\/\//i.test(String(t).trim()) ? String(t).trim() : 'https://' + String(t).trim()); } catch { /* cai no aviso */ }
  exigir(u && u.protocol === 'https:' && !u.username && !u.port && u.pathname === '/' && !u.search && !u.hash && dominio(u.hostname) && /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(u.hostname),
    'Endereço inválido. Exemplo: https://pedidos.seurestaurante.com.br');
  return u.origin;
}

// ---------- Limite de tentativas ----------
// Depois de 5 erros, espera 1 minuto. Se continuar errando, a espera dobra: 2, 4, 8... minutos.
// Rede do restaurante e internet têm contas separadas: um curioso na internet não consegue
// travar o login de quem está trabalhando no restaurante.
function criarLimite(relogio = Date.now) {
  const erros = new Map();
  const LIMPAR = 24 * 3600e3;
  const ver = (k) => { const e = erros.get(k); if (e && relogio() - e.em > LIMPAR) { erros.delete(k); return null; } return e; };
  return {
    // chaves: [texto, erros permitidos, espera máxima em minutos]
    conferir(chaves) {
      const falta = Math.max(...chaves.map(([k]) => (ver(k)?.ate || 0) - relogio()));
      if (falta > 0) { const m = Math.ceil(falta / 60_000); throw new Aviso(`Muitas tentativas. Espere ${m} ${m === 1 ? 'minuto' : 'minutos'}.`, 429); }
    },
    errou(chaves) {
      if (erros.size > 5000) for (const [k, e] of erros) if (e.ate < relogio()) erros.delete(k); // não deixa a memória crescer
      for (const [k, permitidos, maximo] of chaves) {
        const e = ver(k) || { vezes: 0, ate: 0 };
        e.vezes += 1; e.em = relogio();
        if (e.vezes % permitidos === 0) e.ate = relogio() + Math.min(maximo, 2 ** (e.vezes / permitidos - 1)) * 60_000;
        erros.set(k, e);
      }
    },
    acertou(chaves) { for (const [k] of chaves) erros.delete(k); },
  };
}

// Uma senha de cada vez: o cálculo usa bastante memória, e em fila ninguém dribla o limite mandando várias juntas
function criarFila(maximo = 20) {
  let ultima = Promise.resolve(), esperando = 0;
  return (fazer) => {
    exigir(esperando < maximo, 'Muita gente entrando agora. Tente de novo em instantes.', 429);
    esperando++;
    const vez = ultima.then(fazer).finally(() => { esperando--; });
    ultima = vez.catch(() => {});
    return vez;
  };
}

module.exports = { hashSenha, conferirSenha, regraSenha, senhaProvisoria, paraUsuario, regraUsuario, usuarioLivre, daInternet, nesteComputador, local, enderecoOnline, criarLimite, criarFila };
