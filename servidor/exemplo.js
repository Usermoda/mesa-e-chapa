// Cardápio de exemplo, para conhecer o sistema. Os preços são inventados.
function cardapioExemplo(banco) {
  const setor = banco.um('SELECT id FROM setores ORDER BY id LIMIT 1').id;
  const cardapio = {
    Lanches: { itens: [['X-Burger', 2800], ['X-Salada', 3000], ['X-Bacon', 3400], ['Batata frita', 2200]], opcoes: [['Sem cebola', 0], ['Sem salada', 0], ['Sem ervilha', 0], ['Sem milho', 0], ['Sem maionese', 0], ['Bacon extra', 500], ['Queijo extra', 400], ['Ovo extra', 300]] },
    Pratos: { itens: [['À la minuta', 3600], ['Frango grelhado', 3200], ['Massa da casa', 3800], ['Salada completa', 2600]], opcoes: [['Sem cebola', 0], ['Sem sal', 0], ['Bem passado', 0]] },
    Bebidas: { itens: [['Refrigerante lata', 700], ['Água', 500], ['Suco natural', 1200], ['Cerveja long neck', 1200]], opcoes: [['Sem gelo', 0], ['Com gelo', 0], ['Com limão', 0], ['Copo extra', 0]] },
    Doces: { itens: [['Pudim', 1400], ['Sorvete', 1200]], opcoes: [['Sem calda', 0], ['Para dividir', 0], ['Calda extra', 300]] },
  };
  Object.entries(cardapio).forEach(([nome, c], ordem) => {
    const id = banco.executar('INSERT INTO categorias (nome, setor_id, ordem, destacar) VALUES (?,?,?,?)', nome, setor, ordem, nome === 'Bebidas' ? 1 : 0).id;
    for (const [n, preco] of c.itens) banco.executar('INSERT INTO produtos (categoria_id, nome, preco) VALUES (?,?,?)', id, n, preco);
    for (const [n, preco] of c.opcoes) banco.executar('INSERT INTO opcoes (categoria_id, nome, preco) VALUES (?,?,?)', id, n, preco);
  });
  for (const [n, taxa] of [['Centro', 500], ['Bairro Modelo', 800], ['Vila Exemplo', 1000]]) banco.executar('INSERT INTO bairros (nome, taxa) VALUES (?,?)', n, taxa);
}
module.exports = { cardapioExemplo };
