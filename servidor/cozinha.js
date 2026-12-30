// =====================================================================
// PAINEL DA COZINHA: cada pedido que vai para a cozinha vira um cartão
//   fazer -> fazendo -> pronto -> levado (sai do painel)
// Entra no painel no mesmo momento em que a comanda sai na impressora: mesa, balcão, delivery,
// cardápio online, iFood e 99Food. O painel não depende da impressora, e não muda a venda.
// Cada envio é um cartão: a mesa que pede mais um lanche ganha um cartão novo.
// =====================================================================
const { agora } = require('./banco');
const { exigir } = require('./util');

const ETAPAS = ['fazer', 'fazendo', 'pronto', 'levado'];
const HORAS_NO_PAINEL = 12;  // cartão esquecido some sozinho depois disto
const MINUTOS_PRONTO = 30;   // "Pronto" de mesa e balcão some sozinho, se ninguém tocar em "Já levaram"

function criarCozinha(banco, titulo) {
  const { um, todos, executar, transacao } = banco;
  const antes = (minutos) => agora(new Date(Date.now() - minutos * 60_000));
  const segundos = (texto) => Math.max(0, Math.round((Date.now() - new Date(texto.replace(' ', 'T')).getTime()) / 1000));

  // Coloca um envio no painel. Chamar de novo não muda nada
  const entrar = (envioId) => executar("UPDATE envios SET cozinha = 'fazer', cozinha_em = ? WHERE id = ? AND cozinha = ''", agora(), envioId);

  // Monta o cartão de um envio, ou devolve null se ele não precisa mais aparecer
  function cartao(e) {
    const itens = todos('SELECT id, nome, qtd, detalhes, cancelado_em FROM venda_itens WHERE envio_id = ? ORDER BY id', e.id)
      .map((i) => ({ id: i.id, nome: i.nome, qtd: i.qtd, detalhes: i.detalhes, cancelado: !!i.cancelado_em || e.status === 'cancelada' }));
    const cancelado = itens.every((i) => i.cancelado);
    if (cancelado && e.cozinha === 'pronto') return null;
    if (!cancelado && (e.entrega_status === 'rua' || e.entrega_status === 'entregue')) return null; // já saiu da loja
    if (e.cozinha === 'pronto' && !e.entrega_status && e.pronto_em < antes(MINUTOS_PRONTO)) return null;
    const juntas = e.mesa ? todos('SELECT mesa FROM mesas_juntas WHERE venda_id = ? ORDER BY mesa', e.venda_id).map((j) => j.mesa) : [];
    return { id: e.id, etapa: e.cozinha, tipo: e.tipo, titulo: titulo({ ...e, juntas }), canal: e.canal ? `${e.canal}: pedido ${e.externo_numero}` : e.origem === 'online' ? 'Cardápio online' : '',
      cliente: e.cliente || '', recado: e.recado, hora: e.cozinha_em.slice(11, 16), segundos: segundos(e.cozinha_em), cancelado, itens };
  }

  // O mais antigo vem primeiro
  const lista = () => todos(`SELECT e.id, e.venda_id, e.recado, e.cozinha, e.cozinha_em, e.pronto_em, v.tipo, v.mesa, v.numero, v.aberta_em, v.status, v.entrega_status, v.canal, v.externo_numero, v.origem,
      COALESCE(c.nome, NULLIF(v.cliente_nome, '')) AS cliente
    FROM envios e JOIN vendas v ON v.id = e.venda_id LEFT JOIN clientes c ON c.id = v.cliente_id
    WHERE e.cozinha IN ('fazer','fazendo','pronto') AND e.cozinha_em > ? ORDER BY e.cozinha_em, e.id`, antes(HORAS_NO_PAINEL * 60)).map(cartao).filter(Boolean);

  // Muda a etapa. Só anda uma por vez, para a frente ou para trás (tocou errado).
  // "de" é a etapa que a pessoa estava vendo: se outro aparelho já mudou, avisa em vez de pular uma etapa
  function andar(id, de, para) {
    return transacao(() => {
      exigir(ETAPAS.includes(de) && ETAPAS.includes(para), 'Etapa inválida.');
      const e = um("SELECT e.cozinha, v.status, (SELECT COUNT(*) FROM venda_itens i WHERE i.envio_id = e.id AND i.cancelado_em IS NULL) AS vivos FROM envios e JOIN vendas v ON v.id = e.venda_id WHERE e.id = ? AND e.cozinha <> ''", id);
      exigir(e, 'Este pedido não está no painel.', 404);
      if (e.cozinha === para) return { ok: true }; // toque duplo
      exigir(e.cozinha === de, 'Este pedido já mudou. Confira a tela.', 409);
      const cancelado = e.status === 'cancelada' || !e.vivos;
      exigir(Math.abs(ETAPAS.indexOf(para) - ETAPAS.indexOf(de)) === 1 || (cancelado && para === 'levado'), 'Este pedido já mudou. Confira a tela.', 409);
      executar("UPDATE envios SET cozinha = ?, pronto_em = CASE WHEN ? = 'pronto' THEN ? ELSE pronto_em END WHERE id = ?", para, para, agora(), id);
      return { ok: true };
    });
  }

  // Tira do painel os cartões que a pessoa viu na tela. Um pedido que chegou depois disso continua lá
  function limpar(ids) {
    exigir(Array.isArray(ids) && ids.length > 0 && ids.length <= 1000 && ids.every(Number.isInteger), 'Nada para limpar.');
    transacao(() => { for (const id of ids) executar("UPDATE envios SET cozinha = 'levado' WHERE id = ? AND cozinha <> ''", id); });
    return { ok: true };
  }

  // Para a tela Entregas: a cozinha terminou tudo deste pedido?
  const terminou = (vendaId) => { const r = um("SELECT COUNT(*) AS n, SUM(cozinha IN ('pronto','levado')) AS prontos FROM envios WHERE venda_id = ? AND cozinha <> ''", vendaId); return r.n > 0 && r.n === r.prontos; };

  return { entrar, lista, andar, limpar, terminou };
}

module.exports = { criarCozinha };
