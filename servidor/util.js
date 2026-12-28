// Funções pequenas usadas em vários lugares
const crypto = require('node:crypto');

// Erro com mensagem para mostrar na tela. "status" é o código HTTP.
class Aviso extends Error {
  constructor(mensagem, status = 400) { super(mensagem); this.status = status; }
}
const exigir = (condicao, mensagem, status) => { if (!condicao) throw new Aviso(mensagem, status); };

// Validações: tudo que chega da tela passa por aqui antes de ir para o banco
const texto = (v, nome, max = 120, obrigatorio = true) => {
  const t = String(v ?? '').trim();
  exigir(t || !obrigatorio, `Preencha: ${nome}.`);
  exigir(t.length <= max, `${nome}: use no máximo ${max} letras.`);
  return t;
};
const inteiro = (v, nome, min = 0, max = 100_000_000) => {
  exigir(typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max, `Valor inválido: ${nome}.`);
  return v;
};
const chave = (v) => {
  exigir(typeof v === 'string' && /^[\w-]{8,64}$/.test(v), 'Pedido sem identificação. Tente de novo.');
  return v;
};

// PIN: guardamos só o resultado do scrypt com um "sal" aleatório
const hashPin = (pin) => {
  exigir(/^\d{4,8}$/.test(String(pin)), 'A senha precisa ter de 4 a 8 números.');
  const sal = crypto.randomBytes(16);
  return sal.toString('hex') + ':' + crypto.scryptSync(String(pin), sal, 32).toString('hex');
};
const conferirPin = (pin, guardado) => {
  const [sal, hash] = guardado.split(':');
  const calculado = crypto.scryptSync(String(pin ?? ''), Buffer.from(sal, 'hex'), 32);
  return crypto.timingSafeEqual(calculado, Buffer.from(hash, 'hex'));
};
const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex');

// 1234 (centavos) -> "R$ 12,34"
const reais = (c) => (c < 0 ? '-' : '') + 'R$ ' + (Math.abs(c) / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d),)/g, '.');

module.exports = { Aviso, exigir, texto, inteiro, chave, hashPin, conferirPin, hashToken, reais };
