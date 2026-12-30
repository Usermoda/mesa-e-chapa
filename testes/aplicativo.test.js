// Aplicativo do cliente (Android e iPhone): o que o servidor aceita dele, e qual loja do mesmo dono ele indica
const test = require('node:test');
const assert = require('node:assert/strict');
const { loja, franquia } = require('./apoio-lojas');

const APP = { Origin: 'https://localhost', 'Content-Type': 'application/json' };
const perguntar = async (l, corpo) => (await fetch(l.publico + '/api/atende', { method: 'POST', headers: APP, body: JSON.stringify(corpo) })).json();

test('o servidor só abre a porta para o aplicativo, e troca o cookie por um código no corpo', async (t) => {
  const l = await loja(t, { rua: 'Rua do Centro', casa: 'https://centro.exemplo.com', bairros: [['Centro Histórico', 500]] });
  for (const origem of ['https://localhost', 'capacitor://localhost']) {
    const r = await fetch(l.publico + '/api/loja', { headers: { Origin: origem } }); assert.equal(r.headers.get('access-control-allow-origin'), origem); assert.match(r.headers.get('vary'), /Origin/);
    assert.equal(r.headers.get('access-control-allow-credentials'), null);
  }
  for (const origem of ['https://site-qualquer.com', 'http://localhost', 'null']) assert.equal((await fetch(l.publico + '/api/loja', { headers: { Origin: origem } })).headers.get('access-control-allow-origin'), null);
  assert.equal((await fetch(l.publico + '/api/loja')).headers.get('access-control-allow-origin'), null);
  const pre = await fetch(l.publico + '/api/pedidos', { method: 'OPTIONS', headers: { Origin: 'capacitor://localhost', 'Access-Control-Request-Method': 'POST' } });
  assert.equal(pre.status, 204); assert.match(pre.headers.get('access-control-allow-headers'), /X-Aparelho/i);
  assert.equal((await fetch(l.url + '/api/ajustes', { headers: { Origin: 'https://localhost' } })).headers.get('access-control-allow-origin'), null, 'o sistema interno não abre para o aplicativo');

  const dados = await (await fetch(l.publico + '/api/loja')).json(), x = dados.produtos.find((p) => p.nome === 'X-Burger'), b = dados.bairros[0];
  assert.equal(dados.rede, null, 'uma loja só não vira lista');
  const pedido = { chave: 'aplicativo-00001', tipo: 'entrega', nome: 'Cliente Inventado', telefone: '51988880000', endereco: { rua: 'Rua do Centro', numero: '50', bairro_id: b.id }, forma_id: dados.formas[0].id, troco_para: 0, recado: '', itens: [{ produto_id: x.id, qtd: 1, opcoes: [], obs: '' }], total: x.preco + b.taxa };
  const r = await fetch(l.publico + '/api/pedidos', { method: 'POST', headers: APP, body: JSON.stringify(pedido) }), j = await r.json();
  assert.equal(r.status, 200, j.erro); assert.equal(r.headers.get('set-cookie'), null); assert.match(j.aparelho, /^[\w-]{20,}$/);
  // O navegador comum continua no cookie, sem ver o código
  const w = await fetch(l.publico + '/api/pedidos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...pedido, chave: 'aplicativo-00002' }) });
  assert.match(w.headers.get('set-cookie'), /HttpOnly/); assert.equal((await w.json()).aparelho, undefined);
});

test('lojas do mesmo dono: cada uma sabe da outra, e a mais perto é a que tem menos quilômetros', async (t) => {
  const { centro, jardim } = await franquia(t);
  const [a, b] = await Promise.all([centro, jardim].map(async (l) => (await (await fetch(l.publico + '/api/loja')).json()).rede));
  assert.deepEqual(a, b); assert.equal(a.marca, 'Lancheria Exemplo'); assert.deepEqual(a.lojas.map((l) => [l.nome, l.casa]), [['Centro', 'https://centro.exemplo.com'], ['Jardim', 'https://jardim.exemplo.com']]);
  assert.ok(a.lojas.every((l) => l.lat < -29 && l.lng < -50)); assert.match(a.id, /^[0-9a-f]{16}$/);
  assert.doesNotMatch(JSON.stringify(a), /chave|token|resumo|vendas|localhost/, 'nada interno vai para o cliente');

  // As duas entregam no Jardim Teste, e a de lá está mais perto
  const no = { rua: 'sete de setembro', numero: '100', cidade: a.lojas[0].cidade }, [c, j] = await Promise.all([centro, jardim].map((l) => perguntar(l, no)));
  assert.deepEqual([c.aberto, c.entrega, c.taxa, j.aberto, j.entrega, j.taxa], [true, true, 900, true, true, 300]); assert.ok(j.km < c.km, `${j.km} < ${c.km}`); assert.ok(j.bairro_id && c.bairro_id);
  // No Centro Histórico só a do Centro entrega
  const la = { rua: 'Rua do Centro', numero: '50' }; assert.equal((await perguntar(centro, la)).entrega, true); assert.equal((await perguntar(jardim, la)).entrega, false);
  assert.deepEqual([(await perguntar(centro, { rua: 'Rua Que Não Existe', numero: '1' })).entrega, (await perguntar(centro, { ...la, cidade: 'Outra Cidade - RS' })).entrega], [null, null]);
  assert.equal((await perguntar(jardim, {})).aberto, true); assert.equal((await perguntar(jardim, {})).km, undefined);

  // Desligar o cardápio de uma, ou desligar a filial, desfaz a lista
  await jardim.api('POST', '/ajustes', { online_ligado: '0' }); await jardim.api('POST', '/matriz/agora');
  for (const l of [centro, jardim]) assert.equal((await (await fetch(l.publico + '/api/loja')).json()).rede, null);
});
