// Testes de navegador: Caixa, Receber, Balcão, Abrir e fechar, impressão no Android
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { abrir } = require('./apoio');

const FOTOS = process.env.FOTOS; // pasta para guardar capturas (opcional)
const foto = (p, nome) => FOTOS && p.screenshot({ path: `${FOTOS}/${nome}.png` });
const semRolagem = async (p) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('dialog')].every((d) => d.scrollWidth <= d.clientWidth)), 'não pode rolar para o lado');
const botao = (p, nome, exact = true) => p.getByRole('button', { name: nome, exact });
const usar = async (opcoes, fn) => { const a = await abrir(opcoes); try { a.pagina.setDefaultTimeout(8000); await fn(a, a.pagina); assert.deepEqual(a.erros, []); } finally { await a.fechar(); } };
// Espera o menu aparecer antes de mudar o endereço (antes disso o aplicativo ainda não escuta a troca de tela)
const irPara = async (p, tela) => { await p.locator('.topo').waitFor(); await p.evaluate((t) => { location.hash = t; }, tela); };
const abertas = (a) => a.admin('GET', '/vendas/abertas');

test('caixa: quem quer a conta vem primeiro, paga em dinheiro e mostra o troco', () => usar({}, async (a, p) => {
  const contas = p.locator('.caixa-conta'); await contas.first().waitFor();
  assert.match(await contas.nth(0).innerText(), /Mesa 7[\s\S]*Quer a conta/);
  await contas.nth(0).click(); await semRolagem(p); await foto(p, 'caixa-grande');
  await botao(p, 'Receber').click();
  await botao(p, 'Dinheiro').click();
  assert.equal(await p.getByLabel('Quanto o cliente entregou?').inputValue(), '36,00'); // já vem com o que falta
  await botao(p, 'R$ 50').click(); await foto(p, 'receber-grande');
  assert.match(await p.locator('.receber-troco').innerText(), /Troco\s*R\$ 14,00/);
  await botao(p, 'Receber R$ 36,00').click();
  await p.getByText('Pagamento recebido!').waitFor();
  assert.match(await p.locator('.receber-troco').innerText(), /R\$ 14,00/); await foto(p, 'receber-troco');
  await botao(p, 'Pronto').click();
  assert.equal((await abertas(a)).some((v) => v.mesa === 7), false);
}));

test('receber: divide por pessoas em dois pagamentos, com troco da parte', () => usar({ largura: 360, altura: 740 }, async (a, p) => {
  await p.locator('.caixa-conta', { hasText: 'Mesa 4' }).click(); await semRolagem(p); await foto(p, 'caixa-360');
  await botao(p, 'Receber').click(); await botao(p, 'Dividir a conta').click();
  await botao(p, 'Dinheiro').click(); await botao(p, 'R$ 50').click(); await semRolagem(p); await foto(p, 'receber-dividir-360');
  await botao(p, 'Receber R$ 35,00').click();
  await p.getByText('Ainda falta R$ 35,00').waitFor();
  assert.match(await p.locator('.receber-troco').innerText(), /R\$ 15,00/); await foto(p, 'receber-parte-360');
  const v = (await abertas(a)).find((x) => x.mesa === 4); assert.equal(v.pago, 3500); assert.equal(v.falta, 3500);
  await botao(p, 'Receber o resto').click();
  await p.getByText('Pessoa 2 de 2 paga').waitFor(); await botao(p, 'Pix').click(); await botao(p, 'Receber R$ 35,00').click();
  await p.getByText('Pagamento recebido!').waitFor();
  const pago = await a.admin('GET', `/vendas/${v.id}`); assert.equal(pago.status, 'paga'); assert.deepEqual(pago.pagamentos.map((x) => x.valor), [3500, 3500]);
}));

test('receber: conexão caiu depois de gravar; conferir não cobra duas vezes', () => usar({}, async (a, p) => {
  await p.locator('.caixa-conta', { hasText: 'Mesa 4' }).click(); await botao(p, 'Receber').click();
  let cair = true;
  await p.route('**/pagar', async (r) => { if (!cair) return r.continue(); cair = false; await r.fetch(); await r.abort(); });
  await botao(p, 'Dividir a conta').click(); await botao(p, 'Por valor').click(); await p.getByLabel('Quanto esta pessoa vai pagar?').fill('999');
  await p.getByText('Digite um valor de até').waitFor(); await p.getByLabel('Quanto esta pessoa vai pagar?').fill('20');
  await botao(p, 'Cartão de débito').click(); await botao(p, 'Receber R$ 20,00').click();
  await botao(p, 'Conferir o pagamento').click(); await p.getByText('Ainda falta R$ 50,00').waitFor();
  assert.equal((await abertas(a)).find((x) => x.mesa === 4).pagamentos.length, 1);
}));

test('receber: caixa fechado abre ali mesmo; CPF errado avisa e não cobra', () => usar({ papel: 'atendente' }, async (a, p) => {
  await a.admin('POST', '/ajustes', { fiscal_pedir_cpf: '1' }); await a.admin('POST', '/caixa/fechar', { contado: 20000 });
  await p.reload(); await p.getByText('O caixa está fechado.', { exact: true }).waitFor();
  await p.locator('.caixa-conta', { hasText: 'Mesa 7' }).click(); assert.equal(await botao(p, 'Cancelar venda').count(), 0); // só gestor
  await botao(p, 'Receber').click();
  const janela = p.getByRole('dialog'); await janela.getByLabel(/Quanto dinheiro tem/).fill('100'); await janela.getByRole('button', { name: 'Abrir o caixa' }).click();
  await botao(p, 'Pix').click(); await p.getByLabel(/CPF na nota/).fill('111.111.111-11'); await botao(p, 'Receber R$ 36,00').click();
  await janela.getByText('CPF inválido.').waitFor(); assert.equal((await abertas(a)).find((v) => v.mesa === 7).pago, 0);
  await p.getByLabel(/CPF na nota/).fill('529.982.247-25'); await botao(p, 'Receber R$ 36,00').click(); await p.getByText('Pagamento recebido!').waitFor();
}));

test('conta: desconto, serviço, trocar mesa, tirar item e cancelar venda', () => usar({}, async (a, p) => {
  await a.admin('POST', '/ajustes', { servico_pct: '10' }); await p.reload();
  await p.locator('.caixa-conta', { hasText: 'Mesa 7' }).click();
  await botao(p, 'Sim').click(); await p.getByText('Serviço (10%)', { exact: true }).waitFor(); await botao(p, 'Não').click(); await p.getByText('Serviço (10%)', { exact: true }).waitFor({ state: 'detached' });
  await botao(p, 'Dar desconto').click(); await p.getByLabel('Desconto em reais').fill('900'); await botao(p, 'Dar o desconto').click();
  await p.getByRole('dialog').getByText('O desconto é maior').waitFor();
  await p.getByLabel('Desconto em reais').fill('6'); await botao(p, 'Dar o desconto').click(); await p.locator('.caixa-detalhe').getByText('R$ 30,00', { exact: true }).waitFor();
  await botao(p, 'Trocar de mesa').click(); await botao(p, 'Mesa 4, ocupada').click(); await p.getByText('já tem conta').waitFor(); await foto(p, 'caixa-trocar');
  await botao(p, 'Mesa 9, livre').click(); await botao(p, 'Levar para a Mesa 9').click(); await p.getByRole('heading', { name: 'Mesa 9' }).waitFor();
  await p.locator('.caixa-conta', { hasText: 'Mesa 4' }).click(); await botao(p, 'Cancelar Refrigerante lata').click();
  await p.getByLabel('Qual o motivo?').fill('Pediu errado'); await botao(p, 'Tirar da conta').click(); await p.getByText('Cancelado: Pediu errado').waitFor();
  await botao(p, 'Cancelar venda').click(); await p.getByLabel('Qual o motivo?').fill('Cliente desistiu'); await botao(p, 'Cancelar a venda').click();
  await p.locator('.caixa-conta', { hasText: 'Mesa 4' }).waitFor({ state: 'detached' }); assert.equal((await abertas(a)).length, 1);
}));

test('receber: desconto de 100% e item tirado depois de pagar encerram a conta', () => usar({}, async (a, p) => {
  const m7 = p.locator('.caixa-conta', { hasText: 'Mesa 7' });
  const contas = await abertas(a), v7 = contas.find((v) => v.mesa === 7), v4 = contas.find((v) => v.mesa === 4);
  await a.admin('POST', `/vendas/${v7.id}/desconto`, { valor: 3600 });
  const pix = (await a.admin('GET', '/cardapio')).formas.find((f) => f.tipo === 'pix').id;
  await a.admin('POST', `/vendas/${v4.id}/pagar`, { chave: 'teste-parte-1', forma_id: pix, recebido: 5600 });
  await a.admin('POST', `/vendas/${v4.id}/itens/${v4.itens.find((i) => i.nome.startsWith('Refri')).id}/cancelar`, { motivo: 'Não quis' });
  await p.locator('.caixa-conta', { hasText: 'Mesa 4' }).waitFor({ state: 'detached' }); // já estava paga: fecha sozinha
  await m7.click(); await botao(p, 'Receber').click(); await botao(p, 'Encerrar a conta').click(); await m7.waitFor({ state: 'detached' });
  assert.equal((await abertas(a)).length, 0);
}));

test('caixa: avisa impressora com erro e muito dinheiro na gaveta', () => usar({}, async (a, p) => {
  a.servidor.impressao.definirImpressora(async () => { throw new Error('Sem papel.'); });
  await a.admin('POST', '/caixa/movimento', { chave: 'teste-reforco-1', tipo: 'reforco', valor: 60000, motivo: 'Teste' });
  await p.locator('.caixa-conta', { hasText: 'Mesa 7' }).click(); await botao(p, 'Imprimir conta').click();
  await p.getByText('Sem papel.').waitFor(); await p.getByText('Tem muito dinheiro na gaveta').waitFor(); await foto(p, 'caixa-avisos');
  await botao(p, 'Já vi').click(); await p.getByText('Não saiu na impressora').waitFor({ state: 'detached' });
  await botao(p, 'Imprimir conta').click(); await botao(p, 'Imprimir de novo').waitFor();
  a.servidor.impressao.definirImpressora(async () => {});
  await botao(p, 'Imprimir de novo').click(); await p.getByText('Não saiu na impressora').waitFor({ state: 'detached' });
}));

test('balcão a 360px: escolhe, confere, recebe; a cozinha só recebe depois de pagar', () => usar({ papel: 'atendente', largura: 360, altura: 740 }, async (a, p) => {
  const cozinha = async () => (await a.admin('GET', '/impressoes')).lista.filter((i) => i.titulo.startsWith('Cozinha: Balcão')).length;
  await irPara(p, 'balcao'); await botao(p, 'Colocar mais um X-Burger').click(); await botao(p, 'Colocar mais um X-Burger').click(); await semRolagem(p); await foto(p, 'balcao-escolher-360');
  await botao(p, 'Conferir R$ 56,00').click(); await botao(p, 'Sem cebola').click(); await p.getByLabel(/Recado para a cozinha/).fill('Para levar'); await semRolagem(p); await foto(p, 'balcao-conferir-360');
  const antes = await cozinha();
  await botao(p, 'Receber').click(); await botao(p, 'Pix').waitFor(); assert.equal(await cozinha(), antes);
  await botao(p, 'Fechar').click(); await p.getByText('A venda ficou em aberto no Caixa').waitFor(); await p.getByText('chame o gestor').waitFor(); await semRolagem(p); await foto(p, 'balcao-aberta-360');
  await botao(p, 'Receber agora').click(); await botao(p, 'Dinheiro').click(); await botao(p, 'R$ 100').click(); await semRolagem(p); await foto(p, 'receber-360');
  await botao(p, 'Receber R$ 56,00').click(); await p.getByText('Pagamento recebido!').waitFor(); assert.match(await p.locator('.receber-troco').innerText(), /R\$ 44,00/);
  assert.equal(await cozinha(), antes + 1);
  await botao(p, 'Pronto').click(); await botao(p, 'Escolha os itens').waitFor();
}));

test('balcão grande: gestor cancela a venda que não foi paga', () => usar({ largura: 1920, altura: 1000 }, async (a, p) => {
  await irPara(p, 'balcao'); await botao(p, 'Colocar mais um X-Bacon').click(); await semRolagem(p); await foto(p, 'balcao-grande');
  await botao(p, 'Receber').click(); await botao(p, 'Fechar').click();
  await botao(p, 'Cancelar venda').click(); await p.getByLabel('Qual o motivo?').fill('Desistiu'); await botao(p, 'Cancelar a venda').click();
  await p.getByText('O que o cliente vai levar?').waitFor(); assert.equal((await abertas(a)).filter((v) => v.tipo === 'balcao').length, 0);
}));

test('fechar às cegas: o atendente não vê o esperado; a diferença aparece depois', () => usar({ papel: 'atendente', largura: 360, altura: 740 }, async (a, p) => {
  await irPara(p, 'fechar'); await p.getByText('Começou com').waitFor(); assert.equal(await p.getByText('Deve ter agora').count(), 0);
  await botao(p, 'Retirar dinheiro').click(); await p.getByLabel('Quanto vai sair').fill('9999'); await p.getByLabel(/Qual o motivo/).fill('Cofre'); await botao(p, 'Retirar R$ 9.999,00').click();
  await p.getByRole('dialog').getByText('Não há tanto dinheiro').waitFor();
  await p.getByLabel('Quanto vai sair').fill('50'); await botao(p, 'Retirar R$ 50,00').click(); await p.getByRole('dialog').waitFor({ state: 'detached' }); await p.getByText('Cofre').waitFor();
  await p.getByLabel(/Quanto tem/).fill('140'); assert.equal(await p.getByText('Faltam').count(), 0); await semRolagem(p); await foto(p, 'fechar-cego-360');
  await botao(p, 'Fechar o caixa').click(); const janela = p.getByRole('dialog'); await janela.getByText('ainda há contas em aberto').waitFor(); await janela.getByText('2 contas no Caixa').waitFor(); await janela.getByText('1 pedido em Entregas').waitFor(); await foto(p, 'fechar-confirmar-360');
  await janela.getByRole('button', { name: 'Fechar o caixa' }).click(); await p.getByText('Faltam R$ 10,00').waitFor(); await foto(p, 'fechar-resultado-360');
  await botao(p, 'Pronto').click(); await p.getByLabel(/Quanto dinheiro tem/).fill('0'); await botao(p, 'Abrir o caixa').click(); await p.getByText('Começou com').waitFor();
}));

test('fechar: o gestor vê o esperado e a diferença; sem pedir inicial abre com zero', () => usar({}, async (a, p) => {
  await a.admin('POST', '/ajustes', { pedir_inicial: '0' }); await irPara(p, 'fechar'); await p.reload(); await p.getByText('Deve ter agora').waitFor();
  await p.getByLabel(/Quanto tem/).fill('200'); await p.getByText('Está certo!').waitFor(); await semRolagem(p); await foto(p, 'fechar-grande');
  await botao(p, 'Fechar o caixa').click(); await p.getByRole('dialog').getByRole('button', { name: 'Fechar o caixa' }).click(); await botao(p, 'Pronto').click();
  await botao(p, 'Abrir o caixa').click(); await p.getByText('Deve ter agora').waitFor(); assert.equal((await a.admin('GET', '/caixa')).valor_inicial, 0);
}));

test('Android: escolhe a impressora, imprime e mostra o erro; no computador não aparece', () => usar({ largura: 360, altura: 740 }, async (a, p) => {
  await p.locator('.caixa-conta', { hasText: 'Mesa 7' }).click(); await botao(p, 'Imprimir conta').waitFor(); assert.equal(await botao(p, 'Imprimir neste aparelho').count(), 0);
  await p.addInitScript(() => { let atual = ''; window.papeis = []; window.falha = '';
    window.ImpressoraAndroid = { listar: () => JSON.stringify([{ nome: 'Térmica 58', endereco: '00:11:22:33:44:55' }]), escolher: (e) => { atual = e; }, escolhida: () => atual, imprimir: (d) => { if (!window.falha) window.papeis.push(d); return window.falha; } }; });
  await p.reload(); await p.locator('.caixa-conta', { hasText: 'Mesa 7' }).click();
  await botao(p, 'Imprimir neste aparelho').click(); await botao(p, 'Térmica 58').click(); await botao(p, 'Térmica 58 (em uso)').waitFor(); await semRolagem(p);
  await botao(p, 'Imprimir neste aparelho').click(); await p.getByText('Papel enviado').waitFor();
  assert.ok(Buffer.from(await p.evaluate(() => window.papeis[0]), 'base64').toString('latin1').includes('minuta'));
  await p.evaluate(() => { window.falha = 'Impressora desligada.'; }); await botao(p, 'Imprimir neste aparelho').click(); await p.getByText('Impressora desligada.').waitFor();
  await p.evaluate(() => { location.hash = 'fechar'; }); await p.getByRole('heading', { name: 'Impressora deste aparelho' }).waitFor(); await semRolagem(p); await foto(p, 'fechar-android-360');
}));

test('letra enorme a 360px não corta nada', () => usar({ largura: 360, altura: 740 }, async (a, p) => {
  await a.admin('POST', '/ajustes', { letra: 'enorme', servico_pct: '10' }); await p.reload();
  await p.locator('.caixa-conta', { hasText: 'Mesa 4' }).click(); await semRolagem(p); await foto(p, 'caixa-enorme');
  await botao(p, 'Receber').click(); await botao(p, 'Dividir a conta').click(); await botao(p, 'Dinheiro').click(); await semRolagem(p); await foto(p, 'receber-enorme'); await botao(p, 'Fechar').click();
  for (const t of ['balcao', 'fechar']) { await p.evaluate((x) => { location.hash = x; }, t); await p.locator('main h1').first().waitFor(); await semRolagem(p); }
}));
