// Testes de navegador: Caixa (vender e contas abertas), Receber, Abrir e fechar, impressão no Android
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { abrir } = require('./apoio');

const FOTOS = process.env.FOTOS; // pasta para guardar capturas (opcional)
const foto = async (p, nome) => { if (FOTOS) { await p.waitForTimeout(250); await p.screenshot({ path: `${FOTOS}/v2-${nome}.png` }); } };
const botao = (p, nome, exact = true) => p.getByRole('button', { name: nome, exact });
const janela = (p) => p.getByRole('dialog').last();
const usar = async (opcoes, fn) => { const a = await abrir(opcoes); try { a.pagina.setDefaultTimeout(8000); await fn(a, a.pagina); assert.deepEqual(a.erros, []); } finally { await a.fechar(); } };
// A página nunca rola: nem para baixo, nem para o lado
const semRolagem = async (p, onde = '') => assert.deepEqual(await p.evaluate(() => { const r = document.documentElement; return [r.scrollHeight <= innerHeight, r.scrollWidth <= innerWidth, [...document.querySelectorAll('.tela, .tela-meio, dialog, .janela-meio, .cartao')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className)]; }), [true, true, []], onde);
// O botão está inteiro dentro da tela e nada fica por cima dele (sem rolar nada)
const aVista = async (alvo, onde = '') => { await alvo.waitFor(); assert.ok(await alvo.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), `botão fora da vista ${onde}`); };
const ir = async (p, t) => { await p.locator('.lado').waitFor(); await p.evaluate((x) => { location.hash = x; }, t); };
const abertas = (a) => a.admin('GET', '/vendas/abertas');
const contas = async (p) => { await botao(p, /^Contas abertas/).click(); };
const cartao = (p, nome) => p.locator('.caixa-cartao', { hasText: nome });
const abrirConta = async (p, nome) => { await contas(p); await cartao(p, nome).click(); };
// Papéis da cozinha das vendas de balcão, cada um como lista de textos
const cozinha = async (a) => (await a.admin('GET', '/impressoes')).lista.filter((i) => i.titulo.startsWith('Cozinha: Balcão')).map((i) => i.conteudo.map((l) => l.t));

// ---------- Vender ----------
test('vender: 2 X-Burger, um sem cebola e sem ervilha, em linhas separadas; a cozinha só recebe depois de pagar', () => usar({ papel: 'atendente' }, async (a, p) => {
  const antes = (await cozinha(a)).length;
  assert.ok(await botao(p, 'Receber').isDisabled()); // nada escolhido ainda
  await botao(p, 'Colocar X-Burger, R$ 28,00').click();
  await janela(p).getByRole('button', { name: 'Colocar mais um X-Burger' }).click();
  const segundo = janela(p).getByRole('group', { name: '2º X-Burger' }); // a unidade nova já abre
  await segundo.getByRole('button', { name: 'Sem cebola' }).click(); await segundo.getByRole('button', { name: 'Sem ervilha' }).click(); await foto(p, 'caixa-personalizar-1280');
  await botao(p, /^Colocar no pedido/).click();
  const itens = p.locator('.caixa-conta .conferir-item'); await itens.nth(1).waitFor(); assert.equal(await itens.count(), 2);
  assert.doesNotMatch(await itens.nth(0).innerText(), /Sem/); assert.match(await itens.nth(1).innerText(), /Sem cebola, Sem ervilha/);
  // Bebida também tem opções
  await botao(p, 'Bebidas').click(); await botao(p, /^Colocar Suco natural/).click(); await botao(p, 'Sem gelo').click(); await botao(p, /^Colocar no pedido/).click();
  await p.getByLabel('Recado para a cozinha').fill('Para levar'); await foto(p, 'caixa-vender-1280');
  await p.locator('.caixa-total', { hasText: 'R$ 68,00' }).waitFor();
  await botao(p, 'Receber').click(); await botao(p, 'Dinheiro').waitFor();
  const v = (await abertas(a)).find((x) => x.tipo === 'balcao');
  assert.deepEqual(v.itens.map((i) => [i.nome, i.qtd, i.detalhes]), [['X-Burger', 1, ''], ['X-Burger', 1, 'Sem cebola, Sem ervilha'], ['Suco natural', 1, 'Sem gelo']]);
  assert.equal((await cozinha(a)).length, antes); // ainda não pagou: nada na cozinha
  await botao(p, 'Dinheiro').click(); await botao(p, 'R$ 100').click(); assert.match(await p.locator('.receber-troco').innerText(), /Troco\s*R\$ 32,00/);
  await botao(p, 'Receber R$ 68,00').click(); await p.getByText('Pagamento recebido!').waitFor(); assert.match(await p.locator('.receber-troco').innerText(), /R\$ 32,00/);
  const papeis = await cozinha(a); assert.equal(papeis.length, antes + 1);
  assert.deepEqual(papeis[0].slice(papeis[0].indexOf('1x X-Burger')).filter(Boolean), ['1x X-Burger', '1x X-Burger', '>> Sem cebola, Sem ervilha', '1x Suco natural', '>> Sem gelo', 'RECADO: Para levar']);
  // A tela volta limpa para a próxima venda
  await botao(p, 'Não imprimir').click(); await p.getByText('Toque nos produtos para montar o pedido.').waitFor(); assert.equal(await p.locator('.cardapio-qtd').count(), 0);
}));

test('vender: sair sem pagar manda para a cozinha, deixa em Contas abertas, e dá para receber depois', () => usar({ papel: 'atendente' }, async (a, p) => {
  const antes = (await cozinha(a)).length;
  await botao(p, 'Doces').click(); await botao(p, /^Colocar Pudim/).click(); await botao(p, /^Colocar no pedido/).click();
  await botao(p, 'Receber').click(); await botao(p, 'Pix').waitFor(); await botao(p, 'Fechar').click();
  assert.equal(await botao(p, /^Contas abertas/).getAttribute('aria-pressed'), 'true');
  await cartao(p, 'Balcão').getByText('Na cozinha, falta pagar').waitFor(); await p.getByText('Este pedido já foi para a cozinha.').waitFor(); await p.getByText(/^Balcão \d+ foi para a cozinha/).waitFor();
  assert.equal((await cozinha(a)).length, antes + 1); assert.equal((await abertas(a)).filter((v) => v.tipo === 'balcao').length, 1);
  await botao(p, 'Vender').click(); await p.getByText('Toque nos produtos para montar o pedido.').waitFor(); // não duplica
  await abrirConta(p, 'Balcão'); await botao(p, 'Receber').click(); await botao(p, 'Pix').click(); await botao(p, 'Receber R$ 14,00').click(); await p.getByText('Pagamento recebido!').waitFor(); await botao(p, 'Não imprimir').click();
  await cartao(p, 'Balcão').waitFor({ state: 'detached' }); assert.equal((await cozinha(a)).length, antes + 1);
}));

test('vender: envia para a cozinha sem receber, com o caixa fechado, e recebe depois sem repetir a comanda', () => usar({ papel: 'atendente' }, async (a, p) => {
  const antes = (await cozinha(a)).length;
  assert.ok(await botao(p, 'Enviar para a cozinha').isDisabled());
  await botao(p, 'Doces').click(); await botao(p, /^Colocar Pudim/).click(); await botao(p, /^Colocar no pedido/).click(); await foto(p, 'caixa-cozinha');
  await botao(p, 'Enviar para a cozinha').click(); await p.getByText(/^Balcão \d+ foi para a cozinha/).waitFor();
  await p.getByText('Toque nos produtos para montar o pedido.').waitFor(); assert.equal(await botao(p, 'Vender').getAttribute('aria-pressed'), 'true');
  assert.equal((await cozinha(a)).length, antes + 1);
  await abrirConta(p, 'Balcão'); await cartao(p, 'Balcão').getByText('Na cozinha, falta pagar').waitFor(); await p.getByText('Este pedido já foi para a cozinha.').waitFor(); await foto(p, 'caixa-na-cozinha');
  assert.equal(await botao(p, 'Enviar para a cozinha').count(), 0);
  await botao(p, 'Receber').click(); await botao(p, 'Pix').click(); await botao(p, 'Receber R$ 14,00').click(); await p.getByText('Pagamento recebido!').waitFor();
  assert.equal((await cozinha(a)).length, antes + 1);
}));

test('vender: a conexão caiu ao enviar para a cozinha; receber em seguida não cria outra venda', () => usar({}, async (a, p) => {
  const antes = (await cozinha(a)).length; let cair = true;
  await p.route('**/api/vendas', async (r) => { if (!cair || r.request().method() !== 'POST') return r.continue(); cair = false; await r.fetch(); await r.abort(); });
  await botao(p, 'Doces').click(); await botao(p, /^Colocar Pudim/).click(); await botao(p, /^Colocar no pedido/).click();
  await botao(p, 'Enviar para a cozinha').click(); await p.locator('.recado.erro').waitFor(); await botao(p, 'Receber').click(); await botao(p, 'Pix').waitFor();
  assert.equal((await abertas(a)).filter((v) => v.tipo === 'balcao').length, 1); assert.equal((await cozinha(a)).length, antes + 1);
}));

test('vender: a conexão caiu depois de gravar; tentar de novo não cria outra venda', () => usar({}, async (a, p) => {
  let cair = true;
  await p.route('**/api/vendas', async (r) => { if (!cair || r.request().method() !== 'POST') return r.continue(); cair = false; await r.fetch(); await r.abort(); });
  await botao(p, 'Doces').click(); await botao(p, /^Colocar Pudim/).click(); await botao(p, /^Colocar no pedido/).click();
  await botao(p, 'Receber').click(); await p.locator('.recado.erro').waitFor(); await botao(p, 'Receber').click(); await botao(p, 'Pix').waitFor();
  assert.equal((await abertas(a)).filter((v) => v.tipo === 'balcao').length, 1);
}));

test('balcão desligado em Ajustes: a tela mostra só as contas', () => usar({}, async (a, p) => {
  await a.admin('POST', '/ajustes', { usa_balcao: '0' }); await p.reload();
  await p.getByRole('heading', { name: 'Contas abertas' }).waitFor(); assert.equal(await botao(p, 'Vender').count(), 0); assert.equal(await p.getByLabel('Procurar no cardápio').count(), 0);
  await cartao(p, 'Mesa 7').click(); await botao(p, 'Receber').click(); await botao(p, 'Pix').click(); await botao(p, 'Receber R$ 36,00').click(); await p.getByText('Pagamento recebido!').waitFor();
}));

// ---------- Botões sempre à vista ----------
test('Receber fica dentro da tela, sem rolar, em todos os tamanhos e com letra enorme', () => usar({}, async (a, p) => {
  // Conta comprida, para obrigar a lista a rolar por dentro
  const { produtos } = await a.admin('GET', '/cardapio'); await a.admin('POST', '/mesas/4/pedido', { chave: 'conta-comprida', itens: produtos.map((x) => ({ produto_id: x.id, qtd: 1 })) }); await a.admin('POST', '/ajustes', { servico_pct: '10' });
  for (const letra of ['normal', 'enorme']) {
    await a.admin('POST', '/ajustes', { letra });
    for (const [largura, altura] of [[1366, 700], [911, 460], [390, 780], [360, 600]]) {
      const nome = `${largura}${letra === 'enorme' ? '-enorme' : ''}`, pequena = largura < 761;
      await p.setViewportSize({ width: largura, height: altura }); await p.reload(); await p.locator('.cardapio-item').first().waitFor();
      for (const n of ['X-Bacon', 'X-Burger', 'X-Salada', 'Batata frita']) { await botao(p, new RegExp(`^Colocar ${n}`)).click(); await aVista(botao(p, /^Colocar no pedido/), nome); await botao(p, /^Colocar no pedido/).click(); }
      assert.ok(await p.locator('.cardapio-item').first().evaluate((e) => e.scrollHeight <= e.clientHeight + 1), `produto amassado em ${nome}`);
      await semRolagem(p, `vender ${nome}`); await foto(p, `caixa-vender-${nome}`);
      if (pequena) { await aVista(botao(p, /^Ver o pedido/), nome); await botao(p, /^Ver o pedido/).click(); }
      await aVista(botao(p, 'Receber'), `vender ${nome}`); await aVista(botao(p, 'Enviar para a cozinha'), `vender ${nome}`); await semRolagem(p, `pedido ${nome}`); await foto(p, `caixa-pedido-${nome}`);
      if (pequena) await botao(p, 'Voltar aos produtos').click();
      await abrirConta(p, 'Mesa 4'); await aVista(botao(p, 'Receber'), `conta ${nome}`); await aVista(botao(p, 'Desconto'), `conta ${nome}`); await semRolagem(p, `conta ${nome}`); await foto(p, `caixa-conta-${nome}`);
      await botao(p, 'Receber').click(); await botao(p, 'Dinheiro').click(); await aVista(botao(p, /^Receber R\$/), `receber ${nome}`); await semRolagem(p, `receber ${nome}`); await foto(p, `receber-${nome}`);
    }
  }
}));

test('celular de 360x600: escolhe, confere e recebe', () => usar({ papel: 'atendente', largura: 360, altura: 600 }, async (a, p) => {
  await botao(p, 'Colocar X-Burger, R$ 28,00').click(); await botao(p, 'Sem cebola').click(); await botao(p, /^Colocar no pedido/).click();
  await botao(p, /^Ver o pedido/).click(); await p.locator('.caixa-conta').getByText('Sem cebola').waitFor();
  await botao(p, 'Colocar mais um X-Burger').click(); await p.locator('.caixa-total', { hasText: 'R$ 56,00' }).waitFor();
  await botao(p, 'Receber').click(); await botao(p, 'Dinheiro').click(); await botao(p, 'R$ 100').click(); await botao(p, 'Receber R$ 56,00').click();
  await p.getByText('Pagamento recebido!').waitFor(); assert.match(await p.locator('.receber-troco').innerText(), /R\$ 44,00/); await aVista(botao(p, 'Não imprimir')); await foto(p, 'receber-troco-360');
  await botao(p, 'Não imprimir').click(); await botao(p, 'Toque nos produtos').waitFor(); // voltou para os produtos, com o pedido limpo
}));

// ---------- Contas abertas ----------
test('contas: quem quer a conta vem primeiro, paga em dinheiro e mostra o troco', () => usar({}, async (a, p) => {
  await contas(p); await p.locator('.caixa-cartao').first().waitFor();
  assert.match(await p.locator('.caixa-cartao').first().innerText(), /Mesa 7[\s\S]*Quer a conta/);
  await cartao(p, 'Mesa 7').click(); await botao(p, 'Receber').click(); await botao(p, 'Dinheiro').click();
  assert.equal(await p.getByLabel('Quanto o cliente entregou?').inputValue(), '36,00'); // já vem com o que falta
  await botao(p, 'R$ 50').click(); assert.match(await p.locator('.receber-troco').innerText(), /Troco\s*R\$ 14,00/);
  await botao(p, 'Receber R$ 36,00').click(); await p.getByText('Pagamento recebido!').waitFor(); assert.match(await p.locator('.receber-troco').innerText(), /R\$ 14,00/);
  await botao(p, 'Não imprimir').click(); await cartao(p, 'Mesa 7').waitFor({ state: 'detached' }); assert.equal((await abertas(a)).some((v) => v.mesa === 7), false);
}));

test('receber: divide por pessoas em dois pagamentos, com troco da parte', () => usar({ largura: 360, altura: 740 }, async (a, p) => {
  await abrirConta(p, 'Mesa 4'); await botao(p, 'Receber').click(); await botao(p, 'Dividir a conta').click();
  await botao(p, 'Dinheiro').click(); await botao(p, 'R$ 50').click(); await semRolagem(p); await botao(p, 'Receber R$ 35,00').click();
  await p.getByText('Ainda falta R$ 35,00').waitFor(); assert.match(await p.locator('.receber-troco').innerText(), /R\$ 15,00/);
  const v = (await abertas(a)).find((x) => x.mesa === 4); assert.equal(v.pago, 3500); assert.equal(v.falta, 3500);
  await botao(p, 'Receber o resto').click();
  await p.getByText('Pessoa 2 de 2 paga').waitFor(); await botao(p, 'Pix').click(); await botao(p, 'Receber R$ 35,00').click(); await p.getByText('Pagamento recebido!').waitFor();
  const pago = await a.admin('GET', `/vendas/${v.id}`); assert.equal(pago.status, 'paga'); assert.deepEqual(pago.pagamentos.map((x) => x.valor), [3500, 3500]);
}));

test('receber: conexão caiu depois de gravar; conferir não cobra duas vezes', () => usar({}, async (a, p) => {
  await abrirConta(p, 'Mesa 4'); await botao(p, 'Receber').click();
  let cair = true;
  await p.route('**/pagar', async (r) => { if (!cair) return r.continue(); cair = false; await r.fetch(); await r.abort(); });
  await botao(p, 'Dividir a conta').click(); await botao(p, 'Por valor').click(); await p.getByLabel('Quanto esta pessoa vai pagar?').fill('999');
  await p.getByText('Digite um valor de até').waitFor(); await p.getByLabel('Quanto esta pessoa vai pagar?').fill('20');
  await botao(p, 'Cartão de débito').click(); await botao(p, 'Receber R$ 20,00').click();
  await botao(p, 'Conferir o pagamento').click(); await p.getByText('Ainda falta R$ 50,00').waitFor();
  assert.equal((await abertas(a)).find((x) => x.mesa === 4).pagamentos.length, 1);
}));

test('caixa fechado: abre pelo topo ou na hora de receber; CPF errado avisa e não cobra', () => usar({ papel: 'atendente' }, async (a, p) => {
  await a.admin('POST', '/ajustes', { fiscal_pedir_cpf: '1' }); await a.admin('POST', '/caixa/fechar', { contado: 20000 }); await p.reload();
  await botao(p, 'Abrir o caixa').click(); await janela(p).getByLabel(/Quanto dinheiro tem/).fill('100'); await janela(p).getByRole('button', { name: 'Abrir o caixa' }).click(); await p.getByText('Caixa aberto às').waitFor();
  await a.admin('POST', '/caixa/fechar', { contado: 10000 }); await botao(p, 'Abrir o caixa').waitFor();
  await abrirConta(p, 'Mesa 7'); assert.equal(await botao(p, 'Cancelar venda').count(), 0); // só gestor
  await botao(p, 'Receber').click(); await janela(p).getByText('O caixa está fechado').waitFor();
  await janela(p).getByLabel(/Quanto dinheiro tem/).fill('100'); await janela(p).getByRole('button', { name: 'Abrir o caixa' }).click();
  await botao(p, 'Pix').click(); await p.getByLabel(/CPF na nota/).fill('111.111.111-11'); await botao(p, 'Receber R$ 36,00').click();
  await janela(p).getByText('CPF inválido.').first().waitFor(); assert.equal((await abertas(a)).find((v) => v.mesa === 7).pago, 0);
  await p.getByLabel(/CPF na nota/).fill('529.982.247-25'); await botao(p, 'Receber R$ 36,00').click(); await p.getByText('Pagamento recebido!').waitFor();
}));

test('conta: serviço, desconto, trocar de mesa, tirar item e cancelar venda', () => usar({}, async (a, p) => {
  await a.admin('POST', '/ajustes', { servico_pct: '10' }); await p.reload(); await abrirConta(p, 'Mesa 7');
  await botao(p, 'Sim').click(); await p.getByText('Serviço (10%)', { exact: true }).waitFor(); await botao(p, 'Não').click(); await p.getByText('Serviço (10%)', { exact: true }).waitFor({ state: 'detached' });
  await botao(p, 'Desconto').click(); await p.getByLabel('Desconto em reais').fill('900'); await botao(p, 'Dar o desconto').click(); await janela(p).getByText('O desconto é maior').waitFor();
  await p.getByLabel('Desconto em reais').fill('6'); await botao(p, 'Dar o desconto').click(); await p.locator('.caixa-total', { hasText: 'R$ 30,00' }).waitFor();
  await botao(p, 'Trocar ou juntar').click(); await botao(p, 'Juntar mesas').click(); await botao(p, 'Mesa 4, ocupada').click(); await p.getByText('As contas viram uma só').waitFor(); await foto(p, 'caixa-trocar-1280');
  await botao(p, 'Trocar de mesa').click(); assert.equal(await botao(p, 'Mesa 4, ocupada').count(), 0); await botao(p, 'Mesa 9, livre').click(); await botao(p, 'Levar para a Mesa 9').click(); await p.getByRole('heading', { name: 'Mesa 9' }).waitFor(); assert.equal((await abertas(a)).find((v) => v.mesa === 9).desconto, 600);
  await cartao(p, 'Mesa 4').click(); await botao(p, 'Tirar Refrigerante lata').click(); assert.ok(await botao(p, 'Tirar da conta').isDisabled()); // precisa do motivo
  await p.getByLabel('Qual o motivo?').fill('Pediu errado'); await botao(p, 'Tirar da conta').click(); await p.getByText('Cancelado: Pediu errado').waitFor(); await p.locator('.caixa-total', { hasText: 'R$ 56,00' }).waitFor();
  await botao(p, 'Cancelar venda').click(); await p.getByLabel('Qual o motivo?').fill('Cliente desistiu'); await botao(p, 'Cancelar a venda').click();
  await cartao(p, 'Mesa 4').waitFor({ state: 'detached' }); assert.equal((await abertas(a)).length, 1);
}));

test('conta: desconto de 100% e item tirado depois de pagar encerram a conta', () => usar({}, async (a, p) => {
  const lista = await abertas(a), v7 = lista.find((v) => v.mesa === 7), v4 = lista.find((v) => v.mesa === 4);
  await contas(p); await a.admin('POST', `/vendas/${v7.id}/desconto`, { valor: 3600 });
  const pix = (await a.admin('GET', '/cardapio')).formas.find((f) => f.tipo === 'pix').id;
  await a.admin('POST', `/vendas/${v4.id}/pagar`, { chave: 'teste-parte-1', forma_id: pix, recebido: 5600 });
  await a.admin('POST', `/vendas/${v4.id}/itens/${v4.itens.find((i) => i.nome.startsWith('Refri')).id}/cancelar`, { motivo: 'Não quis' });
  await cartao(p, 'Mesa 4').waitFor({ state: 'detached' }); // já estava paga: fecha sozinha
  await cartao(p, 'Mesa 7').click(); await botao(p, 'Receber').click(); await botao(p, 'Encerrar a conta').click(); await cartao(p, 'Mesa 7').waitFor({ state: 'detached' });
  await p.getByText('Nenhuma conta aberta.').waitFor(); assert.equal((await abertas(a)).length, 0);
}));

test('avisos: impressora com erro e muito dinheiro na gaveta', () => usar({}, async (a, p) => {
  const aviso = botao(p, /^Não saiu na impressora/);
  const mandar = async () => { await botao(p, 'Imprimir').click(); await janela(p).getByRole('button', { name: 'Imprimir', exact: true }).click(); }; // confere a nota e imprime
  a.servidor.impressao.definirImpressora(async () => { throw new Error('Sem papel.'); });
  await a.admin('POST', '/caixa/movimento', { chave: 'teste-reforco-1', tipo: 'reforco', valor: 60000, motivo: 'Teste' });
  await abrirConta(p, 'Mesa 7'); await mandar(); await aviso.waitFor(); await botao(p, 'Muito dinheiro na gaveta').waitFor(); await semRolagem(p);
  await aviso.click(); await janela(p).getByText('Sem papel.').waitFor(); await foto(p, 'caixa-impressora-1280'); await botao(p, 'Já vi').click(); await aviso.waitFor({ state: 'detached' });
  await mandar(); await aviso.click(); a.servidor.impressao.definirImpressora(async () => {});
  await botao(p, 'Imprimir de novo').click(); await aviso.waitFor({ state: 'detached' });
  await botao(p, 'Muito dinheiro na gaveta').click(); await botao(p, 'Retirar dinheiro').waitFor(); // leva para Abrir e fechar
}));

// ---------- Abrir e fechar ----------
test('fechar às cegas: o atendente não vê o esperado; a diferença aparece depois', () => usar({ papel: 'atendente', largura: 360, altura: 600 }, async (a, p) => {
  await ir(p, 'fechar'); await p.getByText('Começou com').waitFor(); assert.equal(await p.getByText('Deve ter agora').count(), 0);
  await botao(p, 'Retirar dinheiro').click(); await p.getByLabel('Quanto vai sair').fill('9999'); await p.getByLabel(/Qual o motivo/).fill('Cofre'); await botao(p, 'Retirar R$ 9.999,00').click(); await janela(p).getByText('Não há tanto dinheiro').waitFor();
  await p.getByLabel('Quanto vai sair').fill('50'); await botao(p, 'Retirar R$ 50,00').click(); await p.getByRole('dialog').waitFor({ state: 'detached' }); await p.getByText('Cofre').waitFor();
  await p.getByLabel(/Quanto tem/).fill('140'); assert.equal(await p.getByText('Faltam').count(), 0); await aVista(botao(p, 'Fechar o caixa')); await semRolagem(p); await foto(p, 'fechar-cego-360');
  await botao(p, 'Fechar o caixa').click(); await janela(p).getByText('ainda há contas em aberto').waitFor(); await janela(p).getByText('2 contas no Caixa').waitFor(); await janela(p).getByText('1 pedido em Entregas').waitFor(); await foto(p, 'fechar-confirmar-360');
  await janela(p).getByRole('button', { name: 'Fechar o caixa' }).click(); await p.getByText('Faltam R$ 10,00').waitFor(); await foto(p, 'fechar-resultado-360');
  await botao(p, 'Pronto').click(); await p.getByLabel(/Quanto dinheiro tem/).fill('0'); await foto(p, 'fechar-abrir-360'); await botao(p, 'Abrir o caixa').click(); await p.getByText('Começou com').waitFor();
}));

test('fechar: o gestor vê o esperado e a diferença; sem pedir inicial abre com zero', () => usar({}, async (a, p) => {
  await a.admin('POST', '/ajustes', { pedir_inicial: '0' }); await p.reload(); await ir(p, 'fechar'); await p.getByText('Deve ter agora').waitFor();
  await p.getByLabel(/Quanto tem/).fill('abc'); await p.getByText('Digite só o valor.').waitFor(); assert.ok(await botao(p, 'Fechar o caixa').isDisabled());
  await p.getByLabel(/Quanto tem/).fill('190'); await p.getByText('Faltam R$ 10,00').waitFor(); await p.getByLabel(/Quanto tem/).fill('200'); await p.getByText('Está certo!').waitFor();
  await botao(p, 'Fechar o caixa').click(); await janela(p).getByRole('button', { name: 'Fechar o caixa' }).click(); await foto(p, 'fechar-resultado-1280'); await botao(p, 'Pronto').click();
  await botao(p, 'Abrir o caixa').click(); await p.getByText('Deve ter agora').waitFor(); assert.equal((await a.admin('GET', '/caixa')).valor_inicial, 0);
}));

test('abrir e fechar: os botões ficam à vista em todos os tamanhos, com muitas retiradas', () => usar({}, async (a, p) => {
  for (let i = 0; i < 12; i++) await a.admin('POST', '/caixa/movimento', { chave: `movimento-${i}`, tipo: i % 2 ? 'retirada' : 'reforco', valor: 2000, motivo: i % 2 ? 'Guardar no cofre' : 'Moedas para troco' });
  for (const letra of ['normal', 'enorme']) {
    await a.admin('POST', '/ajustes', { letra }); await p.reload(); await ir(p, 'fechar');
    for (const [largura, altura] of [[1366, 700], [1920, 1000], [911, 460], [390, 780], [360, 600]]) {
      const nome = `${largura}${letra === 'enorme' ? '-enorme' : ''}`; await p.setViewportSize({ width: largura, height: altura });
      await p.getByLabel(/Quanto tem/).fill('190'); await p.getByText('Faltam R$ 10,00').waitFor(); await foto(p, `fechar-${nome}`); await semRolagem(p, `fechar ${nome}`);
      for (const n of ['Fechar o caixa', 'Retirar dinheiro', 'Colocar dinheiro']) await aVista(botao(p, n), `${n} ${nome}`);
      assert.ok(await p.locator('.fc-dia .tela-meio').evaluate((e) => e.clientHeight >= 60), `a lista precisa aparecer em ${nome}`);
    }
  }
}));

// ---------- Aplicativo Android ----------
test('Android: escolhe a impressora, imprime e mostra o erro; no computador não aparece', () => usar({ largura: 360, altura: 740 }, async (a, p) => {
  await abrirConta(p, 'Mesa 7'); await botao(p, 'Imprimir').waitFor(); assert.equal(await botao(p, 'Imprimir neste aparelho').count(), 0);
  await p.addInitScript(() => { let atual = ''; window.papeis = []; window.falha = '';
    window.ImpressoraAndroid = { listar: () => JSON.stringify([{ nome: 'Térmica 58', endereco: '00:11:22:33:44:55' }]), escolher: (e) => { atual = e; }, escolhida: () => atual, imprimir: (d) => { if (!window.falha) window.papeis.push(d); return window.falha; } }; });
  await p.reload(); await abrirConta(p, 'Mesa 7');
  await botao(p, 'Imprimir neste aparelho').click(); await botao(p, 'Térmica 58').click(); await botao(p, 'Térmica 58 (em uso)').waitFor(); await semRolagem(p); await foto(p, 'android-360');
  await botao(p, 'Imprimir neste aparelho').click(); await p.getByText('Papel enviado').waitFor();
  assert.ok(Buffer.from(await p.evaluate(() => window.papeis[0]), 'base64').toString('latin1').includes('minuta'));
  await p.evaluate(() => { window.falha = 'Impressora desligada.'; }); await botao(p, 'Imprimir neste aparelho').click(); await p.getByText('Impressora desligada.').waitFor();
  await ir(p, 'fechar'); await p.getByRole('heading', { name: 'Impressora deste aparelho' }).waitFor(); await semRolagem(p);
}));
