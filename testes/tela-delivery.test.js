// Telas de Delivery, Entregas e Clientes, usadas como uma pessoa usaria
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { abrir } = require('./apoio');

// Para guardar imagens das telas:  CAPTURAS=/alguma/pasta node --test ...
const foto = (a, nome) => process.env.CAPTURAS && a.pagina.screenshot({ path: `${process.env.CAPTURAS}/${nome}.png`, fullPage: true });
const iniciar = async (t, opcoes, tela) => {
  const a = await abrir(opcoes); t.after(a.fechar); a.pagina.setDefaultTimeout(15000);
  a.botao = (nome, exato = true) => a.pagina.getByRole('button', { name: nome, exact: exato });
  a.campo = (nome) => a.pagina.getByLabel(nome, { exact: true });
  a.ver = (texto) => a.pagina.getByText(texto).first().waitFor();
  a.ir = (x) => a.pagina.evaluate((h) => { location.hash = h; }, x);
  a.semSobra = async () => assert.ok(await a.pagina.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'a tela passou da largura');
  a.semErros = () => assert.deepEqual(a.erros, []);
  // Os testes nunca falam com o aplicativo de verdade
  a.servidor.integracoes.informar = async () => {};
  await a.pagina.getByRole('navigation', { name: 'Menu' }).waitFor(); await a.ir(tela); return a;
};
const externo = { canal: 'iFood', id: 'x1', numero: '4821', tipo: 'entrega', cliente: 'Cliente App', telefone: '', endereco: 'Rua A, 1', bairro: 'Centro', taxa: 500, total: 3300, pago_online: 3300, itens: [{ nome: 'X-Burger', codigo: '', qtd: 1, preco: 2800, detalhes: '' }], pagamento: 'Já pago no aplicativo', troco_para: 0, recado: '' };

test('Delivery: cliente com cadastro, troco conferido, e a rede que cai não repete o pedido', async (t) => {
  const a = await iniciar(t, { papel: 'atendente', largura: 1280, altura: 900 }, 'delivery');
  const antes = (await a.admin('GET', '/entregas')).length;
  await foto(a, 'delivery-vazio');
  assert.ok(await a.botao('Falta o cliente').isDisabled());
  await a.campo('Telefone com DDD').fill('(51) 90000-0000');
  await a.ver('Cliente Exemplo');
  await a.botao('Colocar mais um X-Burger').first().click();
  await a.botao('Dinheiro').click();
  await a.pagina.getByLabel('Troco para quanto?').fill('10,00');
  await a.ver('Precisa ser R$ 36,00 ou mais.');
  assert.ok(await a.botao('Confira o troco').isDisabled());
  await a.pagina.getByLabel('Troco para quanto?').fill('50,00');
  await a.campo('Recado para a cozinha').fill('Sem guardanapo');
  // Outra tela muda alguma coisa: o que foi digitado continua aqui
  await a.admin('POST', '/mesas/1/pedido', { chave: 'teste-mudou-1', itens: [{ produto_id: 1, qtd: 1 }] });
  await a.pagina.waitForTimeout(300);
  assert.equal(await a.campo('Recado para a cozinha').inputValue(), 'Sem guardanapo');
  await foto(a, 'delivery-pronto'); await a.semSobra();
  // O pedido chega ao servidor, mas a resposta se perde
  let vezes = 0; const chaves = [];
  await a.pagina.route('**/api/vendas', async (r) => { chaves.push(r.request().postDataJSON().chave); if (vezes++ === 0) { await r.fetch(); await r.abort(); } else await r.continue(); });
  await a.botao('Enviar para a cozinha').click();
  await a.ver('Sem conexão com o caixa. Confira');
  await a.botao('Enviar para a cozinha').click();
  await a.ver('Pedido enviado!');
  assert.equal(chaves[0], chaves[1]);
  const e = await a.admin('GET', '/entregas');
  assert.equal(e.length, antes + 1); assert.equal(e[0].total, 3600); assert.equal(e[0].troco_para, 5000);
  await foto(a, 'delivery-enviado');
  assert.equal(await a.pagina.getByText('Sem conexão com o caixa').count(), 0);
  await a.botao('Fazer outro pedido').click();
  assert.equal(await a.campo('Telefone com DDD').inputValue(), '');
  a.semErros();
});

test('Delivery no celular: cliente novo, bairro novo, outro endereço e retirada', async (t) => {
  const a = await iniciar(t, { largura: 360, altura: 740 }, 'delivery');
  await a.admin('POST', '/ajustes', { letra: 'enorme' }); await a.pagina.reload();
  await a.campo('Telefone com DDD').fill('51911112222');
  await a.ver('Cliente novo.');
  await a.campo('Nome do cliente').fill('Pessoa Inventada');
  await a.campo('Rua').fill('Rua Inventada'); await a.campo('Número').fill('10');
  await a.botao('O bairro não está na lista').click();
  await a.campo('Nome do bairro novo').fill('Jardim Teste'); await a.pagina.getByLabel('Taxa de entrega').fill('7,50');
  await foto(a, 'delivery-celular-novo'); await a.semSobra();
  await a.botao('Salvar bairro').click();
  await a.botao('Salvar cliente').click();
  await a.ver('Rua Inventada, 10 - Jardim Teste'); await a.ver('R$ 7,50');
  await a.botao('Outro endereço').click();
  await a.campo('Rua').fill('Avenida Teste'); await a.campo('Número').fill('20'); await a.pagina.getByRole('combobox').selectOption({ label: 'Centro: R$ 5,00' }); await a.pagina.getByLabel('Nome deste endereço').fill('Trabalho');
  await a.botao('Salvar este endereço').click();
  assert.equal(await a.botao('Trabalho Avenida Teste, 20 - Centro').getAttribute('aria-pressed'), 'true');
  await a.botao('Colocar mais um X-Bacon').first().click();
  await a.botao('Pix').click(); await foto(a, 'delivery-celular-pronto'); await a.semSobra();
  await a.botao('Vem buscar').click();
  await a.botao('Enviar para a cozinha').click(); await a.ver('Pedido enviado!');
  const [v] = await a.admin('GET', '/entregas');
  assert.equal(v.tipo, 'retirada'); assert.equal(v.total, 3400);
  a.semErros();
});

test('Atendente não cria bairro: é avisado para chamar o gestor', async (t) => {
  const a = await iniciar(t, { papel: 'atendente' }, 'delivery');
  await a.campo('Telefone com DDD').fill('51933334444');
  await a.botao('O bairro não está na lista').click(); await a.ver('Chame o gestor.');
  assert.equal(await a.campo('Nome do bairro novo').count(), 0); a.semErros();
});

test('Entregas: aceita o do aplicativo, leva até entregue, recebe antes e cancela', async (t) => {
  const a = await iniciar(t, { largura: 1280, altura: 900 }, 'entregas');
  const cliente = await a.admin('GET', '/clientes?telefone=1&q=51900000000');
  await a.admin('POST', '/vendas', { chave: 'teste-retirada', tipo: 'retirada', cliente_id: cliente.id, forma_id: 2, itens: [{ produto_id: 1, qtd: 1 }] });
  const app = a.servidor.vendas.receberExterno(externo);
  await a.pagina.reload();
  const cartao = (id) => a.pagina.getByRole('article', { name: 'Pedido ' + id, exact: true });
  const lista = await a.admin('GET', '/entregas'); const entrega = lista.find((v) => v.tipo === 'entrega' && !v.canal), retirada = lista.find((v) => v.tipo === 'retirada');
  await cartao(app.id).getByText('Já pagou no aplicativo').waitFor();
  await cartao(app.id).getByText('Para cancelar, use o aplicativo iFood.').waitFor();
  assert.equal(await cartao(app.id).getByRole('button', { name: 'Cancelar pedido' }).count(), 0);
  await cartao(entrega.id).getByText('Cobrar R$ 42,00').waitFor(); await cartao(entrega.id).getByText('Levar R$ 58,00 de troco').waitFor();
  await foto(a, 'entregas-grande'); await a.semSobra();
  await a.pagina.setViewportSize({ width: 360, height: 740 }); await foto(a, 'entregas-celular'); await a.semSobra(); await a.pagina.setViewportSize({ width: 1280, height: 900 });
  // Sem internet, o aplicativo não aceita: aparece o erro e o pedido fica onde estava
  a.servidor.integracoes.informar = async () => { throw new Error('sem internet'); };
  await cartao(app.id).getByRole('button', { name: 'Aceitar pedido' }).click(); await a.ver('Algo deu errado. Tente de novo.');
  a.servidor.integracoes.informar = async () => {};
  // Aplicativo: já está pago, então vai direto até o fim
  for (const b of ['Aceitar pedido', 'Saiu para entrega', 'Foi entregue']) await cartao(app.id).getByRole('button', { name: b }).click();
  await a.pagina.getByRole('region', { name: 'Entregue' }).getByText('Cliente App').waitFor();
  // Entrega em dinheiro: só vira entregue depois de receber
  await cartao(entrega.id).getByRole('button', { name: 'Saiu para entrega' }).click();
  await cartao(entrega.id).getByRole('button', { name: 'Receber e entregar' }).click();
  await a.botao('Receber R$ 42,00').click(); await a.ver('Pagamento recebido!');
  assert.equal((await a.admin('GET', '/vendas/' + entrega.id)).entrega_status, 'rua');
  await a.botao('Pronto').click();
  await a.pagina.getByRole('region', { name: 'Entregue' }).getByRole('article', { name: 'Pedido ' + entrega.id, exact: true }).waitFor();
  assert.equal((await a.admin('GET', '/vendas/' + entrega.id)).status, 'paga');
  // Retirada: da cozinha vai direto para entregue. Aqui ela é cancelada.
  assert.equal(await cartao(retirada.id).getByRole('button', { name: 'Saiu para entrega' }).count(), 0);
  await cartao(retirada.id).getByRole('button', { name: 'Cancelar pedido' }).click();
  await a.pagina.getByLabel('Qual o motivo?').fill('Cliente desistiu');
  await foto(a, 'entregas-cancelar');
  await a.pagina.getByRole('dialog').getByRole('button', { name: 'Cancelar pedido' }).click();
  await cartao(retirada.id).waitFor({ state: 'detached' });
  assert.equal((await a.admin('GET', '/vendas/' + retirada.id)).motivo_cancelamento, 'Cliente desistiu');
  a.semErros();
});

test('Entregas: atendente não vê o botão de cancelar, e retirada paga vai direto para entregue', async (t) => {
  const a = await iniciar(t, { papel: 'atendente' }, 'entregas');
  const cliente = await a.admin('GET', '/clientes?telefone=1&q=51900000000');
  const v = await a.admin('POST', '/vendas', { chave: 'teste-retirada', tipo: 'retirada', cliente_id: cliente.id, forma_id: 2, itens: [{ produto_id: 1, qtd: 1 }] });
  await a.admin('POST', `/vendas/${v.id}/pagar`, { chave: 'teste-pagamento', forma_id: 2, recebido: v.falta });
  await a.botao('Cliente buscou').click();
  await a.pagina.getByRole('region', { name: 'Entregue' }).getByText('Veio buscar').waitFor();
  assert.equal(await a.botao('Cancelar pedido').count(), 0);
  assert.equal((await a.admin('GET', '/vendas/' + v.id)).status, 'paga'); a.semErros();
});

test('Clientes: busca, corrige, mexe nos endereços, baixa os dados e apaga', async (t) => {
  const a = await iniciar(t, {}, 'clientes');
  const outro = await a.admin('POST', '/clientes', { nome: 'Pessoa Inventada', telefone: '51911112222', endereco: { rua: 'Rua Inventada', numero: '10', bairro_id: 1 } });
  await a.campo('Procurar cliente').fill('ninguem'); await a.ver('Ninguém encontrado.');
  await a.campo('Procurar cliente').fill(''); await a.ver('Cliente Exemplo'); await a.ver('Pessoa Inventada'); await foto(a, 'clientes-busca');
  await a.campo('Procurar cliente').fill('inventada'); await a.botao('Pessoa Inventada', false).click();
  // Telefone de outra pessoa não passa, e o que foi digitado continua na tela
  await a.campo('Telefone com DDD').fill('51900000000'); await a.botao('Salvar').click(); await a.ver('Este telefone já é de outro cliente.');
  assert.equal(await a.campo('Telefone com DDD').inputValue(), '51900000000');
  await a.campo('Telefone com DDD').fill('+55 (51) 95555-6666'); await a.campo('Nome').fill('Pessoa Corrigida'); await a.botao('Salvar').click(); await a.ver('Cadastro salvo.');
  assert.equal((await a.admin('GET', '/clientes/' + outro.id)).telefone, '51955556666');
  await a.botao('Colocar outro endereço').click();
  await a.campo('Rua').fill('Avenida Teste'); await a.campo('Número').fill('20'); await a.pagina.getByRole('combobox').selectOption({ index: 1 }); await a.pagina.getByLabel('Nome deste endereço').fill('Trabalho');
  await a.botao('Salvar este endereço').click(); await a.ver('Avenida Teste, 20'); await foto(a, 'clientes-ficha'); await a.semSobra();
  await a.pagina.setViewportSize({ width: 360, height: 740 }); await foto(a, 'clientes-celular'); await a.semSobra();
  await a.botao('Apagar endereço Casa').click(); await a.pagina.getByRole('dialog').getByRole('button', { name: 'Apagar endereço' }).click();
  await a.pagina.getByText('Rua Inventada, 10').first().waitFor({ state: 'detached' });
  const [arquivo] = await Promise.all([a.pagina.waitForEvent('download'), a.botao('Baixar os dados do cliente').click()]);
  const dados = JSON.parse(fs.readFileSync(await arquivo.path(), 'utf8'));
  assert.equal(dados.nome, 'Pessoa Corrigida'); assert.deepEqual(dados.pedidos, []);
  await a.botao('Apagar cadastro').click(); await a.botao('Apagar para sempre').click(); await a.ver('Cadastro apagado.');
  await assert.rejects(a.admin('GET', '/clientes/' + outro.id), /não encontrado/); a.semErros();
});

test('Clientes: com pedido em andamento não apaga; atendente não vê os botões da LGPD', async (t) => {
  const a = await iniciar(t, {}, 'clientes');
  await a.botao('Cliente Exemplo', false).click(); await a.botao('Apagar cadastro').click(); await a.botao('Apagar para sempre').click();
  await a.ver('Este cliente tem pedido em andamento.'); a.semErros();
  const b = await iniciar(t, { papel: 'atendente' }, 'clientes');
  await b.botao('Cliente Exemplo', false).click(); await b.ver('Rua de Exemplo, 100');
  assert.equal(await b.botao('Apagar cadastro').count(), 0); assert.equal(await b.botao('Baixar os dados do cliente').count(), 0); b.semErros();
});
