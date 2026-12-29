// =====================================================================
// NÚMERO DO PEDIDO: 1, 2, 3... e começa de novo todo dia
// Cada venda tem dois números:
//   id      único para sempre. Vai no QR Code, nos vínculos e no histórico. Ninguém precisa ver;
//   numero  o que as pessoas falam e o que sai na comanda. Volta para 1 em cada sequência.
// Quando a sequência vira (Ajustes > Caixa):
//   zerar_pedidos = 'dia'    todo dia, no horário zerar_hora (05:00, para a noite não ser cortada no meio)
//   zerar_pedidos = 'caixa'  cada vez que alguém abre o caixa
// Balcão, entrega e retirada usam a mesma sequência. A mesa não gasta número: ela já tem o dela.
// =====================================================================
const { agora } = require('./banco');

function criarSequencia(banco) {
  // Quando começou a sequência de agora, no formato 2026-12-28 05:00:00. Vazio = desde sempre
  function inicio() {
    const c = banco.config();
    if (c.zerar_pedidos === 'caixa') return banco.um('SELECT MAX(aberto_em) AS em FROM caixas').em || '';
    const d = new Date(), hoje = `${agora(d).slice(0, 10)} ${c.zerar_hora}:00`;
    if (hoje <= agora(d)) return hoje;
    d.setDate(d.getDate() - 1); // ainda não chegou o horário de hoje: vale a sequência que começou ontem
    return `${agora(d).slice(0, 10)} ${c.zerar_hora}:00`;
  }

  // O número da próxima venda. Chame dentro da transação que grava a venda: assim dois pedidos juntos não pegam o mesmo.
  // Olha as vendas já gravadas, então mudar o horário no meio do dia não repete número.
  const proximo = () => banco.um('SELECT COALESCE(MAX(numero), 0) + 1 AS n FROM vendas WHERE aberta_em >= ?', inicio()).n;

  // Como mostrar para o restaurante. Pedido de uma sequência que já acabou leva a data, para não ser
  // confundido com o novo de mesmo número: "7 (28/12)". Se foi hoje mesmo, leva a hora: "7 (04:50)".
  function rotulo(v) {
    if (!v.numero) return '';
    if (v.aberta_em >= inicio()) return String(v.numero);
    const [dia, hora] = v.aberta_em.split(' '), [, mes, d] = dia.split('-');
    return `${v.numero} (${dia === agora().slice(0, 10) ? hora.slice(0, 5) : `${d}/${mes}`})`;
  }

  return { inicio, proximo, rotulo };
}

module.exports = { criarSequencia };
