// Taxa de entrega por quilometragem: no servidor, nos Ajustes, no Delivery e no cardápio online
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { abrir } = require('./apoio');
const { ibgeFalso, CIDADE } = require('./ibge-falso');
const { conferirFaixas } = require('../servidor/taxa');

const foto = (p, nome) => process.env.CAPTURAS && p.waitForTimeout(300).then(() => p.screenshot({ path: `${process.env.CAPTURAS}/km-${nome}.png` }));
const FAIXAS = JSON.stringify({ faixas: [[1, 300], [2.5, 600], [5.6, 900]], alem: 2000 });
const semRolar = async (p) => assert.ok(await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth), 'a página rolou');
let k = 0; const chave = () => `taxa-km-${String(++k).padStart(5, '0')}`;

async function iniciar(t, { mapa = true, ...opcoes } = {}) {
  const chamadas = [], a = await abrir({ papel: 'admin', movimento: false, sistema: { mapa: { buscar: ibgeFalso({ chamadas }) } }, ...opcoes }); t.after(a.fechar); a.pagina.setDefaultTimeout(10000); a.chamadas = chamadas;
  a.botao = (nome, exact = true) => a.pagina.getByRole('button', { name: nome, exact }); a.ver = (x) => a.pagina.getByText(x).first().waitFor();
  a.baixar = async () => { await a.admin('POST', '/mapa/baixar', { uf: 'RS', codigo: CIDADE }); while (!(await a.admin('GET', '/mapa')).mapa) await new Promise((ok) => setTimeout(ok, 20)); };
  a.bairro = async (nome) => (await a.admin('GET', '/bairros')).find((b) => b.nome === nome);
  if (mapa) { await a.baixar(); await a.admin('POST', '/mapa/bairros', { taxa: 700, bairros: ['JARDIM TESTE', 'LONGE'] }); }
  return a;
}

test('faixas: confere a ordem e os valores', () => {
  assert.equal(conferirFaixas(''), ''); assert.equal(conferirFaixas('{"faixas":[[2.54,500]],"alem":0,"outra":1}'), '{"faixas":[[2.5,500]],"alem":0}');
  for (const ruim of ['x', 'null', '{"faixas":[]}', '{"faixas":[[3,500]]}', '{"faixas":[[3,500],[3,600]],"alem":1}', '{"faixas":[[0,500]],"alem":1}', '{"faixas":[["3",500]],"alem":1}', '{"faixas":[[3,-5]],"alem":1}', '{"faixas":[3],"alem":1}']) assert.throws(() => conferirFaixas(ruim), ruim);
});

test('servidor: mede do restaurante, cobra a faixa e cai na taxa do bairro quando não dá para medir', async (t) => {
  const a = await iniciar(t), centro = await a.bairro('Centro'), jardim = await a.bairro('Jardim Teste'), longe = await a.bairro('Longe');
  await assert.rejects(a.admin('POST', '/bairros/taxas', { taxas: [{ id: centro.id, por_km: true }] }), /faixas de km/);
  await assert.rejects(a.admin('POST', '/cadastro/bairros/' + centro.id, { por_km: 1 }), /faixas de km/);
  await a.admin('POST', '/ajustes', { taxa_km: FAIXAS }); await a.admin('POST', '/bairros/taxas', { taxas: [centro, jardim, longe].map((b) => ({ id: b.id, por_km: true })) });
  assert.equal((await a.bairro('Centro')).taxa, 500); // a taxa do bairro continua guardada
  const medir = async (b, rua, numero) => { const r = await a.admin('GET', `/taxa?bairro=${b.id}&rua=${encodeURIComponent(rua)}&numero=${numero}`); return [r.taxa, r.km, r.precisao]; };
  assert.deepEqual(await medir(centro, 'Rua do Centro', 200), [300, 0.2, 'numero']);
  assert.deepEqual(await medir(centro, 'r dr flores da cunha', 100), [600, 1.1, 'numero']);
  assert.deepEqual(await medir(jardim, 'av 7 de setembro', 10), [900, 5.6, 'numero']);
  assert.deepEqual(await medir(jardim, 'Rua Que Não Existe', 10), [900, 5.6, 'bairro']); // mede até o meio do bairro
  assert.deepEqual(await medir(longe, 'Rua A', 50), [2000, 10, 'numero']);
  const inventado = await a.admin('POST', '/cadastro/bairros', { nome: 'Fora do Mapa', taxa: 1300, por_km: 1 }); assert.deepEqual(await medir(inventado, 'Rua Nova', 1), [1300, null, '']);
  // Faixa com vírgula: o limite entra na faixa, e o que passa dele vai para a seguinte
  await a.admin('POST', '/ajustes', { taxa_km: JSON.stringify({ faixas: [[1.1, 400], [2.5, 500], [5.5, 800]], alem: 1200 }) }); assert.deepEqual([await medir(centro, 'r dr flores da cunha', 100), await medir(jardim, 'av 7 de setembro', 10)], [[400, 1.1, 'numero'], [1200, 5.6, 'numero']]); await a.admin('POST', '/ajustes', { taxa_km: FAIXAS });
  // A venda usa a mesma conta, e a taxa cobrada não muda depois
  const c = await a.admin('POST', '/clientes', { nome: 'Cliente Teste', telefone: '51911110000', endereco: { rua: 'Avenida Sete de Setembro', numero: '100', bairro_id: jardim.id } }), e = c.enderecos[0]; assert.deepEqual([e.taxa, e.km, e.bairro], [900, 5.6, 'Jardim Teste']);
  const v = await a.admin('POST', '/vendas', { chave: chave(), tipo: 'entrega', cliente_id: c.id, endereco_id: e.id, forma_id: 1, troco_para: 0, itens: [{ produto_id: 1, qtd: 1 }] }); assert.equal(v.taxa_entrega, 900);
  await a.admin('POST', '/ajustes', { origem_rua: '' }); assert.deepEqual(await medir(jardim, 'av 7 de setembro', 10), [700, null, '']); assert.equal((await a.admin('GET', '/vendas/' + v.id)).taxa_entrega, 900); // sem saber de onde medir
  assert.ok(a.chamadas.every((u) => /ibge\.gov\.br/.test(u) && !/Setembro|Centro/i.test(u))); // nenhum endereço saiu daqui
});

test('Ajustes: pede o endereço, cria as faixas, escolhe os bairros e filtra por distância', async (t) => {
  const a = await iniciar(t, { mapa: false, largura: 1280, altura: 720 }), p = a.pagina; await a.admin('POST', '/ajustes', { origem_rua: '', origem_numero: '' });
  await p.locator('.lado').waitFor(); await p.evaluate(() => { location.hash = 'ajustes/bairros'; });
  await a.botao('Taxa por km').click(); await a.ver('baixe antes o mapa da cidade'); await a.botao('Fechar').click();
  await a.baixar(); await a.admin('POST', '/mapa/bairros', { taxa: 700, bairros: ['JARDIM TESTE', 'LONGE'] }); await p.reload();
  // Quem já usava o programa não tem o endereço: ele é pedido aqui
  await a.ver('diga onde fica o restaurante'); await foto(p, 'sem-endereco'); await a.botao('Taxa por km').click(); await a.ver('Onde fica o restaurante?');
  const d = p.getByRole('dialog'); assert.ok(await a.botao('Salvar o endereço').isDisabled());
  await d.getByLabel('Rua', { exact: true }).fill('Rua Inventada'); await d.getByLabel('Número', { exact: true }).fill('10'); await a.botao('Salvar o endereço').click(); await a.ver('Não achamos esta rua no mapa');
  await d.getByLabel('Rua', { exact: true }).fill('rua do centro'); await p.waitForFunction(() => [...document.querySelectorAll('dialog input')].some((i) => i.value === 'Centro Histórico')); await foto(p, 'endereco'); await a.botao('Salvar o endereço').click(); await d.waitFor({ state: 'detached' });
  await a.ver('5,6 km, 1 rua');
  // As faixas
  await a.botao('Taxa por km').click(); const faixa = (n) => p.getByRole('group', { name: `Faixa ${n}` }), por = async (n, km, v) => { await faixa(n).getByLabel('Até (km)').fill(km); await faixa(n).getByLabel('Taxa (R$)').fill(v); };
  await por(1, '2,5', '5'); await por(2, '2', '8'); await a.botao('Cada faixa vai mais longe que a anterior').waitFor(); await por(2, '5,8', '8'); await a.botao('Outra faixa').click(); await a.botao('Tirar a faixa 3').click();
  await a.botao('Preencha os valores').waitFor(); await p.getByLabel('Mais longe que isso (R$)').fill('15'); await foto(p, 'faixas'); await a.botao('Salvar as faixas').click();
  // Logo depois, escolhe quais bairros cobram assim
  await a.ver('Mudar vários bairros'); await a.botao('Escolha os bairros').waitFor(); await p.getByRole('checkbox', { name: /^Longe/ }).check(); await p.getByRole('checkbox', { name: /^Jardim Teste/ }).check(); await foto(p, 'varios'); await a.botao('Mudar 2 bairros').click(); await d.waitFor({ state: 'detached' });
  await a.ver('cerca de R$ 8,00'); await a.ver('cerca de R$ 15,00'); assert.equal(await p.getByLabel('Taxa de Centro').count(), 1); assert.equal(await p.getByLabel('Taxa de Longe').count(), 0); await foto(p, 'lista');
  // Filtro de distância
  assert.equal((await a.admin('GET', '/ajustes')).config.taxa_km, '{"faixas":[[2.5,500],[5.8,800]],"alem":1500}');
  const km = p.getByRole('group', { name: 'Distância do restaurante' }), entre = async (de, ate) => { await km.getByLabel('De (km)').fill(de); await km.getByLabel('Até (km)').fill(ate); }, nomes = () => p.locator('.bairro .forte').allTextContents();
  for (const [de, ate, certo] of [['', '2,5', ['Centro']], ['2.5', '5,6', ['Jardim Teste']], ['5,6', '', ['Longe']], ['0', '10', ['Centro', 'Jardim Teste', 'Longe']], ['2,5', '5,5', []]]) { await entre(de, ate); assert.deepEqual(await nomes(), certo, `${de} a ${ate}`); }
  await a.ver('Nenhum bairro nesta distância.'); await entre('', '2,x'); await a.ver('Confira os km. Exemplo: 2,5.');
  // "Até 2,5 km, a taxa é tanto": só os que aparecem no filtro mudam
  await entre('', '2,5'); await foto(p, 'filtro'); await a.botao('Pôr taxa (1)').click(); await a.ver('Bairros até 2,5 km'); await d.getByLabel('Taxa para todos os marcados (R$)').fill('6,5'); await foto(p, 'filtro-taxa'); await a.botao('Mudar 1 bairro').click(); await d.waitFor({ state: 'detached' });
  assert.deepEqual([(await a.bairro('Centro')).taxa, (await a.bairro('Longe')).taxa], [650, 700]); await entre('', '');
  // Volta um para a taxa fixa, pela ficha, e muda a lista toda de uma vez
  await a.botao('Mudar Longe').click(); await foto(p, 'ficha'); await d.getByRole('button', { name: /^Taxa fixa/ }).click(); await d.getByLabel('Taxa de entrega (R$)').fill('20'); await d.getByRole('button', { name: 'Salvar', exact: true }).click(); await p.getByLabel('Taxa de Longe').waitFor();
  assert.deepEqual([(await a.bairro('Longe')).taxa, (await a.bairro('Longe')).por_km, (await a.bairro('Jardim Teste')).por_km], [2000, 0, 1]);
  await a.botao('Mudar vários (5)').click(); await d.getByLabel('Taxa para todos os marcados (R$)').fill('9'); await a.botao('Mudar 5 bairros').click(); await d.waitFor({ state: 'detached' }); assert.ok((await a.admin('GET', '/bairros')).every((b) => b.taxa === 900 && !b.por_km));
  await p.setViewportSize({ width: 360, height: 640 }); await semRolar(p); await foto(p, 'celular'); await entre('', '6'); await foto(p, 'celular-filtro'); await semRolar(p); await entre('', ''); await a.botao('Taxa por km').click(); await a.ver('Até (km)'); await semRolar(p); await foto(p, 'faixas-celular'); assert.deepEqual(a.erros, []);
});

test('Delivery: a taxa pela distância aparece ao cadastrar e no total', async (t) => {
  const a = await iniciar(t, { largura: 1280, altura: 720 }), p = a.pagina, jardim = await a.bairro('Jardim Teste'); await a.admin('POST', '/ajustes', { taxa_km: FAIXAS }); await a.admin('POST', '/bairros/taxas', { taxas: [{ id: jardim.id, por_km: true }] });
  await p.locator('.lado').waitFor(); await p.evaluate(() => { location.hash = 'delivery'; }); await p.getByRole('button', { name: 'Cliente novo' }).click(); const d = p.getByRole('dialog');
  await d.getByLabel('Nome do cliente').fill('Pessoa Teste'); await d.getByLabel('Telefone com DDD').fill('51922223333'); await d.getByLabel('Rua', { exact: true }).fill('av 7 de setembro'); await a.ver('Este bairro cobra pela distância.');
  await d.getByLabel('Número', { exact: true }).fill('100'); await a.ver('Taxa de entrega: R$ 9,00 (5,6 km)'); await foto(p, 'cadastro'); await a.botao('Salvar cliente').click(); await d.waitFor({ state: 'detached' });
  await p.locator('.delivery-taxa', { hasText: '(5,6 km)' }).getByText('R$ 9,00').waitFor(); await foto(p, 'delivery'); assert.deepEqual(a.erros, []);
});

test('cardápio online: o cliente vê a taxa da distância antes de confirmar', async (t) => {
  const a = await iniciar(t), jardim = await a.bairro('Jardim Teste'), sempre = JSON.stringify(Array.from({ length: 7 }, () => [['00:00', '00:00']]));
  await a.admin('POST', '/ajustes', { taxa_km: FAIXAS, online_horarios: sempre, online_ligado: '1' }); await a.admin('POST', '/bairros/taxas', { taxas: [{ id: jardim.id, por_km: true }] });
  const loja = `http://localhost:${a.servidor.publico.porta()}`, pedir = async (corpo) => { const r = await fetch(loja + '/api/taxa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }); return [r.status, await r.json()]; };
  assert.deepEqual(await pedir({ bairro_id: jardim.id, rua: 'Avenida Sete de Setembro', numero: '100' }), [200, { taxa: 900 }]); // só o valor, sem posição
  assert.equal((await pedir({ bairro_id: 999, rua: 'x', numero: '1' }))[0], 400);
  const p = await (await a.pagina.context().browser().newContext({ viewport: { width: 360, height: 640 }, locale: 'pt-BR' })).newPage(), erros = []; p.setDefaultTimeout(10000); p.on('pageerror', (e) => erros.push(e.message));
  const botao = (nome, exact = true) => p.getByRole('button', { name: nome, exact }), ver = (x) => p.getByText(x).first().waitFor();
  await p.goto(loja); await p.locator('.loja-produto', { hasText: 'X-Burger' }).first().click(); await p.locator('.tela-pe .botao.grande').click(); await botao('Ver meu pedido', false).click();
  await p.getByLabel('Seu nome').fill('Cliente Inventado'); await p.getByLabel('Celular com DDD').fill('(51) 98888-0000'); await p.getByLabel('Rua', { exact: true }).fill('av sete de setembro'); await ver('Escreva a rua e o número para ver o valor'); await p.getByLabel('Número', { exact: true }).fill('100');
  await ver('Entrega neste endereço: R$ 9,00'); await p.getByText('Entrega neste endereço').scrollIntoViewIfNeeded(); await foto(p, 'online-onde');
  // Sem resposta, a página não deixa enviar com o valor errado e oferece calcular de novo
  let fora = true; await p.route('**/api/taxa', (r) => (fora ? r.abort() : r.continue()));
  await botao('Continuar').click(); await ver('Confira o pedido'); await botao('Calcular a entrega de novo').waitFor(); await ver('Não calculada'); fora = false; await botao('Calcular a entrega de novo').click();
  await p.locator('.loja-linha', { hasText: 'Entrega' }).getByText('R$ 9,00').waitFor(); await botao('Pix').click(); await foto(p, 'online-conferir'); await semRolar(p);
  // O restaurante mudou a faixa com a página aberta: mostra o valor novo antes de enviar
  await a.admin('POST', '/ajustes', { taxa_km: FAIXAS.replace('900', '1000') }); await botao('Fazer o pedido').click(); await ver('O preço mudou.'); await p.locator('.loja-linha', { hasText: 'Entrega' }).getByText('R$ 10,00').waitFor();
  await botao('Fazer o pedido').click(); await ver('Esperando o restaurante aceitar'); const v = (await a.admin('GET', '/entregas')).find((x) => x.origem === 'online'); assert.equal(v.taxa_entrega, 1000); assert.deepEqual(erros, []);
});
