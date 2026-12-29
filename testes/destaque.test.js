// Bebidas para não esquecer: a regra, a comanda, a tela Entregas, o aplicativo do motoboy e a ficha da categoria
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { abrir } = require('./apoio');
const Papel = require('../telas/papel.js');
const { MIGRACOES } = require('../servidor/banco');
const { criarDestaque, pareceBebida } = require('../servidor/destaque');

const foto = async (p, nome) => { if (process.env.FOTOS) { await p.waitForTimeout(300); await p.screenshot({ path: `${process.env.FOTOS}/${nome}.png` }); } };
const botao = (p, name) => p.getByRole('button', { name, exact: true });
let k = 0; const chave = () => `destaque-${String(++k).padStart(4, '0')}`;

test('a regra: categoria destacada, bebida dentro de combo e o que não é bebida', () => {
  let categorias = [{ id: 1, nome: 'Bebidas', destacar: 1, ativo: 1 }];
  const banco = { todos: (sql) => (sql.includes('FROM categorias') ? categorias : [{ id: 10, nome: 'Coca-Cola lata', categoria_id: 1, ativo: 1 }, { id: 11, nome: 'Chá gelado', categoria_id: 1, ativo: 1 }, { id: 30, nome: 'Pudim', categoria_id: 3, ativo: 1 }, { id: 20, nome: 'Combo', categoria_id: 2, ativo: 1 }]) };
  const d = criarDestaque(banco), i = (nome, qtd, detalhes = '', produto_id = null) => ({ nome, qtd, detalhes, produto_id }), nomes = (...x) => (d(x)?.itens || []).map((y) => `${y.qtd}x ${y.nome}`);
  assert.deepEqual(nomes(i('Coca-Cola lata', 2, 'Sem gelo', 10), i('Combo', 1, '', 20)), ['2x Coca-Cola lata']);
  assert.deepEqual(nomes(i('Coca-Cola lata', 1, '', 10), i('Combo', 3, 'Sem cebola, 2x Coca-Cola lata', 20)), ['7x Coca-Cola lata']); // soma com a avulsa
  assert.deepEqual(nomes(i('Combo', 1, 'CHÁ GELADO, Bacon extra', 20)), ['1x CHÁ GELADO']);
  assert.deepEqual(nomes(i('Guaraná Antarctica 2L', 1), i('Combo X-Burger + refri', 2)), ['1x Guaraná Antarctica 2L', '2x Combo X-Burger + refri']); // do iFood, sem produto ligado
  assert.deepEqual(nomes(i('X-Burger', 1, 'Sem refrigerante, Molho de vinho', 20), i('Salada', 1, 'Lavar com água')), []);
  assert.equal(d([i('Coca-Cola lata', 1, '', 10)]).titulo, 'NÃO ESQUEÇA A BEBIDA');
  categorias = [...categorias, { id: 3, nome: 'Doces', destacar: 1, ativo: 1 }]; assert.equal(d([i('Coca-Cola lata', 1, '', 10), i('Pudim', 1, '', 30)]).titulo, 'NÃO ESQUEÇA');
  categorias = []; assert.equal(d([i('Coca-Cola lata', 1, '', 10)]), null); // tudo desligado
  for (const n of ['Bebidas', 'BEBIDA', 'Sucos e refris', 'Cervejas', 'Refrigerantes', 'Águas']) assert.ok(pareceBebida(n), n); for (const n of ['Lanches', 'Pratos', 'Doces']) assert.ok(!pareceBebida(n), n);
});

test('quem já usa o programa: a categoria de bebida começa ligada', () => {
  const db = new DatabaseSync(':memory:'), i = MIGRACOES.findIndex((m) => String(m).includes('ADD COLUMN destacar'));
  assert.equal(i, 11, 'posição 12'); for (const m of MIGRACOES.slice(0, i)) if (typeof m === 'string') db.exec(m); else m(db);
  db.exec("INSERT INTO categorias (nome) VALUES ('Lanches'), ('Bebidas geladas')"); MIGRACOES[i](db);
  assert.deepEqual(db.prepare('SELECT nome, destacar FROM categorias').all().map((c) => [c.nome, c.destacar]), [['Lanches', 0], ['Bebidas geladas', 1]]);
});

async function pedido(a, itens) {
  const c = await a.admin('GET', '/cardapio'), bairro = (await a.admin('GET', '/bairros')).find((b) => b.nome === 'Centro');
  const cli = await a.admin('POST', '/clientes', { nome: `Cliente ${++k}`, telefone: `519${String(k).padStart(8, '0')}`, endereco: { rua: 'Rua do Centro', numero: '100', bairro_id: bairro.id } });
  return a.admin('POST', '/vendas', { chave: chave(), tipo: 'entrega', cliente_id: cli.id, endereco_id: cli.enderecos[0].id, forma_id: c.formas[0].id, itens: itens.map(([n, qtd]) => ({ produto_id: c.produtos.find((p) => p.nome === n).id, qtd })) });
}

test('comanda, tela Entregas e ficha da categoria', async () => {
  const a = await abrir({ largura: 1366, altura: 800, movimento: false }), p = a.pagina; p.setDefaultTimeout(8000);
  try {
    // Modelo salvo antes desta versão: a faixa entra sozinha, depois da data
    await a.admin('POST', '/ajustes', { modelo_motoboy: JSON.stringify(Papel.padrao('motoboy').filter((x) => x.id !== 'destaque').map((x) => (x.id === 'total' ? { ...x, t: 'e' } : x))) });
    const com = await pedido(a, [['X-Burger', 1], ['Refrigerante lata', 2], ['Suco natural', 1]]), sem = await pedido(a, [['X-Burger', 1]]);
    const linhas = async (v) => (await a.admin('GET', `/vendas/${v.id}/nota`)).linhas, faixa = (l) => l.filter((x) => x.fundo && !/COBRAR/.test(x.t)).map((x) => x.t);
    const l = await linhas(com); assert.deepEqual(faixa(l), ['NÃO ESQUEÇA A BEBIDA', '2x Refrigerante lata', '1x Suco natural']); assert.ok(l.findIndex((x) => x.fundo) < l.findIndex((x) => /^Cliente/.test(x.t))); assert.ok(l.some((x) => x.t === '2x Refrigerante lata' && x.direita)); // a linha normal continua
    assert.deepEqual(faixa(await linhas(sem)), []);
    await p.locator('.casca').waitFor(); await p.evaluate(() => { location.hash = 'entregas'; });
    const cartao = (v) => p.getByRole('article', { name: 'Pedido ' + v.id, exact: true }); await cartao(com).locator('.nao-esqueca', { hasText: '2x Refrigerante lata' }).waitFor(); assert.equal(await cartao(sem).locator('.nao-esqueca').count(), 0); await foto(p, 'destaque-entregas');
    await cartao(com).getByRole('button', { name: 'Imprimir a nota' }).click(); await p.getByRole('img', { name: 'Nota como vai sair no papel' }).getByText('NÃO ESQUEÇA A BEBIDA').waitFor(); await foto(p, 'destaque-nota'); if (process.env.FOTOS) await p.locator('.mi-papel').screenshot({ path: `${process.env.FOTOS}/destaque-comanda.png` }); await p.keyboard.press('Escape');
    // A ficha da categoria: categoria nova de bebida já vem em Sim, e dá para desligar
    await p.evaluate(() => { location.hash = 'ajustes/cardapio'; }); await botao(p, 'Categorias').click(); await p.getByText('Em destaque na entrega').waitFor(); await botao(p, 'Nova categoria').click();
    const sim = p.getByRole('group', { name: 'Destacar na entrega?' }).getByRole('button', { name: 'Sim' }), ligado = () => sim.getAttribute('aria-pressed');
    assert.equal(await ligado(), 'false'); await p.getByLabel('Nome').fill('Cervejas'); assert.equal(await ligado(), 'true'); await foto(p, 'destaque-categoria'); await botao(p, 'Salvar').click(); await botao(p, 'Agora não').click();
    const cats = async () => Object.fromEntries((await a.admin('GET', '/ajustes')).categorias.map((c) => [c.nome, c.destacar])); assert.deepEqual(await cats(), { Lanches: 0, Pratos: 0, Bebidas: 1, Doces: 0, Cervejas: 1 });
    await p.getByRole('button', { name: /Mudar Bebidas/ }).click(); await p.getByRole('group', { name: 'Destacar na entrega?' }).getByRole('button', { name: 'Não' }).click(); await botao(p, 'Salvar').click(); await p.getByRole('dialog').waitFor({ state: 'detached' }); assert.equal((await cats()).Bebidas, 0);
    assert.deepEqual(faixa(await linhas(com)), []); assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});

test('motoboy: vê a bebida na lista e confere antes de sair', async () => {
  const a = await abrir({ papel: 'motoboy', largura: 360, altura: 640, movimento: false }), p = a.pagina; p.setDefaultTimeout(8000);
  try {
    const com = await pedido(a, [['X-Burger', 1], ['Refrigerante lata', 2]]), sem = await pedido(a, [['X-Burger', 1]]), caixa = (v) => p.getByRole('checkbox', { name: 'Pedido ' + v.id });
    await caixa(com).locator('.nao-esqueca').waitFor(); await foto(p, 'destaque-motoboy-lista');
    await caixa(com).click(); await caixa(sem).click(); await botao(p, 'Sair com 2 pedidos').click(); const j = p.getByRole('dialog', { name: 'Pegou tudo?' }); await j.getByText('2x Refrigerante lata').waitFor(); assert.equal(await j.locator('.nao-esqueca').count(), 1); await foto(p, 'destaque-motoboy-conferir');
    assert.equal((await a.admin('GET', '/entregas')).filter((v) => v.entrega_status === 'rua').length, 0); // ainda não saiu
    await botao(p, 'Peguei tudo, sair').click(); await p.getByText('Sua rota: faltam 2 entregas').waitFor(); await j.waitFor({ state: 'detached' }); await foto(p, 'destaque-motoboy-rota');
    // Sem bebida, sai direto
    const outro = await pedido(a, [['X-Burger', 1]]); await p.getByRole('button', { name: /^Levar mais pedidos/ }).click(); await caixa(outro).click(); await botao(p, 'Sair com 1 pedido').click(); await p.getByText('Sua rota: faltam 3 entregas').waitFor();
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});
