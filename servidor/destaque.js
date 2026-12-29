// =====================================================================
// NÃO ESQUECER: acha no pedido de entrega o que costuma ficar para trás (as bebidas)
// Entra:
//   1. todo produto de uma categoria com "Destacar na entrega" ligado (Ajustes > Cardápio > Categorias);
//   2. bebida que vem dentro de outro item: "Combo + refri", ou a opção "Coca-Cola lata" de um combo.
//      Aqui só temos o texto, então procuramos o nome de um produto destacado ou uma palavra de bebida.
// =====================================================================
const limpo = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// O nome da categoria parece de bebida? Então ela já nasce destacada
const CATEGORIA = /\b(bebidas?|refri\w*|sucos?|cervejas?|chopps?|drinks?|drinques?|vinhos?|aguas?)\b/;
const pareceBebida = (nome) => CATEGORIA.test(limpo(nome));
// Palavras que, dentro de um item, só podem ser uma bebida. "Vinho" e "drink" ficam de fora: há molho de vinho
const PALAVRAS = /\b(refris?|refrigerantes?|coca|coquinha|guarana|fanta|sprite|pepsi|sodas?|h2oh|sucos?|cervejas?|chopps?|energeticos?|agua (mineral|com gas|sem gas|de coco))\b/;

function criarDestaque(banco) {
  // itens = os da venda, já sem os cancelados. Devolve null ou { titulo, itens: [{ qtd, nome }] }
  return function destaque(itens) {
    const todas = banco.todos('SELECT id, nome, destacar, ativo FROM categorias'), categorias = todas.filter((c) => c.destacar && c.ativo);
    if (!categorias.length || !itens.length) return null;
    const ids = new Set(categorias.map((c) => c.id)), deBebida = new Set(categorias.filter((c) => pareceBebida(c.nome)).map((c) => c.id));
    const desligadas = new Set(todas.filter((c) => !c.destacar && pareceBebida(c.nome)).map((c) => c.id)); // bebida que o gestor escolheu não destacar
    const cadastro = banco.todos('SELECT id, nome, categoria_id, ativo FROM produtos'), fora = new Set(cadastro.filter((p) => desligadas.has(p.categoria_id)).map((p) => p.id));
    const produtos = cadastro.filter((p) => ids.has(p.categoria_id)), porId = new Map(produtos.map((p) => [p.id, p]));
    const nomes = produtos.filter((p) => p.ativo).map((p) => limpo(p.nome)).filter((n) => n.length > 3);
    const temBebida = (texto) => { const t = limpo(texto); return !/^(sem|nao|trocar|tirar)\b/.test(t) && ((deBebida.size > 0 && PALAVRAS.test(t)) || nomes.some((n) => ` ${t} `.includes(` ${n} `))); };
    const achados = new Map(); let soBebida = true;
    const juntar = (nome, qtd) => achados.set(nome, (achados.get(nome) || 0) + qtd);
    for (const i of itens) {
      const produto = porId.get(i.produto_id);
      if (produto) { juntar(i.nome, i.qtd); if (!deBebida.has(produto.categoria_id)) soBebida = false; continue; }
      if (fora.has(i.produto_id)) continue;
      const partes = i.detalhes.split(', ').filter(temBebida);
      // "2x Coca-Cola lata" num combo pedido 3 vezes são 6 latas
      for (const p of partes) { const m = /^(\d{1,2})x (.+)$/.exec(p); juntar(m ? m[2] : p, i.qtd * (m ? Number(m[1]) : 1)); }
      if (!partes.length && temBebida(i.nome)) juntar(i.nome, i.qtd);
    }
    return achados.size ? { titulo: soBebida ? 'NÃO ESQUEÇA A BEBIDA' : 'NÃO ESQUEÇA', itens: [...achados].map(([nome, qtd]) => ({ nome, qtd })) } : null;
  };
}
module.exports = { criarDestaque, pareceBebida };
