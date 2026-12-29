// Páginas do cliente (cardápio online), usadas num celular como uma pessoa usaria
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { abrir } = require('./apoio');

const SEMPRE = JSON.stringify(Array.from({ length: 7 }, () => [['00:00', '00:00']]));

// Abre o restaurante e, em outro navegador limpo, o celular do cliente
async function iniciar(t, { largura = 390, altura = 760, ajustes = {} } = {}) {
  const a = await abrir({ papel: 'atendente', largura: 1366, altura: 768 }); t.after(a.fechar);
  a.servidor.integracoes.informar = async () => {};
  await a.admin('POST', '/ajustes', { online_horarios: SEMPRE, online_ligado: '1', online_whatsapp: '51900000001', ...ajustes });
  const loja = `http://localhost:${a.servidor.publico.porta()}`;
  const contexto = await a.pagina.context().browser().newContext({ viewport: { width: largura, height: altura }, locale: 'pt-BR', hasTouch: true });
  const p = await contexto.newPage(), erros = []; p.setDefaultTimeout(10000);
  p.on('pageerror', (e) => erros.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && erros.push(m.text()));
  const botao = (nome, exact = true) => p.getByRole('button', { name: nome, exact }), campo = (nome) => p.getByLabel(nome, { exact: true }), ver = (texto) => p.getByText(texto).first().waitFor();
  const foto = async (nome) => { if (!process.env.CAPTURAS) return; await p.waitForTimeout(350); await p.screenshot({ path: `${process.env.CAPTURAS}/online-${nome}-${largura}.png` }); };
  // A página nunca rola, nada passa da largura e o botão de baixo está sempre à vista
  const semSobra = async () => assert.deepEqual(await p.evaluate(() => {
    const r = document.documentElement, ruins = []; if (r.scrollHeight > innerHeight || r.scrollWidth > innerWidth) ruins.push('a página rola');
    for (const e of document.querySelectorAll('.tela, .tela-meio, .tela-topo, .tela-pe, .loja-capa, .cartao, .janela-meio')) if (e.scrollWidth > e.clientWidth + 1) ruins.push('largo demais: ' + e.className);
    for (const e of document.querySelectorAll('.tela-pe .botao, .janela-pe .botao')) { const q = e.getBoundingClientRect(); if (q.height && (q.bottom > innerHeight + 1 || q.top < 0 || q.height < 43)) ruins.push('botão cortado: ' + e.textContent); }
    const m = document.querySelector('.tela-meio'); if (m && m.clientHeight < 120) ruins.push('sobrou pouco espaço no meio: ' + m.clientHeight);
    return ruins;
  }), []);
  const colocar = async (nome) => { await p.locator('.loja-produto', { hasText: nome }).first().click(); await p.locator('.tela-pe .botao.grande').click(); await p.locator('.loja-capa').waitFor(); };
  const endereco = async () => { await campo('Seu nome').fill('Cliente Inventado'); await campo('Celular com DDD').fill('(51) 98888-0000'); await campo('Rua').fill('Rua Inventada'); await campo('Número').fill('25'); await p.locator('select[name=bairro]').selectOption({ index: 1 }); };
  await p.goto(loja); await p.locator('.loja-produto').first().waitFor();
  return { ...a, loja, contexto, p, erros, botao, campo, ver, foto, semSobra, colocar, endereco };
}

for (const [largura, altura] of [[320, 568], [390, 760], [1280, 720]]) test(`cliente faz um pedido inteiro e acompanha até a entrega (${largura}x${altura})`, async (t) => {
  const a = await iniciar(t, { largura, altura }), { p } = a;
  await a.semSobra(); await a.foto('cardapio');
  // Procura sem acento
  await a.campo('Procurar no cardápio').fill('a la minuta'); await p.waitForFunction(() => document.querySelectorAll('.loja-produto').length === 1); await a.campo('Procurar no cardápio').fill('');
  // Produto com opção e recado
  await p.locator('.loja-produto', { hasText: 'X-Burger' }).click(); await p.getByLabel(/Bacon extra/).check(); await a.campo('Algum recado?').fill('bem passada'); await a.botao('Colocar mais um X-Burger').click();
  await a.semSobra(); await a.foto('produto'); await p.locator('.tela-pe .botao.grande').click();
  await a.colocar('Refrigerante lata');
  await a.botao('Ver meu pedido (3)', false).click();
  // Endereço: diz o que falta e só depois continua
  await a.botao('Continuar').click(); await a.ver('Escreva o seu nome.'); await a.endereco(); await p.locator('select[name=bairro]').selectOption('');
  await a.botao('Continuar').click(); await a.ver('Escolha o bairro.'); await p.locator('select[name=bairro]').selectOption({ index: 1 }); await a.semSobra(); await a.foto('endereco');
  await a.botao('Continuar').click(); await a.ver('Confira o pedido');
  // O botão de baixo diz o que falta
  await a.botao('Escolha como vai pagar').waitFor(); await a.botao('Dinheiro').click(); await a.campo('Troco para quanto?').count();
  await p.getByLabel('Troco para quanto?').fill('1,00'); await a.botao('Corrija o troco').waitFor(); await p.getByLabel('Troco para quanto?').fill('200,00');
  await a.semSobra(); await a.foto('conferir');
  // O pedido chega, mas a resposta se perde: tentar de novo não faz dois
  let perdeu = 0; await p.route('**/api/pedidos', async (r) => { if (perdeu++) return r.continue(); await r.fetch(); await r.abort(); });
  const antes = (await a.admin('GET', '/entregas')).length;
  await a.botao('Fazer o pedido').click(); await a.ver('Sem resposta do restaurante'); await a.botao('Fazer o pedido').click();
  await a.ver('Esperando o restaurante aceitar'); assert.equal((await a.admin('GET', '/entregas')).length, antes + 1);
  await a.semSobra(); await a.foto('acompanhar');
  const v = (await a.admin('GET', '/entregas')).find((x) => x.origem === 'online');
  assert.deepEqual([v.cliente.nome, v.itens.length, v.itens[0].qtd, v.troco_para], ['Cliente Inventado', 2, 2, 20000]);
  await a.admin('POST', `/entregas/${v.id}`, { para: 'cozinha' }); await p.getByText('Sua comida está sendo feita').waitFor({ timeout: 12000 }); assert.equal(await a.botao('Cancelar o pedido').count(), 0);
  await a.admin('POST', `/entregas/${v.id}`, { para: 'rua' }); await p.getByText('Seu pedido está a caminho').waitFor({ timeout: 12000 }); await a.foto('caminho');
  // Volta amanhã: o endereço está guardado e a sacola, vazia
  await p.goto(a.loja); await p.locator('.loja-andando').waitFor(); await a.colocar('Pudim'); await a.botao('Ver meu pedido (1)', false).click(); await a.ver('Confira o pedido'); await a.ver('Rua Inventada, 25');
  assert.equal(await a.botao('Dinheiro').getAttribute('aria-pressed'), 'true'); await a.semSobra();
  // Apagar os dados
  await p.goto(a.loja + '/#meus'); await a.semSobra(); await a.foto('meus'); await a.botao('Apagar meus dados').click(); await a.botao('Apagar').click(); await a.ver('Você tem um pedido em andamento.');
  await a.admin('POST', `/vendas/${v.id}/pagar`, { chave: 'teste-pagar-online', forma_id: (await a.admin('GET', '/cardapio')).formas[0].id, recebido: v.falta }); await a.admin('POST', `/entregas/${v.id}`, { para: 'entregue' });
  await a.botao('Apagar meus dados').click(); await a.botao('Apagar').click(); await a.ver('Nenhum pedido feito neste celular ainda.');
  assert.equal(await p.evaluate(() => localStorage.length + sessionStorage.length <= 2 && !JSON.stringify(localStorage).includes('Inventad')), true);
  await p.goto(a.loja + '/#privacidade'); await a.ver('Onde ficam'); await a.semSobra();
  assert.deepEqual(a.erros, []);
});

test('preço que muda, produto que acaba, mínimo, desistir e restaurante fechado', async (t) => {
  const a = await iniciar(t, { ajustes: { online_minimo: 3000 } }), { p } = a, prod = async (n) => (await a.admin('GET', '/cardapio')).produtos.find((x) => x.nome === n);
  await a.colocar('X-Burger'); await a.botao('Ver meu pedido (1)', false).click(); await a.endereco(); await a.botao('Continuar').click();
  await a.botao(/Faltam R\$/, false).waitFor(); await a.botao('Colocar mais um X-Burger').click(); await a.botao('Pix').click(); await a.botao('Fazer o pedido').waitFor();
  const x = await prod('X-Burger'); await a.admin('POST', '/cadastro/produtos/' + x.id, { preco: x.preco + 100 });
  await a.botao('Fazer o pedido').click(); await a.ver(/preço mudou/); assert.equal((await a.admin('GET', '/entregas')).some((v) => v.origem === 'online'), false);
  await a.botao('Fazer o pedido').click(); await a.ver('Esperando o restaurante aceitar');
  await a.botao('Cancelar o pedido').click(); await p.getByRole('dialog').getByRole('button', { name: 'Cancelar o pedido' }).click(); await a.ver('Este pedido foi cancelado'); await a.foto('cancelado');
  // O produto sai do cardápio com ele na sacola
  await p.goto(a.loja); await a.colocar('Pudim'); await a.colocar('X-Burger'); const pudim = await prod('Pudim'); await a.admin('POST', '/cadastro/produtos/' + pudim.id, { disponivel: false });
  await p.goto(a.loja + '/#conferir'); await p.reload(); await a.ver('Acabou ou saiu do cardápio'); await a.botao('Tire do pedido o que acabou').click(); await a.botao('Tirar').click(); assert.equal(await p.locator('.loja-item').count(), 1);
  // Pausado: mostra o motivo no lugar do botão. O pedido fica guardado
  await a.admin('POST', '/cardapio-online/pausar', { pausar: true }); await p.reload(); await a.ver('parou de receber pedidos por enquanto'); assert.equal(await a.botao('Fazer o pedido').count(), 0); await a.semSobra(); await a.foto('fechado');
  assert.deepEqual(a.erros, []);
});

test('computador do restaurante desligado: quem já abriu vê o horário, o WhatsApp e a sacola continua', async (t) => {
  const a = await iniciar(t), { p } = a;
  await a.colocar('Pudim'); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.locator('.loja-produto').first().waitFor();
  await a.servidor.publico.fechar(); await p.reload();
  await a.ver('Não estamos recebendo pedidos agora'); await a.ver('Horário de atendimento'); await a.ver('Seu pedido continua guardado'); await a.semSobra(); await a.foto('desligado');
  assert.equal(await p.getByRole('link', { name: 'Chamar no WhatsApp' }).getAttribute('href'), 'https://wa.me/5551900000001');
});
