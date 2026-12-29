// Telas de Delivery, Entregas e Clientes, usadas como uma pessoa usaria
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { abrir } = require('./apoio');

// Para guardar imagens das telas:  CAPTURAS=/alguma/pasta node --test ...
const foto = async (a, nome) => { if (!process.env.CAPTURAS) return; await a.pagina.waitForTimeout(300); await a.pagina.screenshot({ path: `${process.env.CAPTURAS}/v2-${nome}-${a.pagina.viewportSize().width}.png` }); };
const iniciar = async (t, opcoes, tela) => {
  const a = await abrir(opcoes); t.after(a.fechar); a.pagina.setDefaultTimeout(15000);
  a.botao = (nome, exato = true) => a.pagina.getByRole('button', { name: nome, exact: exato });
  a.campo = (nome) => a.pagina.getByLabel(nome, { exact: true });
  a.ver = (texto) => a.pagina.getByText(texto).first().waitFor();
  a.ir = (x) => a.pagina.evaluate((h) => { location.hash = h; }, x);
  // A página nunca rola (nem para o lado), nada fica mais largo que a sua parte e o botão principal está à vista
  a.semSobra = async () => assert.deepEqual(await a.pagina.evaluate(() => {
    const raiz = document.documentElement, ruins = [];
    if (raiz.scrollHeight > innerHeight || raiz.scrollWidth > innerWidth) ruins.push('a página rola');
    for (const e of document.querySelectorAll('.palco, .tela, .tela-meio, .tela-topo, .tela-pe, .janela-meio, .janela-pe, .entregas-lista, .abas')) if (e.scrollWidth > e.clientWidth + 1) ruins.push('largo demais: ' + e.className);
    for (const e of document.querySelectorAll('.cardapio-item')) if (e.scrollHeight > e.clientHeight + 1) ruins.push('produto cortado');
    for (const e of document.querySelectorAll('.tela-pe .botao.grande, .janela-pe .botao')) { const q = e.getBoundingClientRect(); if (q.height && (q.bottom > innerHeight || q.top < 0 || q.height < 47)) ruins.push('botão cortado: ' + e.textContent); }
    return ruins;
  }), []);
  a.semErros = () => assert.deepEqual(a.erros, []);
  // Os testes nunca falam com o aplicativo de verdade
  a.servidor.integracoes.informar = async () => {};
  await a.pagina.locator('.casca').waitFor(); await a.ir(tela); return a;
};
const externo = { canal: 'iFood', id: 'x1', numero: '4821', tipo: 'entrega', cliente: 'Cliente App', telefone: '', endereco: 'Rua A, 1', bairro: 'Centro', taxa: 500, total: 3300, pago_online: 3300, itens: [{ nome: 'X-Burger', codigo: '', qtd: 1, preco: 2800, detalhes: '' }], pagamento: 'Já pago no aplicativo', troco_para: 0, recado: '' };

const colocar = async (a, produto) => { await a.botao('Colocar ' + produto, false).first().click(); await a.pagina.getByRole('dialog').getByRole('button', { name: 'Colocar no pedido' }).click(); };

test('Delivery: acha o cliente, confere o troco, e a rede que cai não repete o pedido', async (t) => {
  const a = await iniciar(t, { papel: 'atendente', largura: 1366, altura: 700 }, 'delivery');
  const antes = (await a.admin('GET', '/entregas')).length;
  await a.admin('POST', '/clientes', { nome: 'João Inventado', telefone: '51911112222', endereco: { rua: 'Rua Inventada', numero: '10', bairro_id: 1 } });
  for (let i = 0; i < 12; i++) await a.admin('POST', '/clientes', { nome: 'Pessoa Fictícia ' + (i + 1), telefone: '519222200' + (10 + i), ...(i % 3 ? { endereco: { rua: 'Rua do Teste', numero: String(i), bairro_id: 1 + i % 3 } } : {}) });
  // Ao abrir, os clientes já aparecem, com o endereço. Procura sem acento, por nome ou por telefone, no mesmo campo.
  await a.ver('João Inventado'); await a.ver('Rua de Exemplo, 100 - '); await a.semSobra(); await foto(a, 'delivery-clientes');
  const cartoes = a.pagina.locator('.clientes-cartao'), so = async (busca, nome) => { await a.campo('Procurar cliente').fill(busca); await a.pagina.waitForFunction((n) => { const c = document.querySelectorAll('.clientes-cartao'); return c.length === 1 && c[0].innerText.includes(n); }, nome); };
  await so('JOAO inv', 'João Inventado'); await so('+55 51 90000 0000', 'Cliente Exemplo'); await so('(51) 91111-2222', 'João Inventado'); await so('exemplo', 'Cliente Exemplo');
  await cartoes.click();
  await a.pagina.getByRole('region', { name: 'Pedido' }).getByText('(51) 90000-0000').waitFor();
  // O botão principal sempre diz o que falta e leva até lá
  await a.botao('Escolher os itens').click(); await colocar(a, 'X-Burger');
  await a.botao('Escolher o pagamento').click(); await a.botao('Dinheiro').click();
  await a.pagina.getByLabel('Troco para quanto?').fill('10,00');
  await a.ver('Precisa ser R$ 36,00 ou mais.');
  assert.equal(await a.botao('Enviar para a cozinha').count(), 0); assert.ok(await a.botao('Corrigir o troco').isVisible());
  await a.pagina.getByLabel('Troco para quanto?').fill('50,00');
  await a.campo('Recado para a cozinha').fill('Sem guardanapo');
  // Outra tela muda alguma coisa: o que foi digitado continua aqui
  await a.admin('POST', '/mesas/1/pedido', { chave: 'teste-mudou-1', itens: [{ produto_id: 1, qtd: 1 }] });
  await a.pagina.waitForTimeout(300);
  assert.equal(await a.campo('Recado para a cozinha').inputValue(), 'Sem guardanapo');
  await a.semSobra(); await foto(a, 'delivery-pronto');
  // Trocar o cliente não perde os itens
  await a.botao('Trocar o cliente').click(); await a.campo('Procurar cliente').fill('joao'); await a.botao('João Inventado', false).click();
  await a.ver('Rua Inventada, 10'); await a.ver('R$ 33,00');
  // O pedido chega ao servidor, mas a resposta se perde
  let vezes = 0; const chaves = [];
  await a.pagina.route('**/api/vendas', async (r) => { chaves.push(r.request().postDataJSON().chave); if (vezes++ === 0) { await r.fetch(); await r.abort(); } else await r.continue(); });
  await a.botao('Enviar para a cozinha').click();
  await a.ver('Sem conexão com o caixa. Confira');
  await a.botao('Enviar para a cozinha').click();
  await a.ver('Pedido enviado!'); await a.ver('Conferir a nota'); await foto(a, 'delivery-nota'); await a.botao('Imprimir').click(); await a.pagina.locator('dialog').waitFor({ state: 'detached' });
  assert.equal(chaves[0], chaves[1]);
  const e = await a.admin('GET', '/entregas');
  assert.equal(e.length, antes + 1); assert.equal(e[0].total, 3300); assert.equal(e[0].troco_para, 5000); assert.equal(e[0].cliente.nome, 'João Inventado');
  await a.semSobra(); await foto(a, 'delivery-enviado');
  assert.equal(await a.pagina.getByText('Sem conexão com o caixa').count(), 0);
  await a.botao('Fazer outro pedido').click();
  await a.ver('Nenhum cliente escolhido'); await a.ver('Nenhum item ainda.'); assert.equal(await a.campo('Procurar cliente').inputValue(), '');
  a.semErros();
});

test('Delivery no celular: três passos, cliente novo, bairro novo, outro endereço e retirada', async (t) => {
  const a = await iniciar(t, { largura: 360, altura: 600 }, 'delivery');
  await a.ver('Cliente Exemplo'); await a.semSobra(); await foto(a, 'delivery-passo1');
  // Telefone sem cadastro: o cliente novo já vem com ele
  await a.campo('Procurar cliente').fill('51911112222'); await a.ver('Ninguém encontrado'); await foto(a, 'delivery-ninguem');
  await a.botao('Cliente novo').click();
  assert.equal(await a.campo('Telefone com DDD').inputValue(), '(51) 91111-2222');
  await a.campo('Nome do cliente').fill('Pessoa Inventada');
  await a.campo('Rua').fill('Rua Inventada'); await a.campo('Número').fill('10');
  assert.ok(await a.botao('Escolha o bairro').isDisabled());
  await a.botao('O bairro não está na lista').click();
  await a.campo('Nome do bairro novo').fill('Jardim Teste'); await a.pagina.getByLabel('Taxa de entrega').fill('7,50');
  await a.semSobra(); await foto(a, 'delivery-novo');
  await a.botao('Salvar bairro').click();
  await a.botao('Salvar cliente').click();
  await a.ver('Rua Inventada, 10 - Jardim Teste'); await a.semSobra(); await foto(a, 'delivery-quem');
  await a.botao('Mudar o endereço').click(); await a.botao('Endereço novo').click();
  await a.campo('Rua').fill('Avenida Teste'); await a.campo('Número').fill('20'); await a.pagina.getByRole('combobox').selectOption({ label: 'Centro: R$ 5,00' }); await a.pagina.getByLabel('Nome deste endereço').fill('Trabalho');
  await a.botao('Salvar este endereço').click();
  await a.ver('Avenida Teste, 20 - Centro');
  await a.botao('Escolher os itens').click(); assert.ok(await a.botao('Toque nos produtos').isDisabled());
  await colocar(a, 'X-Bacon'); await a.semSobra(); await foto(a, 'delivery-itens');
  await a.botao('Conferir o pedido', false).click();
  await a.ver('R$ 39,00'); await a.semSobra(); await foto(a, 'delivery-conferir');
  await a.botao('Escolher o pagamento').click(); await a.botao('Pix').click();
  await a.botao('Vem buscar').click(); await a.ver('Vem buscar, sem taxa');
  await a.botao('Enviar para a cozinha').click(); await a.ver('Pedido enviado!'); await a.botao('Não imprimir').click(); await a.semSobra();
  const [v] = await a.admin('GET', '/entregas');
  assert.equal(v.tipo, 'retirada'); assert.equal(v.total, 3400);
  // Retirada: não pede endereço. Um nome sem cadastro também já vem preenchido.
  await a.botao('Fazer outro pedido').click(); await a.botao('Cliente Exemplo', false).click(); await a.botao('Vem buscar').click();
  await a.botao('Trocar o cliente').click(); await a.campo('Procurar cliente').fill('Nome Inventado'); await a.ver('Ninguém encontrado'); await a.botao('Cliente novo').click();
  assert.equal(await a.campo('Nome do cliente').inputValue(), 'Nome Inventado'); assert.equal(await a.campo('Rua').count(), 0);
  // Telefone que já é de outra pessoa: avisa e não perde o que foi digitado
  await a.campo('Telefone com DDD').fill('51900000000'); await a.botao('Salvar cliente').click(); await a.ver('Este telefone já tem cadastro.');
  assert.equal(await a.campo('Nome do cliente').inputValue(), 'Nome Inventado');
  await a.campo('Telefone com DDD').fill('51933334444'); await a.botao('Salvar cliente').click(); await a.ver('(51) 93333-4444');
  // Mudou para entrega: pede o endereço que falta
  await a.botao('Entregar').click(); await a.botao('Colocar o endereço').click(); await a.campo('Rua').waitFor();
  a.semErros();
});

test('Delivery: com dois endereços, a pessoa precisa escolher', async (t) => {
  const a = await iniciar(t, { papel: 'atendente' }, 'delivery');
  const c = await a.admin('GET', '/clientes?telefone=1&q=51900000000');
  await a.admin('POST', `/clientes/${c.id}/enderecos`, { apelido: 'Trabalho', rua: 'Avenida Teste', numero: '20', bairro_id: 1 });
  await a.botao('Cliente Exemplo', false).click(); await a.ver('Entregar onde?');
  await a.botao('Escolher o endereço').click(); await a.botao('Trabalho', false).click();
  await a.ver('Taxa de entrega'); assert.equal(await a.pagina.getByText('Entregar onde?').count(), 0); a.semErros();
});

test('Atendente não cria bairro: é avisado para chamar o gestor', async (t) => {
  const a = await iniciar(t, { papel: 'atendente' }, 'delivery');
  await a.botao('Cliente novo').click();
  await a.botao('O bairro não está na lista').click(); await a.ver('Chame o gestor.');
  assert.equal(await a.campo('Nome do bairro novo').count(), 0); a.semErros();
});

test('Entregas: aceita o do aplicativo, leva até entregue, recebe antes e cancela', async (t) => {
  const a = await iniciar(t, { largura: 1366, altura: 700 }, 'entregas');
  const cliente = await a.admin('GET', '/clientes?telefone=1&q=51900000000');
  await a.admin('POST', '/vendas', { chave: 'teste-retirada', tipo: 'retirada', cliente_id: cliente.id, forma_id: 2, itens: [{ produto_id: 1, qtd: 1 }] });
  const app = a.servidor.vendas.receberExterno(externo);
  await a.pagina.reload();
  const cartao = (id) => a.pagina.getByRole('article', { name: 'Pedido ' + a.servidor.vendas.ler(id).rotulo, exact: true });
  const lista = await a.admin('GET', '/entregas'); const entrega = lista.find((v) => v.tipo === 'entrega' && !v.canal), retirada = lista.find((v) => v.tipo === 'retirada');
  await cartao(app.id).getByText('Já pagou no aplicativo').waitFor();
  await cartao(app.id).getByText('Para cancelar, use o aplicativo iFood.').waitFor();
  assert.equal(await cartao(app.id).getByRole('button', { name: 'Cancelar pedido' }).count(), 0);
  await cartao(entrega.id).getByText('Cobrar R$ 42,00').waitFor(); await cartao(entrega.id).getByText('Levar R$ 58,00 de troco').waitFor();
  await foto(a, 'entregas'); await a.semSobra();
  // No celular, uma aba para cada coluna
  await a.pagina.setViewportSize({ width: 360, height: 600 }); await a.semSobra(); await foto(a, 'entregas');
  assert.ok(await cartao(app.id).isVisible()); assert.ok(!await cartao(entrega.id).isVisible());
  await a.botao('Cozinha', false).last().click(); assert.ok(await cartao(entrega.id).isVisible()); assert.ok(!await cartao(app.id).isVisible()); await foto(a, 'entregas-cozinha');
  await a.pagina.setViewportSize({ width: 1366, height: 700 });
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
  await a.pagina.getByRole('region', { name: 'Entregue' }).getByRole('article', { name: 'Pedido ' + entrega.rotulo, exact: true }).waitFor();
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

test('Entregas: mostra com qual motoboy está, e o texto dele não vira código', async (t) => {
  const a = await iniciar(t, { largura: 1366, altura: 700 }, 'entregas');
  const b = a.servidor.banco, { id } = b.um("SELECT id FROM vendas WHERE tipo = 'entrega' AND status = 'aberta' ORDER BY id LIMIT 1");
  b.executar("DELETE FROM funcionarios WHERE papel = 'motoboy'"); b.executar("INSERT INTO funcionarios (nome, papel, pin_hash) VALUES ('Moto <b>Um</b>', 'motoboy', 'z')");
  b.executar("INSERT INTO entregas_motoboy (venda_id, funcionario_id, saiu_em) SELECT ?, id, '2026-12-28 20:10:00' FROM funcionarios WHERE papel = 'motoboy'", id);
  const mudou = () => a.pagina.evaluate(() => window.dispatchEvent(new Event('mudou')));
  const mostra = async (etapa, resultado, forma, motivo, texto) => {
    b.executar('UPDATE vendas SET entrega_status = ? WHERE id = ?', etapa, id);
    if (resultado) b.executar("UPDATE entregas_motoboy SET resultado = ?, resultado_em = '2026-12-28 20:32:00', forma_id = ?, motivo = ? WHERE venda_id = ?", resultado, forma, motivo, id);
    await mudou(); await a.pagina.locator('.entregas-motoboy', { hasText: texto }).waitFor();
  };
  await mostra('rua', '', null, '', 'Com Moto <b>Um</b> desde 20:10');
  b.executar("UPDATE entregas_motoboy SET chegou_em = '2026-12-28 20:25:00' WHERE venda_id = ?", id); await mostra('rua', '', null, '', 'Chegou no cliente às 20:25.');
  await mostra('rua', 'voltou', null, 'Ninguém atendeu', 'Moto <b>Um</b> não conseguiu entregar: Ninguém atendeu'); await foto(a, 'entregas-motoboy');
  // Entregue por ele, mas o dinheiro ainda não chegou no caixa: fica em Entregues, com o que falta
  await mostra('rua', 'entregue', 1, '', 'Moto <b>Um</b> entregou às 20:32'); const pronto = a.pagina.getByRole('region', { name: 'Entregues' }).getByRole('article', { name: 'Pedido ' + a.servidor.vendas.ler(id).rotulo, exact: true });
  await pronto.getByText(/Falta receber R\$.*do motoboy/).waitFor(); await foto(a, 'entregas-falta-receber'); await a.pagina.getByRole('region', { name: 'Na rua' }).getByText('Nenhum pedido.').waitFor();
  await pronto.getByRole('button', { name: 'Receber do motoboy' }).click(); await a.pagina.getByRole('dialog').waitFor(); await a.pagina.keyboard.press('Escape');
  await mostra('entregue', 'entregue', 1, '', 'Moto <b>Um</b> entregou às 20:32'); await a.ver('Saiu às 20:10. Chegou no cliente às 20:25.');
  b.executar('DELETE FROM entregas_motoboy WHERE venda_id = ?', id); await mudou(); await a.pagina.locator('.entregas-motoboy').waitFor({ state: 'detached' });
  a.semErros();
});

test('Clientes: busca, corrige, mexe nos endereços, baixa os dados e apaga', async (t) => {
  const a = await iniciar(t, { largura: 1366, altura: 700 }, 'clientes');
  const outro = await a.admin('POST', '/clientes', { nome: 'Pessoa Inventada', telefone: '51911112222', endereco: { rua: 'Rua Inventada', numero: '10', bairro_id: 1 } });
  await a.campo('Procurar cliente').fill('ninguem'); await a.ver('Ninguém encontrado');
  await a.campo('Procurar cliente').fill(''); await a.ver('Cliente Exemplo'); await a.ver('Pessoa Inventada'); await a.semSobra(); await foto(a, 'clientes');
  await a.campo('Procurar cliente').fill('inventada'); await a.botao('Pessoa Inventada', false).click();
  // Telefone de outra pessoa não passa, e o que foi digitado continua na tela
  await a.campo('Telefone com DDD').fill('51900000000'); await a.botao('Salvar').click(); await a.ver('Este telefone já é de outro cliente.');
  assert.equal(await a.campo('Telefone com DDD').inputValue(), '(51) 90000-0000');
  await a.campo('Telefone com DDD').fill('+55 (51) 95555-6666'); await a.campo('Nome').fill('Pessoa Corrigida'); await a.botao('Salvar').click(); await a.ver('Cadastro salvo.');
  assert.equal((await a.admin('GET', '/clientes/' + outro.id)).telefone, '51955556666');
  await a.botao('Colocar outro endereço').click();
  await a.campo('Rua').fill('Avenida Teste'); await a.campo('Número').fill('20'); await a.pagina.getByRole('combobox').selectOption({ index: 1 }); await a.pagina.getByLabel('Nome deste endereço').fill('Trabalho');
  await a.botao('Salvar este endereço').click(); await a.ver('Avenida Teste, 20'); await a.semSobra(); await foto(a, 'clientes-ficha');
  await a.pagina.setViewportSize({ width: 360, height: 600 }); await a.semSobra(); await foto(a, 'clientes-ficha');
  // No celular, uma parte de cada vez
  assert.ok(!await a.campo('Procurar cliente').isVisible()); await a.botao('Voltar para a lista').click(); assert.ok(await a.campo('Procurar cliente').isVisible()); await foto(a, 'clientes');
  await a.campo('Procurar cliente').fill(''); await a.botao('Pessoa Corrigida', false).click();
  await a.botao('Apagar endereço Casa').click(); await a.pagina.getByRole('dialog').getByRole('button', { name: 'Apagar endereço' }).click();
  await a.pagina.getByText('Rua Inventada, 10').first().waitFor({ state: 'detached' });
  const [arquivo] = await Promise.all([a.pagina.waitForEvent('download'), a.botao('Baixar os dados do cliente').click()]);
  const dados = JSON.parse(fs.readFileSync(await arquivo.path(), 'utf8'));
  assert.equal(dados.nome, 'Pessoa Corrigida'); assert.deepEqual(dados.pedidos, []);
  await a.botao('Apagar cadastro').click(); await a.botao('Apagar para sempre').click(); await a.ver('Cadastro apagado.');
  await assert.rejects(a.admin('GET', '/clientes/' + outro.id), /não encontrado/); a.semErros();
});

test('Clientes: adiciona pela tela, com ou sem endereço, e não repete o telefone', async (t) => {
  const a = await iniciar(t, { largura: 1366, altura: 700, papel: 'atendente' }, 'clientes'), p = a.pagina;
  await a.semSobra(); await foto(a, 'clientes-adicionar');
  // Só nome e telefone. O telefone procurado já vem escrito
  await a.campo('Procurar cliente').fill('51933334444'); await a.ver('Ninguém encontrado'); await p.keyboard.press('Alt+N');
  assert.match(await a.campo('Telefone com DDD').inputValue(), /93333/); await a.campo('Nome do cliente').fill('Pessoa Nova');
  // Começou o endereço: precisa terminar
  await a.campo('Número').fill('5'); await a.botao('Falta a rua').waitFor(); await a.campo('Número').fill('');
  await a.semSobra(); await foto(a, 'clientes-novo'); await a.botao('Salvar cliente').click(); await a.ver('Cliente salvo.'); await a.ver('Nenhum endereço salvo.');
  assert.equal(await a.campo('Procurar cliente').inputValue(), ''); await a.botao('Pessoa Nova', false).waitFor();
  // O mesmo telefone abre o cadastro que já existe
  await a.botao('Adicionar cliente').click(); await a.campo('Nome do cliente').fill('Outro Nome'); await a.campo('Telefone com DDD').last().fill('(51) 93333-4444'); await a.botao('Salvar cliente').click();
  await a.ver('Este telefone já tem cadastro: Pessoa Nova. Confira a ficha.');
  assert.equal((await a.admin('GET', '/clientes?q=Outro')).length, 0);
  // No celular, com endereço
  await p.setViewportSize({ width: 360, height: 600 }); await a.botao('Voltar para a lista').click(); await a.semSobra(); await foto(a, 'clientes-adicionar');
  await a.botao('Adicionar cliente').click(); await a.campo('Nome do cliente').fill('Pessoa Completa'); await a.campo('Telefone com DDD').fill('51944445555');
  await a.campo('Rua').fill('Rua Inventada'); await a.campo('Número').fill('10'); await a.botao('Escolha o bairro').waitFor(); await p.getByRole('combobox').selectOption({ index: 1 });
  await a.semSobra(); await foto(a, 'clientes-novo'); await a.botao('Salvar cliente').click(); await p.locator('.clientes-ficha').getByText('Rua Inventada, 10').waitFor(); a.semErros();
});

test('Clientes: com pedido em andamento não apaga; atendente não vê os botões da LGPD', async (t) => {
  const a = await iniciar(t, { largura: 1366, altura: 700 }, 'clientes');
  await a.botao('Cliente Exemplo', false).click(); await a.botao('Apagar cadastro').click(); await a.botao('Apagar para sempre').click();
  await a.ver('Este cliente tem pedido em andamento.'); a.semErros();
  const b = await iniciar(t, { papel: 'atendente' }, 'clientes');
  await b.botao('Cliente Exemplo', false).click(); await b.ver('Rua de Exemplo, 100');
  assert.equal(await b.botao('Apagar cadastro').count(), 0); assert.equal(await b.botao('Baixar os dados do cliente').count(), 0); b.semErros();
});

test('A página não rola em nenhum tamanho, nem com letra enorme', async (t) => {
  const a = await iniciar(t, {}, 'delivery');
  a.servidor.vendas.receberExterno(externo); await a.pagina.evaluate(() => localStorage.setItem('avisar-pedidos', '0')); // o cartão de pedido novo tem o teste dele
  for (const [largura, altura, letra] of [[1366, 700, 'normal'], [911, 460, 'normal'], [390, 780, 'normal'], [360, 600, 'normal'], [1920, 1000, 'normal'], [1366, 700, 'enorme'], [360, 600, 'enorme']]) {
    const nome = (x) => x + (letra === 'enorme' ? '-enorme' : '');
    await a.pagina.setViewportSize({ width: largura, height: altura }); await a.admin('POST', '/ajustes', { letra }); await a.pagina.reload(); await a.pagina.locator('.casca').waitFor();
    await a.ir('delivery'); await a.botao('Cliente Exemplo', false).waitFor(); await a.semSobra(); await foto(a, nome('t-delivery-1'));
    await a.botao('Cliente novo').click(); await a.campo('Rua').waitFor(); await a.semSobra(); await foto(a, nome('t-delivery-novo')); await a.botao('Fechar').click();
    await a.botao('Cliente Exemplo', false).click(); await a.ver('Rua de Exemplo, 100'); await a.semSobra();
    await a.pagina.getByRole('group', { name: 'Passos do pedido' }).getByRole('button', { name: 'Itens' }).click(); await colocar(a, 'X-Burger'); await a.semSobra(); await foto(a, nome('t-delivery-2'));
    if (largura < 761) { await a.botao('Conferir o pedido', false).click(); await a.semSobra(); }
    await a.botao('Escolher o pagamento').click(); await a.botao('Dinheiro').click(); await a.semSobra(); await foto(a, nome('t-delivery-3'));
    await a.ir('entregas'); await a.pagina.getByRole('article').first().waitFor(); await a.semSobra(); await foto(a, nome('t-entregas'));
    await a.ir('clientes'); await a.botao('Cliente Exemplo', false).click(); await a.botao('Apagar cadastro').waitFor(); await a.semSobra(); await foto(a, nome('t-clientes'));
  }
  a.semErros();
});
