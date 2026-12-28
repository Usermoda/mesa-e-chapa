// Lugar reservado para o controle de licença (vitalícia, paga uma vez).
// Hoje NADA é bloqueado: todo mundo usa o programa completo.
// Quando o controle existir, só esta função precisa mudar.
const licenca = () => ({ tipo: 'livre', texto: 'Uso liberado, sem bloqueio por licença.' });
module.exports = { licenca };
