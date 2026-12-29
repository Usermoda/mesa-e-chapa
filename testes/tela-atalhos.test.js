// Atalhos de teclado, cursor no dinheiro e juntar mesas, usando só o teclado como uma pessoa usaria
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { abrir } = require('./apoio');
const foto = async (a, nome) => { if (process.env.FOTOS) await a.pagina.screenshot({ path: `${process.env.FOTOS}/${nome}.png` }); };
const usar = async (opcoes, fn) => { const a = await abrir({ papel: 'admin', largura: 1366, altura: 700, ...opcoes }); try { await a.pagina.locator('.casca').waitFor(); await fn(a, a.pagina, (...t) => (async () => { for (const x of t) await a.pagina.keyboard.press(x); })()); assert.deepEqual(a.erros, []); } finally { await a.fechar(); } };
const focado = (p) => p.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.closest('label')?.textContent || document.activeElement.textContent);
const naJanela = (p) => p.locator('dialog[open]').waitFor();

test('vender e receber em dinheiro sem tocar no mouse', () => usar({}, async (a, p, tecla) => {
  await p.getByRole('searchbox', { name: 'Procurar no cardápio' }).waitFor(); await p.waitForTimeout(200);
  assert.equal(await focado(p), 'Procurar no cardápio'); await foto(a, 'atalho-caixa');
  await p.keyboard.type('refri'); await tecla('Enter'); await naJanela(p); await tecla('Enter'); // Enter escolhe, Enter confirma
  await p.getByRole('group', { name: 'Refrigerante lata' }).waitFor();
  await p.keyboard.type('x-bac'); await tecla('Enter'); // com opções: abre a janela
  await p.getByRole('dialog', { name: 'X-Bacon' }).waitFor(); await p.waitForTimeout(80); await tecla('1', '+'); await foto(a, 'atalho-opcoes');
  assert.equal(await p.getByRole('group', { name: /º X-Bacon/ }).count(), 2);
  await tecla('Enter'); await p.getByRole('dialog').waitFor({ state: 'detached' });
  assert.equal(await focado(p), 'Procurar no cardápio'); // pronto para o próximo
  // Vai em outra tela e volta: o pedido continua lá
  await tecla('F2'); await p.getByRole('heading', { name: 'Qual mesa?' }).waitFor(); await tecla('F1');
  await p.getByRole('group', { name: 'X-Bacon' }).first().waitFor();
  await tecla('F10'); await p.getByText('Como vai pagar?').waitFor(); await foto(a, 'atalho-receber');
  await tecla('1'); await p.waitForTimeout(120);
  assert.match(await focado(p), /Quanto o cliente entregou/);
  await p.keyboard.type('200'); // escreve por cima do valor que já estava marcado
  assert.equal(await p.locator('[data-entregue]').inputValue(), '200'); await foto(a, 'atalho-dinheiro');
  assert.match(await p.locator('.receber-troco').textContent(), /Troco/);
  await tecla('Enter'); await p.getByText('Pagamento recebido!').waitFor();
  await tecla('Enter'); assert.equal(await p.getByText('Pagamento recebido!').count(), 1); // Enter repetido não esconde o troco
}));

test('Alt troca a forma de pagamento mesmo com o cursor no valor', () => usar({}, async (a, p, tecla) => {
  await p.waitForTimeout(200); await p.keyboard.type('pudim'); await tecla('Enter'); await naJanela(p); await tecla('Enter', 'F10'); await p.getByText('Como vai pagar?').waitFor();
  await tecla('1'); await p.waitForTimeout(100); await tecla('Alt+Digit2'); await p.waitForTimeout(100);
  assert.equal(await p.locator('[data-entregue]').count(), 0); assert.match(await focado(p), /^Receber/);
  await tecla('Enter'); await p.getByText('Pagamento recebido!').waitFor();
}));

test('teclas F, setas, letras e janela de atalhos', () => usar({}, async (a, p, tecla) => {
  for (const [t, titulo] of [['F2', 'Qual mesa?'], ['F3', 'Delivery'], ['F4', 'Entregas'], ['F5', 'Clientes'], ['F6', 'Caixa aberto'], ['F7', 'Estoque'], ['F9', 'Ajustes']]) { await tecla(t); await p.getByRole('heading', { name: titulo, exact: true }).first().waitFor(); }
  await tecla('F1'); await p.locator('.cardapio-item').first().waitFor(); await p.waitForTimeout(150);
  // Todos já vem escolhida, com os produtos separados por categoria
  const abas = p.getByRole('group', { name: 'Categorias' }).getByRole('button'); assert.equal(await abas.first().textContent(), 'Todos'); assert.equal(await abas.first().getAttribute('aria-pressed'), 'true');
  const todos = await p.locator('.cardapio-item').count(); assert.equal(todos, (await a.admin('GET', '/cardapio')).produtos.length); assert.deepEqual((await p.locator('.cardapio-lista h3').allTextContents()), ['Lanches', 'Pratos', 'Bebidas', 'Doces']); await foto(a, 'todos');
  await tecla('Alt+Digit2'); await p.getByRole('button', { name: /Colocar À la minuta/ }).waitFor(); assert.ok(await p.locator('.cardapio-item').count() < todos);
  await tecla('Alt+Digit0'); await p.waitForTimeout(100); assert.equal(await p.locator('.cardapio-item').count(), todos); await tecla('Alt+Digit2');
  await tecla('ArrowDown', 'ArrowDown'); assert.match(await focado(p), /^Colocar /);
  await tecla('p'); assert.equal(await p.getByRole('searchbox').inputValue(), 'p'); // letra solta vai para a busca
  await tecla('Alt+KeyA'); await p.getByText('Quer a conta').first().waitFor();
  await tecla('Alt+KeyH'); const j = p.getByRole('dialog', { name: 'Atalhos do teclado' }); await j.waitFor(); await foto(a, 'atalho-janela');
  assert.match(await j.textContent(), /Alt\+V.*Vender/); await tecla('F2'); assert.equal(await j.count(), 1); // com janela aberta, o menu não troca
  await tecla('Escape'); await j.waitFor({ state: 'detached' });
}));

test('juntar mesas livres e ocupadas, pedir em qualquer uma e separar', () => usar({}, async (a, p, tecla) => {
  await tecla('F2'); await p.locator('.garcom-mesa').first().waitFor(); await p.waitForTimeout(200);
  await p.keyboard.type('4'); await tecla('Enter'); await p.getByRole('heading', { name: 'Mesa 4', exact: true }).waitFor();
  await p.getByRole('button', { name: /Trocar ou juntar/ }).waitFor(); await tecla('Alt+KeyJ'); await naJanela(p); await tecla('j'); const d = p.getByRole('dialog');
  await d.getByRole('button', { name: 'Mesa 5, livre' }).click(); await d.getByRole('button', { name: 'Mesa 7, ocupada' }).click();
  await d.getByText('As contas viram uma só').waitFor(); await foto(a, 'juntar-mesas');
  await d.getByRole('button', { name: 'Juntar com 5 e 7' }).click();
  await p.getByRole('heading', { name: 'Mesa 4 + 5 + 7' }).waitFor(); await foto(a, 'juntas');
  assert.equal(await p.getByText('Com a 4').count(), 2);
  // Pedido feito na 5 cai na mesma conta
  const pudim = (await a.admin('GET', '/cardapio')).produtos.find((x) => x.nome === 'Pudim').id;
  const v = await a.admin('POST', '/mesas/5/pedido', { chave: 'juntas-0001', itens: [{ produto_id: pudim, qtd: 1 }] });
  assert.equal(v.mesa, 4); assert.deepEqual(v.juntas, [5, 7]); assert.equal((await a.admin('GET', '/mesas/7')).id, v.id);
  await p.getByRole('button', { name: /Trocar ou juntar/ }).click(); await naJanela(p); await tecla('j'); await p.getByRole('button', { name: 'Separar a 7' }).click();
  await p.getByRole('heading', { name: 'Mesa 4 + 5', exact: true }).waitFor(); assert.equal(await a.admin('GET', '/mesas/7'), null);
  // Pagou: as duas ficam livres
  const pix = (await a.admin('GET', '/cardapio')).formas.find((f) => f.nome === 'Pix').id, conta = await a.admin('GET', '/mesas/4');
  await a.admin('POST', `/vendas/${conta.id}/pagar`, { chave: 'juntas-0002', forma_id: pix, recebido: conta.falta });
  assert.equal(await a.admin('GET', '/mesas/4'), null); assert.equal(await a.admin('GET', '/mesas/5'), null);
}));

test('delivery pelo teclado: cliente, itens, pagamento e envio', () => usar({}, async (a, p, tecla) => {
  await tecla('F3'); await p.getByText('Quem está pedindo?').waitFor(); await p.waitForTimeout(200);
  await p.keyboard.type('exemplo'); await tecla('Enter'); // antes de a busca terminar
  await p.getByRole('searchbox', { name: 'Procurar no cardápio' }).waitFor(); await p.waitForTimeout(150);
  await p.keyboard.type('pudim'); await tecla('Enter'); await naJanela(p); await tecla('Enter', 'F10'); await p.waitForTimeout(120); await tecla('1'); await p.waitForTimeout(120);
  assert.match(await focado(p), /Troco para quanto/); await p.keyboard.type('100'); await foto(a, 'atalho-delivery');
  await tecla('F4'); await tecla('F3'); assert.equal(await p.getByLabel(/Troco para quanto/).inputValue(), '100'); // não se perde
  await p.getByRole('button', { name: 'Enviar para a cozinha' }).waitFor(); await tecla('F10'); await p.getByText('Pedido enviado!').waitFor();
}));

test('no celular as teclas não aparecem e o dinheiro também abre o campo', () => usar({ largura: 390, altura: 780 }, async (a, p) => {
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.abas [data-tecla]'), '::after').content), 'none');
  await p.getByRole('button', { name: /Refrigerante|Bebidas/ }).first().click(); await p.getByRole('button', { name: /Colocar Refrigerante/ }).click(); await p.getByRole('button', { name: /Colocar no pedido/ }).click();
  await p.getByRole('button', { name: /Ver o pedido/ }).click(); await p.getByRole('button', { name: 'Receber' }).click();
  await p.getByRole('button', { name: 'Dinheiro' }).click(); await p.waitForTimeout(120); assert.match(await focado(p), /Quanto o cliente entregou/);
}));

test('nota na tela: Enter duas vezes ao receber não imprime nem esconde o troco', () => usar({}, async (a, p, tecla) => {
  await p.waitForTimeout(200); await p.keyboard.type('pudim'); await tecla('Enter'); await naJanela(p); await tecla('Enter', 'F10'); await p.getByText('Como vai pagar?').waitFor();
  await tecla('1'); await p.waitForTimeout(120); await p.keyboard.type('50'); await tecla('Enter'); await p.getByText('Pagamento recebido!').waitFor();
  await tecla('Enter'); await p.waitForTimeout(150); assert.equal(await p.getByText('Dê de troco').count(), 1); await p.getByRole('img', { name: 'Nota como vai sair no papel' }).waitFor(); await foto(a, 'atalho-nota');
  await p.waitForTimeout(400); await tecla('Enter'); await p.getByRole('dialog').waitFor({ state: 'detached' });
  await p.waitForTimeout(100); assert.equal(await focado(p), 'Procurar no cardápio'); // pronto para a próxima venda
}));
