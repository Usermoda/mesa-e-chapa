// Testa a tela do garçom num navegador de verdade, com dados inventados.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { abrir } = require('./apoio');

const FOTOS = process.env.FOTOS; // pasta para guardar capturas (opcional)
const foto = async (a, nome) => { if (FOTOS && fs.existsSync(FOTOS)) await a.pagina.screenshot({ path: `${FOTOS}/garcom-${nome}.png` }); };
const botao = (a, nome, exact = false) => a.pagina.getByRole('button', { name: nome, exact });
const semRolagem = async (a) => assert.ok(await a.pagina.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'a tela não pode rolar para o lado');
const celular = (mais) => abrir({ papel: 'garcom', largura: 390, altura: 844, ...mais });

test('garçom faz um pedido completo numa mesa livre', async () => {
  const a = await celular();
  await botao(a, /^1 Livre/).waitFor(); await botao(a, /^4 Ocupada/).waitFor(); await botao(a, /^7 Quer a conta/).waitFor();
  await a.pagina.getByText('Garçom: Garçom').waitFor(); await semRolagem(a); await foto(a, 'mesas');
  await botao(a, /^1 Livre/).click();
  await botao(a, 'Escolha os itens').waitFor();
  assert.ok(await botao(a, 'Escolha os itens').isDisabled());
  await botao(a, 'Colocar mais um X-Burger').click(); await botao(a, 'Colocar mais um X-Burger').click();
  await a.pagina.getByLabel('Procurar no cardápio').fill('agua'); // acha "Água" sem o acento
  await botao(a, 'Colocar mais um Água').click(); await botao(a, 'Lanches').click();
  await semRolagem(a); await foto(a, 'cardapio');
  await botao(a, 'Conferir pedido (3 itens)').click();
  // Um X-Burger normal e outro sem cebola e com bacon extra
  await botao(a, 'Separar um').click();
  const segundo = a.pagina.getByRole('group', { name: 'X-Burger' }).nth(1);
  await segundo.getByRole('button', { name: 'Sem cebola' }).click(); await segundo.getByRole('button', { name: 'Bacon extra + R$ 5,00' }).click();
  await a.pagina.getByText('R$ 66,00').waitFor(); // 28 + 33 + 5
  await a.pagina.getByLabel('Recado para a cozinha').fill('Mesa com criança');
  await semRolagem(a); await foto(a, 'conferir');
  await botao(a, 'Enviar para a cozinha').click();
  await a.pagina.getByText('Pedido enviado!').waitFor(); await foto(a, 'enviado');
  const conta = await a.admin('GET', '/mesas/1');
  assert.deepEqual(conta.itens.map((i) => [i.nome, i.qtd, i.detalhes, i.preco]), [['X-Burger', 1, '', 2800], ['X-Burger', 1, 'Sem cebola, Bacon extra', 3300], ['Água', 1, '', 500]]);
  assert.equal(a.servidor.banco.um('SELECT recado FROM envios ORDER BY id DESC LIMIT 1').recado, 'Mesa com criança');
  await botao(a, 'Voltar para o começo').click(); await botao(a, /^1 Ocupada/).waitFor();
  assert.deepEqual(a.erros, []); await a.fechar();
});

test('Wi-Fi cai no envio: o pedido fica na tela e repetir não duplica', async () => {
  const a = await celular();
  await botao(a, /^2 Livre/).click(); await botao(a, 'Colocar mais um X-Salada').click(); await botao(a, /^Conferir pedido/).click();
  // 1) Sem rede nenhuma
  await a.pagina.context().setOffline(true);
  await botao(a, 'Enviar para a cozinha').click();
  await a.pagina.getByText('O pedido continua aqui.').waitFor(); await foto(a, 'sem-rede');
  assert.equal(await a.admin('GET', '/mesas/2'), null);
  await a.pagina.context().setOffline(false);
  // 2) O pedido chega ao servidor, mas a resposta se perde no caminho
  const chaves = [];
  await a.pagina.route('**/api/mesas/2/pedido', async (rota) => { chaves.push(rota.request().postDataJSON().chave); await rota.fetch(); await rota.abort(); }, { times: 1 });
  await botao(a, 'Enviar de novo').click();
  await a.pagina.waitForFunction(() => !document.querySelector('[aria-busy="true"]')); await a.pagina.getByText('O pedido continua aqui.').waitFor();
  assert.equal((await a.admin('GET', '/mesas/2')).itens.length, 1);
  // 3) Repetir usa a mesma chave: continua um item só
  const [pedido] = await Promise.all([a.pagina.waitForRequest('**/api/mesas/2/pedido'), botao(a, 'Enviar de novo').click()]);
  assert.equal(pedido.postDataJSON().chave, chaves[0]);
  await a.pagina.getByText('Pedido enviado!').waitFor();
  assert.equal((await a.admin('GET', '/mesas/2')).itens.length, 1);
  assert.deepEqual(a.erros.filter((e) => !/ERR_/.test(e)), []); await a.fechar();
});

test('sair do pedido com itens pede confirmação, também no "voltar" do celular', async () => {
  const a = await celular();
  await botao(a, /^3 Livre/).click(); await botao(a, 'Colocar mais um X-Bacon').click();
  await botao(a, 'Voltar', true).click(); await a.pagina.getByText('Sair do pedido?').waitFor(); await foto(a, 'sair');
  await botao(a, 'Fechar', true).click(); await botao(a, 'Conferir pedido (1 item)').waitFor();
  await a.pagina.goBack(); await a.pagina.getByText('Sair do pedido?').waitFor();
  await botao(a, 'Apagar e sair').click(); await botao(a, /^3 Livre/).click();
  await botao(a, 'Escolha os itens').waitFor(); // o pedido antigo sumiu
  await botao(a, 'Voltar', true).click(); await botao(a, /^3 Livre/).waitFor(); // vazio: sai sem perguntar
  assert.deepEqual(a.erros, []); await a.fechar();
});

test('mesa ocupada: ver itens, pedir a conta, trocar e juntar', async () => {
  const a = await celular();
  await botao(a, /^4 Ocupada/).click();
  await a.pagina.getByText('2 x X-Burger').waitFor(); await a.pagina.getByText('R$ 70,00').first().waitFor(); await semRolagem(a); await foto(a, 'mesa');
  await botao(a, 'Pedir a conta no caixa').click(); await botao(a, /^4 Quer a conta/).click();
  await a.pagina.getByText('A conta já foi pedida').waitFor();
  await botao(a, 'Trocar ou juntar').click(); await botao(a, /^5 Livre/).waitFor(); await foto(a, 'trocar'); await botao(a, /^5 Livre/).click();
  await botao(a, 'Trocar', true).click(); await a.pagina.getByRole('heading', { name: 'Mesa 5' }).waitFor();
  assert.equal(await a.admin('GET', '/mesas/4'), null);
  await botao(a, 'Trocar ou juntar').click(); await botao(a, /^7 Quer a conta/).click();
  await a.pagina.getByText('Mesa 7 já tem conta.').waitFor(); await foto(a, 'juntar');
  await botao(a, 'Juntar as contas').click(); await a.pagina.getByRole('heading', { name: 'Mesa 7' }).waitFor(); await a.pagina.getByText('R$ 106,00').first().waitFor();
  assert.equal((await a.admin('GET', '/mesas/7')).itens.length, 3);
  assert.deepEqual(a.erros, []); await a.fechar();
});

test('estoque baixo, produto em falta e impressora com problema', async () => {
  const a = await celular({ largura: 360, altura: 640 });
  const produtos = (await a.admin('GET', '/cardapio')).produtos, id = (n) => produtos.find((p) => p.nome === n).id;
  await a.admin('POST', '/ajustes', { estoque_bloquear: '1', letra: 'enorme', palavra_mesa: 'Comanda' });
  await a.admin('POST', `/estoque/${id('Refrigerante lata')}`, { chave: 'teste-contagem-1', tipo: 'contagem', qtd: 2 });
  await a.admin('POST', `/cadastro/produtos/${id('Água')}`, { disponivel: false });
  await a.admin('POST', `/cadastro/produtos/${id('Suco natural')}`, { controla_estoque: true });
  await a.pagina.reload(); await a.pagina.getByText('Qual comanda?').waitFor(); await semRolagem(a); await foto(a, 'mesas-360-enorme');
  await botao(a, /^1 Livre/).click(); await botao(a, 'Bebidas').click();
  await a.pagina.getByText('Só tem 2').waitFor(); await a.pagina.getByText('Em falta').waitFor(); await a.pagina.getByText('Acabou').waitFor();
  assert.equal(await botao(a, 'Colocar mais um Água').count(), 0); assert.equal(await botao(a, 'Colocar mais um Suco natural').count(), 0);
  const mais = botao(a, 'Colocar mais um Refrigerante lata'); await mais.click(); await mais.click(); assert.ok(await mais.isDisabled());
  await semRolagem(a); await foto(a, 'cardapio-360-enorme');
  await botao(a, 'Conferir pedido (2 itens)').click(); await semRolagem(a); await foto(a, 'conferir-360-enorme');
  // Alguém vende um antes: o aviso aparece e o servidor recusa com uma frase clara
  await a.admin('POST', `/estoque/${id('Refrigerante lata')}`, { chave: 'teste-contagem-2', tipo: 'contagem', qtd: 1 }); await a.pagina.getByText('Só tem 1').waitFor();
  await botao(a, 'Enviar para a cozinha').click(); await a.pagina.getByText(/Só tem 1 de Refrigerante lata/).waitFor();
  await botao(a, 'Tirar um Refrigerante lata').click();
  a.servidor.impressao.definirImpressora(async () => { throw new Error('Sem papel'); });
  await botao(a, /^Enviar/).click(); await a.pagina.getByText('Pedido enviado!').waitFor();
  await a.pagina.getByText('A impressora da cozinha pode estar com problema.', { exact: false }).waitFor(); await semRolagem(a); await foto(a, 'impressora');
  assert.deepEqual(a.erros, []); await a.fechar();
});

test('caixa usa as mesas dentro do menu, e o menu não apaga o pedido sem perguntar', async () => {
  const a = await abrir({ papel: 'atendente', largura: 1280, altura: 800 });
  await botao(a, 'Mesas', true).click(); await botao(a, /^4 Ocupada/).waitFor(); await semRolagem(a); await foto(a, 'grande-mesas');
  await botao(a, /^4 Ocupada/).click(); await botao(a, 'Fazer mais um pedido').click(); await botao(a, 'Colocar mais um X-Burger').click(); await foto(a, 'grande-cardapio');
  await botao(a, 'Clientes', true).click(); await a.pagina.getByText('Sair do pedido?').waitFor(); await botao(a, 'Fechar', true).click();
  await botao(a, /^Conferir pedido/).click(); await foto(a, 'grande-conferir'); await botao(a, 'Enviar para a cozinha').click();
  await a.pagina.getByText('Pedido enviado!').waitFor(); await foto(a, 'grande-enviado');
  assert.equal((await a.admin('GET', '/mesas/4')).itens.length, 3);
  assert.deepEqual(a.erros, []); await a.fechar();
});
