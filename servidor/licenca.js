// Lugar reservado para o controle de licença (vitalícia, paga uma vez).
// Hoje NADA é bloqueado: todo mundo usa o programa completo.
// Quando o controle existir, só este arquivo precisa mudar.
const licenca = () => ({ tipo: 'livre', texto: 'Uso liberado, sem bloqueio por licença.' });

// Cada aplicativo é um módulo que pode ser vendido separado: 'ifood', '99food', 'ze_delivery', 'uber'.
// Responde se este restaurante tem o módulo. Quem usa: servidor/integracoes.js, só ao ligar,
// ao receber pedido NOVO e ao copiar o cardápio. Pedido que já entrou sempre vai até o fim.
const temModulo = (nome) => true;
module.exports = { licenca, temModulo };
