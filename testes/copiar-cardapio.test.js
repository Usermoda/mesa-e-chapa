// Copiar o cardápio do iFood, da 99Food e de uma planilha, com empresas de mentira. Nenhum dado aqui é de verdade.
const test = require('node:test');
const assert = require('node:assert/strict');
const { abrir } = require('./apoio');
const { criarIntegracoes } = require('../servidor/integracoes');
const { traduzirPlanilha, enderecoDeFoto } = require('../servidor/copiar-cardapio');

const tirar = async (p, nome) => { if (process.env.FOTOS) { await p.waitForTimeout(200); await p.screenshot({ path: `${process.env.FOTOS}/copiar-${nome}.png` }); } };
const ok = (corpo, status = 200) => new Response(JSON.stringify(corpo), { status });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

// ---------- As duas empresas de mentira, no formato da documentação oficial ----------
const DADOS_IFOOD = {
  lanches: {
    items: [
      { id: 'i1', type: 'DEFAULT', status: 'AVAILABLE', price: { value: 30 }, index: 0, productId: 'p1', externalCode: 'APP-1', contextModifiers: [{ catalogContext: 'DEFAULT', price: { value: 32.9 } }, { catalogContext: 'INDOOR', price: { value: 20 } }] },
      { id: 'i2', type: 'DEFAULT', status: 'UNAVAILABLE', price: { value: 25, originalValue: 35 }, index: 1, productId: 'p2' },
      { id: 'i3', type: 'PIZZA', status: 'AVAILABLE', price: { value: 50 }, index: 2, productId: 'p3' }],
    products: [
      { id: 'p1', name: 'X-Novidade', description: 'Pão,\n carne e queijo', imagePath: 'dono/foto.png', optionGroups: [{ id: 'g1', min: 1 }] }, { id: 'p2', name: 'X-Burger', imagePath: 'dono/ruim.png' }, { id: 'p3', name: 'Pizza grande' },
      { id: 'p4', name: 'Bacon' }, { id: 'p5', name: 'Cheddar' }],
    optionGroups: [{ id: 'g1', name: 'Adicionais', status: 'AVAILABLE', optionIds: ['o1', 'o2'] }],
    options: [{ id: 'o1', status: 'AVAILABLE', productId: 'p4', price: { value: 5.5 } }, { id: 'o2', status: 'UNAVAILABLE', productId: 'p5', price: { value: 4 } }],
  },
  sucos: { items: [{ id: 'i5', type: 'DEFAULT', status: 'AVAILABLE', price: { value: 9 }, productId: 'p6' }], products: [{ id: 'p6', name: 'Suco da casa' }], optionGroups: [], options: [] },
};
const DADOS_99 = {
  categories: [{ category_name: 'Porções', app_item_ids: ['a1', 'a2'], priority: 1 }],
  items: [{ app_item_id: 'a1', item_name: 'Batata frita', short_desc: 'Meio quilo', price: 2850, status: 1, is_sold_separately: true, app_modifier_group_ids: ['m1'] }, { app_item_id: 'a2', item_name: 'Cheddar', price: 400, status: 1, is_sold_separately: false }],
  modifier_groups: [{ app_modifier_group_id: 'm1', modifier_group_name: 'Molhos', is_required: 2, quantity_min_permitted: 0, app_mg_items: [{ app_item_id: 'a2', price: 350 }] }],
};
function empresas() {
  const chamadas = [], muda = { errno: 0 };
  const buscar = async (endereco, o = {}) => {
    const u = new URL(endereco); chamadas.push({ rota: `${o.method || 'GET'} ${u.hostname}${u.pathname}`, busca: u.search });
    if (u.hostname === 'static-images.ifood.com.br') return u.pathname.endsWith('/dono/foto.png') ? new Response(PNG) : new Response('<html>nada</html>');
    if (u.pathname.endsWith('/oauth/token')) return ok({ accessToken: 't', access_token: 't', expiresIn: 3600 });
    if (u.pathname.endsWith('/catalogs')) return ok([{ catalogId: 'salao', context: ['INDOOR'] }, { catalogId: 'entrega', context: ['DEFAULT'] }]);
    if (u.pathname.endsWith('/catalogs/entrega/categories')) return ok([{ id: 'lanches', name: 'Lanches', template: 'DEFAULT' }, { id: 'sucos', name: 'Sucos', template: 'DEFAULT' }]);
    if (/\/categories\/\w+\/items$/.test(u.pathname)) return ok(DADOS_IFOOD[u.pathname.split('/').at(-2)]);
    if (u.pathname.endsWith('/authtoken/get')) return ok(muda.errno ? { errno: muda.errno } : { errno: 0, data: { auth_token: 'acesso', token_expiration_time: Date.now() / 1000 + 86400 } });
    if (u.pathname.endsWith('/authtoken/refresh')) return ok({ errno: 0 });
    if (u.pathname.endsWith('/item/item/list')) return ok({ errno: 0, data: DADOS_99 });
    if (u.pathname.endsWith('events:polling')) return ok([{ id: 'e1', fullCode: 'PLACED', orderId: 'p1' }]); if (u.pathname.endsWith('/orders/p1')) return ok({ id: 'p1', displayId: '1', orderType: 'TAKEOUT', items: [] });
    return ok({}, 404);
  };
  return { chamadas, muda, buscar };
}
const IFOOD = { ativo: false, campos: { cliente_id: 'a', cliente_segredo: 'segredo-inventado', loja: 'loja-1' } };
const da99 = { ativo: false, campos: { cliente_id: 'app1_loja9', cliente_segredo: 'segredo-inventado', loja: 'loja9' } };
const falha = (promessa, trecho) => assert.rejects(promessa, (e) => trecho.test(e.message));
const iniciar = async (t, opcoes = {}) => { const e = empresas(), a = await abrir({ movimento: false, ...opcoes, sistema: { integracoes: { buscar: e.buscar, intervalo: 3600e3 } } }); t.after(a.fechar); a.pagina.setDefaultTimeout(10_000); return { a, e, p: a.pagina, produtos: async () => (await a.admin('GET', '/ajustes')).produtos }; };
const achar = (r, nome) => r.categorias.flatMap((c) => c.produtos).find((x) => x.nome === nome);

test('iFood: lê sem gravar nada, depois copia só o que foi marcado', async (t) => {
  const { a, e, produtos } = await iniciar(t);
  await falha(a.admin('POST', '/copiar-cardapio/ler/ifood'), /Faltam os dados de acesso do iFood/);
  await a.admin('POST', '/integracoes/ifood', IFOOD); // guardar os dados basta: não precisa ligar os pedidos
  assert.deepEqual((await a.admin('GET', '/copiar-cardapio')).map((x) => [x.canal, x.liberado, x.pronto]), [['ifood', true, true], ['99food', true, false]]);
  const antes = await produtos(), r = await a.admin('POST', '/copiar-cardapio/ler/ifood'); assert.deepEqual(await produtos(), antes, 'ler não grava');
  const novo = achar(r, 'X-Novidade'), velho = achar(r, 'X-Burger');
  assert.equal(novo.preco, 3290, 'vale o preço da entrega'); assert.equal(novo.descricao, 'Pão, carne e queijo'); assert.deepEqual(novo.opcoes, [{ nome: 'Bacon', preco: 550 }]); assert.equal(novo.existe, null);
  assert.match(novo.avisos.join(' '), /obrigatório escolher em "Adicionais".*1 opção pausada/); assert.equal(velho.preco, 3500, 'preço cheio, sem a promoção'); assert.ok(velho.existe); assert.equal(velho.disponivel, 0);
  assert.deepEqual(r.fora.map((f) => f.nome), ['Pizza grande']); assert.deepEqual(r.categorias.map((c) => [c.nome, c.nova]), [['Lanches', false], ['Sucos', true]]);
  assert.ok(e.chamadas.every((c) => c.rota.startsWith('GET') || c.rota.endsWith('/token')), 'nunca muda nada lá no aplicativo');
  const setor = (await a.admin('GET', '/ajustes')).setores.at(-1).id, f = await a.admin('POST', '/copiar-cardapio/' + r.leitura, { produtos: [novo.n, achar(r, 'Suco da casa').n], setores: { Sucos: setor } });
  assert.deepEqual([f.criados, f.mudados, f.pulados], [2, 0, 0]); assert.deepEqual(f.fotos.map((x) => x.n), [novo.n]);
  const depois = await a.admin('GET', '/ajustes'), x = depois.produtos.find((y) => y.nome === 'X-Novidade'); assert.equal(x.preco, 3290); assert.equal(x.codigo, 'APP-1');
  assert.equal(depois.produtos.find((y) => y.nome === 'X-Burger').preco, antes.find((y) => y.nome === 'X-Burger').preco, 'o que não foi marcado não muda');
  assert.equal(depois.categorias.find((c) => c.nome === 'Sucos').setor_id, setor);
  // Copiar de novo não repete o produto nem a opção
  const r2 = await a.admin('POST', '/copiar-cardapio/ler/ifood'), n2 = achar(r2, 'X-Novidade'); assert.ok(n2.existe); await a.admin('POST', '/copiar-cardapio/' + r2.leitura, { produtos: [n2.n] });
  const fim = await a.admin('GET', '/ajustes'); assert.equal(fim.produtos.filter((y) => y.nome === 'X-Novidade').length, 1); assert.equal(a.servidor.banco.todos('SELECT * FROM opcoes WHERE ativo = 1 AND produto_id = ?', x.id).length, 1);
  await falha(a.admin('POST', '/copiar-cardapio/ler/uber'), /Escolha de onde vem/); await falha(a.admin('POST', '/copiar-cardapio/c0', { produtos: [0] }), /venceu/);
});

test('99Food: usa o acesso próprio do cardápio, guarda o acesso e explica quando ele vence', async (t) => {
  const { a, e } = await iniciar(t); await a.admin('POST', '/integracoes/99food', da99); e.muda.errno = 10102;
  await falha(a.admin('POST', '/copiar-cardapio/ler/99food'), /Espere 2 minutos/); assert.ok(e.chamadas.some((c) => c.rota.endsWith('/authtoken/refresh')));
  e.muda.errno = 0; const r = await a.admin('POST', '/copiar-cardapio/ler/99food'); await a.admin('POST', '/copiar-cardapio/ler/99food');
  assert.equal(e.chamadas.filter((c) => c.rota.endsWith('/authtoken/get')).length, 2, 'o segundo pedido usa o acesso guardado');
  const d = new URLSearchParams(e.chamadas.at(0).busca); assert.equal(d.get('app_id'), 'app1'); assert.equal(d.get('app_shop_id'), 'loja9');
  assert.deepEqual(r.categorias.map((c) => [c.nome, c.produtos.map((x) => [x.nome, x.preco, x.opcoes])]), [['Porções', [['Batata frita', 2850, [{ nome: 'Cheddar', preco: 350 }]]]]]);
  assert.ok(!JSON.stringify(r).includes('segredo-inventado'));
});

test('módulo fora do plano: não liga, não copia e não recebe pedido novo; o Zé Delivery espera', async (t) => {
  const { a, e } = await iniciar(t); let temModulo = () => true;
  const i = criarIntegracoes(a.servidor.banco, { receberExterno: () => assert.fail('não devia receber') }, () => {}, { buscar: e.buscar, intervalo: 3600e3, temModulo: (n) => temModulo(n) }); t.after(() => i.parar());
  i.salvar('ifood', { ...IFOOD, ativo: true }); temModulo = (n) => n !== 'ifood'; await i.rodada(); await i.rodada(); assert.ok(e.chamadas.some((c) => c.rota.endsWith('events:polling'))); assert.ok(!e.chamadas.some((c) => c.rota.endsWith('/acknowledgment')), 'o pedido não some: fica lá no aplicativo');
  assert.throws(() => i.salvar('ifood', { ...IFOOD, ativo: true }), /não faz parte do seu plano/); await falha(i.lerCardapio('ifood', () => assert.fail('não devia ler')), /não faz parte do seu plano/);
  assert.deepEqual(i.paraCopiar().map((x) => x.liberado), [false, true]); assert.equal(i.listar().find((x) => x.canal === 'ifood').liberado, false);
  temModulo = () => true; i.salvar('ze_delivery', { campos: { loja: 'l', cliente_id: 'a', cliente_segredo: 'b' } }); assert.throws(() => i.salvar('ze_delivery', { ativo: true }), /Zé Delivery: ainda não pode ser ligado/);
});

test('planilha: aceita Excel, CSV e preço escrito de vários jeitos, e diz o que não entendeu', () => {
  const r = traduzirPlanilha('\uFEFFCategoria;Produto;Preço;Descrição;Código;Opções\r\nLanches;"X; ""duplo""";R$ 1.028,50;Bom;7;Sem cebola | Bacon=5,00 | Ovo=abc\r\nLanches;Sem preço;;;;\r\nLanches;Errado;dez;;;\r\n;Solto;6.5;;;\r\n;;5,00;;;');
  assert.deepEqual(r.categorias.map((c) => [c.nome, c.produtos.map((p) => [p.nome, p.preco])]), [['Lanches', [['X; "duplo"', 102850]]], ['Outros', [['Solto', 650]]]]);
  assert.deepEqual(r.categorias[0].produtos[0].opcoes, [{ nome: 'Sem cebola', preco: 0 }, { nome: 'Bacon', preco: 500 }]); assert.match(r.categorias[0].produtos[0].avisos[0], /Ovo=abc/); assert.equal(r.fora.length, 3);
  assert.equal(traduzirPlanilha('Produto\tValor\nSuco, natural\t7,00').categorias[0].produtos[0].nome, 'Suco, natural'); assert.throws(() => traduzirPlanilha('X-Burger;28'), /nomes das colunas/);
  for (const u of ['http://a.com/x', 'https://127.0.0.1/x', 'https://localhost/x', 'https://casa.local/x', 'https://a.com:8090/x', 'file:///x']) assert.equal(enderecoDeFoto(u), null, u);
});

const semRolagem = async (p, onde) => assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('html, dialog, .janela-meio, .janela-pe, .tela-topo, .tela-meio, .aj-corpo, .cartao, .botao')].filter((e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).map((e) => e.className || e.tagName)), [], 'rolagem para o lado: ' + onde);
for (const [largura, altura] of [[1366, 700], [360, 640]]) test(`tela Copiar cardápio (${largura}x${altura})`, async (t) => {
  const { a, p, produtos } = await iniciar(t, { largura, altura }), botao = (n) => p.getByRole('button', { name: n, exact: true });
  await a.admin('POST', '/integracoes/ifood', IFOOD); await p.locator('.casca').waitFor(); await p.evaluate(() => { location.hash = 'ajustes/cardapio'; });
  await botao('Copiar cardápio').waitFor(); await semRolagem(p, 'cardápio'); await tirar(p, `cardapio-${largura}`);
  await botao('Copiar cardápio').click(); await botao('Preencher os dados do 99Food').waitFor(); await semRolagem(p, 'origens'); await tirar(p, `origens-${largura}`);
  await botao('Buscar no iFood').click(); await p.getByText('Não vieram').waitFor(); await semRolagem(p, 'conferir'); await tirar(p, `conferir-${largura}`);
  assert.equal(await p.getByRole('checkbox', { name: /X-Novidade/ }).isChecked(), true); assert.equal(await p.getByRole('checkbox', { name: /X-Burger/ }).isChecked(), false);
  // A foto boa entra; a que não é foto é contada e não atrapalha
  await p.getByRole('checkbox', { name: /X-Burger/ }).check(); await botao('Copiar 3 produtos').click(); await p.getByText('1 foto não veio').waitFor(); await semRolagem(p, 'fim'); await tirar(p, `fim-${largura}`);
  await botao('Pronto').click(); await p.getByText('X-Novidade').first().waitFor(); assert.ok((await produtos()).find((x) => x.nome === 'X-Novidade').foto);
  // Planilha: arquivo do Excel antigo (acentos em windows-1252)
  await botao('Copiar cardápio').click(); await botao('Usar uma planilha').click(); await p.getByLabel('Arquivo da planilha').setInputFiles({ name: 'c.csv', mimeType: 'text/csv', buffer: Buffer.from('Categoria;Produto;Preço\nPorções;Pão de alho;12,00', 'latin1') });
  await semRolagem(p, 'planilha'); await tirar(p, `planilha-${largura}`); await botao('Conferir').click(); await p.getByText('Pão de alho').waitFor(); await botao('Copiar 1 produto').click(); await botao('Pronto').click();
  assert.equal((await produtos()).find((x) => x.nome === 'Pão de alho').preco, 1200);
  await p.evaluate(() => { location.hash = 'ajustes/aplicativos'; }); await p.getByText('Em espera', { exact: true }).waitFor(); await semRolagem(p, 'aplicativos'); await tirar(p, `aplicativos-${largura}`);
  assert.deepEqual(a.erros, []);
});
