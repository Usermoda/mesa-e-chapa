// O número do pedido volta para o 1 todo dia, sem confundir com os pedidos de antes
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { abrirBanco, MIGRACOES } = require('../servidor/banco');
const { criarSequencia } = require('../servidor/sequencia');
const { abrir } = require('./apoio');

const foto = async (a, nome) => { if (process.env.CAPTURAS) { await a.pagina.waitForTimeout(300); await a.pagina.screenshot({ path: `${process.env.CAPTURAS}/sequencia-${nome}.png` }); } };
let k = 0; const chave = () => `seq-${String(++k).padStart(6, '0')}`;
const vender = (a, tipo = 'balcao', dados = {}) => a.admin('POST', '/vendas', { chave: chave(), tipo, itens: [{ produto_id: 1, qtd: 1 }], ...dados });
// Faz de conta que tudo o que já existe é de dois dias atrás
const passaramDias = (a) => a.servidor.banco.executar("UPDATE vendas SET aberta_em = datetime(aberta_em, '-2 days')");
async function comCliente(a) {
  const b = (await a.admin('GET', '/bairros'))[0], c = await a.admin('POST', '/clientes', { nome: 'Cliente Inventado', telefone: '51911110000', endereco: { rua: 'Rua do Centro', numero: '100', bairro_id: b.id } });
  return (tipo = 'entrega') => vender(a, tipo, { cliente_id: c.id, endereco_id: c.enderecos[0].id, forma_id: 1 });
}

test('a hora da virada: a noite inteira fica na mesma sequência', (t) => {
  const banco = abrirBanco(':memory:'), s = criarSequencia(banco); t.after(() => banco.fechar());
  banco.executar("INSERT INTO funcionarios (id, nome, papel, pin_hash) VALUES (1, 'A', 'admin', 'x')");
  t.mock.timers.enable({ apis: ['Date'] });
  const as = (x) => t.mock.timers.setTime(new Date(x).getTime()), texto = (x) => x.replace('T', ' ');
  const vende = (x) => { as(x); const n = s.proximo(); banco.executar("INSERT INTO vendas (tipo, funcionario_id, aberta_em, numero) VALUES ('balcao', 1, ?, ?)", texto(x), n); return n; };
  assert.deepEqual(['2026-12-28T19:00:00', '2026-12-28T23:59:59', '2026-12-29T00:00:00', '2026-12-29T04:59:59', '2026-12-29T05:00:00', '2026-12-29T12:00:00'].map(vende), [1, 2, 3, 4, 1, 2]);
  as('2027-01-01T03:00:00'); assert.equal(s.inicio(), '2026-12-31 05:00:00'); // vira também o mês e o ano
  // Como cada um aparece às 12:00 do dia 29
  as('2026-12-29T12:00:00'); const mostra = (numero, aberta_em) => s.rotulo({ numero, aberta_em });
  assert.equal(mostra(2, '2026-12-29 12:00:00'), '2'); assert.equal(mostra(2, '2026-12-28 23:59:59'), '2 (28/12)'); assert.equal(mostra(4, '2026-12-29 04:59:59'), '4 (04:59)'); assert.equal(mostra(0, '2026-12-28 10:00:00'), '');
  // Mudar o horário no meio do dia não repete número
  banco.salvarConfig({ zerar_hora: '11:00' }); assert.equal(vende('2026-12-29T12:01:00'), 3);
  // Ao abrir o caixa. Com o caixa fechado, segue a sequência do último
  banco.salvarConfig({ zerar_pedidos: 'caixa' }); assert.equal(vende('2026-12-29T12:02:00'), 7 + 1 - 3); // sem nenhum caixa, segue do maior
  banco.executar("INSERT INTO caixas (aberto_em, aberto_por, valor_inicial, fechado_em) VALUES ('2026-12-29 13:00:00', 1, 0, '2026-12-29 14:00:00')");
  assert.deepEqual(['2026-12-29T13:30:00', '2026-12-30T08:00:00'].map(vende), [1, 2]);
});

test('atualizar de uma versão anterior: os pedidos antigos ficam com o número que tinham', () => {
  const db = new DatabaseSync(':memory:'), i = MIGRACOES.findIndex((m) => String(m).includes('ADD COLUMN numero'));
  assert.equal(i, 12, 'posição 13'); for (const m of MIGRACOES.slice(0, i)) if (typeof m === 'string') db.exec(m); else m(db);
  db.exec(`INSERT INTO funcionarios (id, nome, papel, pin_hash) VALUES (1, 'A', 'admin', 'x'); INSERT INTO vendas (id, tipo, funcionario_id, aberta_em) VALUES (41, 'mesa', 1, '2026-12-28 10:00:00'), (57, 'entrega', 1, '2026-12-28 11:00:00');
    INSERT INTO impressoes (titulo, impressora, conteudo, em) VALUES ('Cozinha: Entrega 57', 'X', '[]', '2026-12-28 11:00:00'), ('Cozinha: Mesa 4', 'X', '[]', '2026-12-28 11:00:00')`);
  MIGRACOES[i](db);
  assert.deepEqual(db.prepare('SELECT numero FROM vendas ORDER BY id').all().map((v) => v.numero), [41, 57]);
  assert.deepEqual(db.prepare('SELECT venda_id FROM impressoes ORDER BY id').all().map((v) => v.venda_id), [57, null]);
});

test('balcão, delivery e aplicativo na mesma sequência, a mesa fora dela, e a data no pedido de antes', async (t) => {
  const papeis = [], a = await abrir({ movimento: false }); t.after(a.fechar); a.servidor.impressao.definirImpressora(async (i, html) => { papeis.push(html); }); a.pagina.setDefaultTimeout(15000);
  await a.admin('POST', '/mesas/3/pedido', { chave: chave(), itens: [{ produto_id: 1, qtd: 1 }] });
  const pedir = await comCliente(a), externo = (id) => a.servidor.vendas.receberExterno({ canal: 'iFood', id, numero: '4821', tipo: 'entrega', cliente: 'Cliente App', telefone: '', endereco: 'Rua A, 1', bairro: 'Centro', taxa: 0, total: 2800, pago_online: 2800, pagamento: 'Já pago', troco_para: 0, recado: '', itens: [{ nome: 'X-Burger', codigo: '', qtd: 1, preco: 2800, detalhes: '' }] });
  const antigo = await pedir(); assert.deepEqual([antigo.rotulo, (await vender(a)).rotulo, (await pedir('retirada')).rotulo, externo('x1').rotulo], ['1', '2', '3', '4']);
  passaramDias(a);
  const novo = await pedir(); assert.notEqual(novo.id, antigo.id); assert.deepEqual([novo.numero, novo.rotulo, externo('x2').rotulo], [1, '1', '2']);
  const velho = await a.admin('GET', '/vendas/' + antigo.id), [, mes, dia] = velho.aberta_em.slice(0, 10).split('-'); assert.equal(velho.rotulo, `1 (${dia}/${mes})`);
  // No papel e na tela, os dois pedidos 1 são diferentes
  papeis.length = 0; await a.admin('POST', `/vendas/${antigo.id}/imprimir`, {}); await a.admin('POST', `/vendas/${novo.id}/imprimir`, {}); for (let i = 0; i < 60 && papeis.length < 2; i++) await a.pagina.waitForTimeout(50);
  assert.match(papeis[0], new RegExp(`ENTREGA 1 \\(${dia}/${mes}\\)`)); assert.match(papeis[1], /ENTREGA 1</);
  await a.pagina.evaluate(() => { location.hash = 'entregas'; }); for (const v of [velho, novo]) await a.pagina.getByRole('article', { name: 'Pedido ' + v.rotulo, exact: true }).waitFor(); await foto(a, 'entregas');
  assert.deepEqual(a.erros, []);
});

test('papel que não saiu: acha o pedido certo mesmo com número repetido', async (t) => {
  const a = await abrir({ movimento: false }); t.after(a.fechar); a.servidor.impressao.definirImpressora(async () => { throw new Error('Sem papel'); });
  const p = (id) => ({ canal: 'iFood', id, numero: '1', tipo: 'entrega', cliente: 'C', telefone: '', endereco: 'Rua A, 1', bairro: 'Centro', taxa: 0, total: 2800, pago_online: 2800, pagamento: 'Já pago', troco_para: 0, recado: '', itens: [{ nome: 'X-Burger', codigo: '', qtd: 1, preco: 2800, detalhes: '' }] });
  a.servidor.vendas.receberExterno(p('a')); passaramDias(a); const v = a.servidor.vendas.receberExterno(p('b')); assert.equal(v.numero, 1);
  a.servidor.vendas.andarEntrega(v.id, 'cozinha'); let l = []; for (let i = 0; i < 60 && !l.length; i++) { await a.pagina.waitForTimeout(50); l = await a.admin('GET', '/impressoes/cozinha'); }
  assert.deepEqual(l.map((i) => i.titulo), ['Cozinha: Entrega 1']); a.servidor.vendas.andarEntrega(v.id, 'rua'); assert.deepEqual(await a.admin('GET', '/impressoes/cozinha'), []);
});

test('motoboy: o número digitado acha o pedido de agora, e o código acha o do papel', async (t) => {
  const a = await abrir({ papel: 'motoboy', largura: 360, altura: 640, movimento: false }), p = a.pagina; t.after(a.fechar); p.setDefaultTimeout(15000);
  const pedir = await comCliente(a), antigo = await pedir(); passaramDias(a); const novo = await pedir(); assert.equal(antigo.numero, novo.numero);
  const velho = (await a.admin('GET', '/vendas/' + antigo.id)).rotulo, caixa = (nome) => p.getByRole('checkbox', { name: 'Pedido ' + nome, exact: true });
  await caixa(velho).waitFor(); await caixa('1').waitFor();
  await p.getByRole('button', { name: 'Escanear comandas' }).click(); await p.getByLabel('Ou digite o número do pedido').fill('1'); await p.getByRole('button', { name: 'Marcar', exact: true }).click();
  await p.getByText(`Pedido 1 marcado. 1 no total. Atenção: também há o pedido ${velho}. Confira o endereço.`).waitFor(); await foto(a, 'motoboy-digitado');
  await p.getByRole('button', { name: 'Pronto (1 pedido)' }).click(); assert.equal(await caixa('1').getAttribute('aria-checked'), 'true'); assert.equal(await caixa(velho).getAttribute('aria-checked'), 'false');
  await p.evaluate((id) => location.replace('#levar-' + id), antigo.id); await p.getByText(`Pedido ${velho} marcado. 2 no total.`).waitFor(); assert.equal(await caixa(velho).getAttribute('aria-checked'), 'true');
  // Já saiu com o de agora: digitar o número de novo pega o outro, que ainda espera
  await caixa(velho).click(); await p.getByRole('button', { name: 'Sair com 1 pedido' }).click(); await p.getByText('Sua rota: falta 1 entrega').waitFor(); assert.equal((await a.admin('GET', '/vendas/' + novo.id)).entrega_status, 'rua');
  assert.deepEqual(a.erros, []);
});

for (const [largura, altura] of [[1280, 720], [360, 640]]) test(`Ajustes: escolhe quando o número volta para o 1 (${largura}x${altura})`, async (t) => {
  const a = await abrir({ movimento: false, largura, altura }), p = a.pagina; t.after(a.fechar); p.setDefaultTimeout(15000); const cfg = async () => (await a.admin('GET', '/ajustes')).config;
  await p.evaluate(() => { location.hash = 'ajustes/caixa'; }); const hora = p.getByLabel('Horário da virada'), quando = p.getByLabel('Quando volta para o 1'); await hora.waitFor(); assert.equal(await hora.inputValue(), '05:00');
  await hora.fill('06:30'); await quando.scrollIntoViewIfNeeded(); await foto(a, 'ajustes-' + largura); await p.getByRole('button', { name: 'Salvar', exact: true }).click(); await p.getByText('Tudo salvo').waitFor(); assert.equal((await cfg()).zerar_hora, '06:30');
  await quando.selectOption('caixa'); await p.getByText('Quem abre o caixa mais de uma vez por dia').waitFor(); assert.equal(await hora.count(), 0); await p.getByRole('button', { name: 'Salvar', exact: true }).click(); await p.getByText('Tudo salvo').waitFor(); assert.equal((await cfg()).zerar_pedidos, 'caixa');
  for (const ruim of [{ zerar_hora: '' }, { zerar_hora: '24:00' }, { zerar_hora: '5:00' }, { zerar_pedidos: 'x' }]) await assert.rejects(a.admin('POST', '/ajustes', ruim));
  assert.deepEqual(a.erros, []);
});
