// =====================================================================
// ESTOQUE por produto. Cada produto escolhe se controla ou não.
// Toda mudança vira uma linha em estoque_movimentos, então dá para saber
// quem mexeu, quando e por quê. A quantidade é sempre número inteiro.
//
// CUSTO: produtos.custo é quanto custa uma unidade, em centavos, na MÉDIA do que está guardado.
// Exemplo: tinha 10 de R$ 3,00 e chegaram 10 por R$ 40,00. São R$ 70,00 em 20 unidades: R$ 3,50 cada.
// Só a entrada com valor muda a média. Venda, perda e contagem tiram ou põem pelo custo do momento.
// =====================================================================
const { agora } = require('./banco');
const { exigir, texto, inteiro, reais, chave: validarChave } = require('./util');

function criarEstoque(banco) {
  const { um, todos, executar, transacao } = banco;

  // Grava o movimento e atualiza o saldo do produto
  // pago = quanto custou a mercadoria que chegou, em centavos. null = não informado
  function mover(produto, tipo, qtd, { motivo = '', item = null, quem = null, chave = null, pago = null } = {}) {
    executar('UPDATE produtos SET estoque = estoque + ? WHERE id = ?', qtd, produto);
    const { estoque: saldo, custo } = um('SELECT estoque, custo FROM produtos WHERE id = ?', produto);
    // Na entrada vale o que foi pago. No resto, a quantidade vezes o custo médio
    const valor = tipo === 'entrada' ? pago : custo === null ? null : Math.round(Math.abs(qtd) * custo);
    executar('INSERT INTO estoque_movimentos (produto_id, tipo, qtd, saldo, motivo, item_id, funcionario_id, em, chave, custo) VALUES (?,?,?,?,?,?,?,?,?,?)', produto, tipo, qtd, saldo, motivo, item, quem, agora(), chave, valor);
  }

  // O custo médio depois que chega mercadoria. p = o produto antes da entrada
  function custoMedio(p, qtd, pago) {
    const tinha = p.custo === null ? 0 : Math.max(0, p.estoque); // sem custo conhecido, ou com estoque negativo, vale só o que chegou
    return Math.round((tinha * (p.custo ?? 0) + pago) / (tinha + qtd) * 1e4) / 1e4;
  }

  // Venda: tira do estoque. "obrigar" = não deixa vender mais do que tem.
  function baixar(itemId, produtoId, qtd, quem, obrigar) {
    const p = produtoId && um('SELECT nome, controla_estoque, estoque FROM produtos WHERE id = ?', produtoId);
    if (!p || !p.controla_estoque) return;
    if (obrigar && banco.config().estoque_bloquear === '1') exigir(p.estoque >= qtd, p.estoque > 0 ? `Só tem ${p.estoque} de ${p.nome}.` : `${p.nome} acabou.`);
    mover(produtoId, 'venda', -qtd, { item: itemId, quem });
  }

  // Item cancelado: volta para o estoque, uma vez só
  function devolver(itemId, quem) {
    const m = um("SELECT produto_id, SUM(qtd) AS qtd FROM estoque_movimentos WHERE item_id = ? GROUP BY produto_id", itemId);
    if (m && m.qtd < 0) mover(m.produto_id, 'devolucao', -m.qtd, { item: itemId, quem });
  }

  // Tela de estoque: chegou mercadoria, perdeu ou contou tudo de novo
  function lancar(produtoId, d, eu) {
    return transacao(() => {
      const p = um('SELECT * FROM produtos WHERE id = ? AND ativo = 1', produtoId);
      if (um('SELECT 1 FROM estoque_movimentos WHERE chave = ?', validarChave(d.chave))) return p; // o Wi-Fi repetiu o envio
      exigir(p, 'Produto não encontrado.', 404);
      exigir(p.controla_estoque, 'Ligue o controle de estoque deste produto primeiro.');
      exigir(['entrada', 'perda', 'contagem'].includes(d.tipo), 'Escolha o que aconteceu.');
      const qtd = inteiro(d.qtd, 'quantidade', d.tipo === 'contagem' ? 0 : 1, 1_000_000);
      const motivo = texto(d.motivo, 'Motivo', 120, d.tipo === 'perda');
      const pago = d.tipo === 'entrada' && d.custo != null ? inteiro(d.custo, 'custo') : null;
      if (pago !== null) executar('UPDATE produtos SET custo = ? WHERE id = ?', custoMedio(p, qtd, pago), p.id);
      mover(p.id, d.tipo, d.tipo === 'entrada' ? qtd : d.tipo === 'perda' ? -qtd : qtd - p.estoque, { motivo, quem: eu.id, chave: d.chave, pago });
      return um('SELECT id, nome, estoque, estoque_minimo, custo FROM produtos WHERE id = ?', p.id);
    });
  }

  // A pessoa digitou o custo de uma unidade. Serve também para produto sem controle de estoque, como um lanche. null = não sabe
  function mudarCusto(produtoId, d, eu) {
    return transacao(() => {
      const p = um('SELECT nome, custo FROM produtos WHERE id = ? AND ativo = 1', produtoId); exigir(p, 'Produto não encontrado.', 404);
      const custo = d.custo === null ? null : inteiro(d.custo, 'custo', 0, 10_000_000), escrito = (c) => (c === null ? 'sem custo' : reais(c));
      executar('UPDATE produtos SET custo = ? WHERE id = ?', custo, produtoId);
      if (custo !== p.custo) executar('INSERT INTO registro (em, funcionario_id, acao, detalhe) VALUES (?,?,?,?)', agora(), eu.id, 'mudou o custo', `${p.nome}: de ${escrito(p.custo)} para ${escrito(custo)}`);
      return { id: produtoId, custo };
    });
  }

  const listar = () => ({
    produtos: todos(`SELECT p.id, p.nome, p.foto, c.nome AS categoria, p.controla_estoque, p.estoque, p.estoque_minimo, p.preco, p.custo, (p.controla_estoque = 1 AND p.estoque <= p.estoque_minimo) AS baixo
      FROM produtos p JOIN categorias c ON c.id = p.categoria_id WHERE p.ativo = 1 ORDER BY baixo DESC, p.controla_estoque DESC, p.nome COLLATE NOCASE`),
    movimentos: todos(`SELECT m.id, m.tipo, m.qtd, m.saldo, m.motivo, m.em, m.custo, p.nome AS produto, f.nome AS quem FROM estoque_movimentos m
      JOIN produtos p ON p.id = m.produto_id LEFT JOIN funcionarios f ON f.id = m.funcionario_id ORDER BY m.id DESC LIMIT 100`),
  });
  // Relatório financeiro do período. Venda conta no dia em que foi paga; compra e perda, no dia do lançamento.
  // O desconto da conta é dividido entre os itens, conforme o valor de cada um (menos o cupom que só tira a taxa de entrega).
  // Item vendido sem custo conhecido fica separado: somar como se custasse zero mostraria um lucro que não existe.
  function relatorio(de, ate) {
    exigir(/^\d{4}-\d\d-\d\d$/.test(de) && /^\d{4}-\d\d-\d\d$/.test(ate) && de <= ate, 'Escolha as datas.');
    const p = [`${de} 00:00:00`, `${ate} 23:59:59`];
    const produtos = todos(`WITH itens AS (
        SELECT i.nome, i.qtd, i.custo, i.qtd * i.preco AS bruto, SUM(i.qtd * i.preco) OVER (PARTITION BY v.id) AS conta,
          v.desconto + CASE WHEN json_extract(v.cupom_regra, '$.premio') = 'entrega' THEN 0 ELSE v.cupom_valor END AS desconto
        FROM venda_itens i JOIN vendas v ON v.id = i.venda_id WHERE v.status = 'paga' AND v.encerrada_em BETWEEN ? AND ? AND i.cancelado_em IS NULL),
      liquidos AS (SELECT nome, qtd, custo, bruto - CASE WHEN conta > 0 THEN 1.0 * bruto * MIN(desconto, conta) / conta ELSE 0 END AS valor FROM itens)
      SELECT nome, SUM(CASE WHEN custo IS NOT NULL THEN qtd ELSE 0 END) AS qtd, SUM(CASE WHEN custo IS NULL THEN qtd ELSE 0 END) AS qtd_sem,
        CAST(ROUND(SUM(CASE WHEN custo IS NOT NULL THEN valor ELSE 0 END)) AS INTEGER) AS vendido, CAST(ROUND(SUM(CASE WHEN custo IS NULL THEN valor ELSE 0 END)) AS INTEGER) AS sem_custo,
        CAST(ROUND(SUM(COALESCE(qtd * custo, 0))) AS INTEGER) AS custo FROM liquidos GROUP BY nome`, ...p)
      .map((x) => ({ ...x, sobra: x.vendido - x.custo })).sort((a, b) => b.sobra - a.sobra || b.sem_custo - a.sem_custo);
    // valor = null quando nenhum lançamento daquele produto tem custo. "sem" = quantos lançamentos ficaram sem
    const somar = (onde) => todos(`SELECT p.nome, SUM(ABS(m.qtd)) AS qtd, SUM(m.custo) AS valor, SUM(m.custo IS NULL) AS sem FROM estoque_movimentos m JOIN produtos p ON p.id = m.produto_id
      WHERE m.em BETWEEN ? AND ? AND ${onde} GROUP BY p.id ORDER BY valor DESC, p.nome COLLATE NOCASE`, ...p);
    const compras = somar("m.tipo = 'entrada'"), perdas = somar("(m.tipo = 'perda' OR (m.tipo = 'contagem' AND m.qtd < 0))"); // contou menos do que devia: faltou
    const soma = (lista, k) => lista.reduce((s, x) => s + (x[k] || 0), 0);
    const agora = um('SELECT CAST(COALESCE(SUM(ROUND(MAX(estoque, 0) * custo)), 0) AS INTEGER) AS valor, COALESCE(SUM(custo IS NULL), 0) AS sem FROM produtos WHERE ativo = 1 AND controla_estoque = 1');
    return { produtos, compras, perdas, total: { vendido: soma(produtos, 'vendido'), custo: soma(produtos, 'custo'), sobra: soma(produtos, 'sobra'), sem_custo: soma(produtos, 'sem_custo'),
      compras: soma(compras, 'valor'), compras_sem_valor: soma(compras, 'sem'), perdas: soma(perdas, 'valor'), perdas_sem_custo: soma(perdas, 'sem'), estoque: agora.valor, estoque_sem_custo: agora.sem } };
  }
  return { baixar, devolver, lancar, mudarCusto, listar, relatorio };
}
module.exports = { criarEstoque };
