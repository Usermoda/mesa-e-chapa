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

const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex');

// 1234 (centavos) -> "R$ 12,34"
const reais = (c) => (c < 0 ? '-' : '') + 'R$ ' + (Math.abs(c) / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d),)/g, '.');

// Bairro de outra cidade aparece com o nome dela: "Centro, Canoas". cidade = 'Canoas - RS', ou vazio para a do restaurante.
const comCidade = (bairro, cidade) => (cidade ? `${bairro}, ${cidade.replace(/ - [A-Z]{2}$/, '')}` : bairro);
const semCidade = (bairro, cidade) => { const fim = comCidade('', cidade); return cidade && bairro.endsWith(fim) ? bairro.slice(0, -fim.length) : bairro; };

module.exports = { comCidade, semCidade, Aviso, exigir, texto, inteiro, chave, hashToken, reais };
