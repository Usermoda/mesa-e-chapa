// =====================================================================
// ESTOQUE por produto. Cada produto escolhe se controla ou não.
// Toda mudança vira uma linha em estoque_movimentos, então dá para saber
// quem mexeu, quando e por quê. A quantidade é sempre número inteiro.
// =====================================================================
const { agora } = require('./banco');
const { exigir, texto, inteiro, chave: validarChave } = require('./util');

function criarEstoque(banco) {
  const { um, todos, executar, transacao } = banco;

  // Grava o movimento e atualiza o saldo do produto
  function mover(produto, tipo, qtd, { motivo = '', item = null, quem = null, chave = null } = {}) {
    executar('UPDATE produtos SET estoque = estoque + ? WHERE id = ?', qtd, produto);
    const saldo = um('SELECT estoque FROM produtos WHERE id = ?', produto).estoque;
    executar('INSERT INTO estoque_movimentos (produto_id, tipo, qtd, saldo, motivo, item_id, funcionario_id, em, chave) VALUES (?,?,?,?,?,?,?,?,?)', produto, tipo, qtd, saldo, motivo, item, quem, agora(), chave);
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
      mover(p.id, d.tipo, d.tipo === 'entrada' ? qtd : d.tipo === 'perda' ? -qtd : qtd - p.estoque, { motivo, quem: eu.id, chave: d.chave });
      return um('SELECT id, nome, estoque, estoque_minimo FROM produtos WHERE id = ?', p.id);
    });
  }

  const listar = () => ({
    produtos: todos(`SELECT p.id, p.nome, p.foto, c.nome AS categoria, p.controla_estoque, p.estoque, p.estoque_minimo, (p.controla_estoque = 1 AND p.estoque <= p.estoque_minimo) AS baixo
      FROM produtos p JOIN categorias c ON c.id = p.categoria_id WHERE p.ativo = 1 ORDER BY baixo DESC, p.controla_estoque DESC, p.nome COLLATE NOCASE`),
    movimentos: todos(`SELECT m.id, m.tipo, m.qtd, m.saldo, m.motivo, m.em, p.nome AS produto, f.nome AS quem FROM estoque_movimentos m
      JOIN produtos p ON p.id = m.produto_id LEFT JOIN funcionarios f ON f.id = m.funcionario_id ORDER BY m.id DESC LIMIT 100`),
  });
  return { baixar, devolver, lancar, listar };
}
module.exports = { criarEstoque };
