// Páginas do cliente (cardápio online), usadas num celular como uma pessoa usaria
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { abrir } = require('./apoio');
const { CIDADE } = require('./ibge-falso');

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
  assert.equal(await p.getByLabel(/Quero receber ofertas/).isChecked(), false); await p.getByLabel(/Quero receber ofertas/).check();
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
  await a.admin('POST', `/entregas/${v.id}`, { para: 'cozinha' }); assert.equal((await a.admin('GET', `/clientes/${(await a.admin('GET', '/entregas')).find((x) => x.id === v.id).cliente.id}`)).ofertas, 1); await p.getByText('Sua comida está sendo feita').waitFor({ timeout: 12000 }); assert.equal(await a.botao('Cancelar o pedido').count(), 0);
  await a.admin('POST', `/entregas/${v.id}`, { para: 'rua' }); await p.getByText('Seu pedido está a caminho').waitFor({ timeout: 12000 }); await a.foto('caminho');
  // Volta amanhã: o endereço está guardado e a sacola, vazia
  await p.goto(a.loja); await p.locator('.loja-andando').waitFor(); await a.colocar('Pudim'); await a.botao('Ver meu pedido (1)', false).click(); await a.ver('Confira o pedido'); await a.ver('Rua Inventada, 25');
  assert.ok(!(await p.evaluate(() => JSON.parse(localStorage.dados).ofertas))); // a caixa de ofertas não volta marcada
  assert.equal(await a.botao('Dinheiro').getAttribute('aria-pressed'), 'true'); await a.semSobra();
  // Apagar os dados
  await p.goto(a.loja + '/#meus'); await a.semSobra(); await a.foto('meus'); await a.botao('Apagar meus dados').click(); await a.botao('Apagar').click(); await a.ver('Você tem um pedido em andamento.');
  await a.admin('POST', `/vendas/${v.id}/pagar`, { chave: 'teste-pagar-online', forma_id: (await a.admin('GET', '/cardapio')).formas[0].id, recebido: v.falta }); await a.admin('POST', `/entregas/${v.id}`, { para: 'entregue' });
  await a.botao('Apagar meus dados').click(); await a.botao('Apagar').click(); await a.ver('Nenhum pedido feito neste celular ainda.');
  assert.equal(await p.evaluate(() => localStorage.length + sessionStorage.length <= 2 && !JSON.stringify(localStorage).includes('Inventad')), true);
  await p.goto(a.loja + '/#privacidade'); await a.ver('Onde ficam'); await a.ver('Agora você está no Wi-Fi do restaurante'); assert.equal(await p.getByText('Cloudflare').count(), 0); await a.semSobra();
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

test('endereço: digitou a rua, o bairro vem sozinho, e o que a pessoa escolheu não é trocado', async (t) => {
  const a = await iniciar(t), { p } = a; await a.admin('POST', '/mapa/baixar', { uf: 'RS', codigo: CIDADE }); while ((await a.admin('GET', '/mapa')).baixando !== null) await new Promise((ok) => setTimeout(ok, 30));
  await a.colocar('Pudim'); await a.botao('Ver meu pedido (1)', false).click();
  const bairro = p.locator('select[name=bairro]'), nome = () => bairro.evaluate((e) => e.selectedOptions[0].textContent), virou = (n) => p.waitForFunction((x) => document.querySelector('select[name=bairro]').selectedOptions[0].textContent.startsWith(x), n);
  await a.campo('Rua').fill('r do centro'); await virou('Centro'); await a.ver(/Rua do Centro, Centro/); await a.semSobra(); await a.foto('bairro-sozinho');
  await a.campo('Rua').fill('sete de setembro'); await a.ver('ainda não entregamos lá'); assert.equal(await nome(), 'Escolha'); await a.semSobra();
  await bairro.selectOption({ index: 1 }); const escolhido = await nome(); await a.campo('Rua').fill('do centro'); await p.getByRole('group', { name: 'Bairros desta rua' }).getByRole('button').first().waitFor(); assert.equal(await nome(), escolhido);
  await p.getByRole('group', { name: 'Bairros desta rua' }).getByRole('button').first().click(); await virou('Centro'); assert.deepEqual(a.erros, []);
  // Muitas buscas seguidas: para de responder, mas o pedido continua possível
  const status = await p.evaluate(async () => { let r; for (let i = 0; i < 95; i++) r = await fetch('/api/rua', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"rua":"centro"}' }); return r.status; }); assert.equal(status, 429);
});

test('cupom: confere, desconta, e o que não serve não trava o pedido', async (t) => {
  const a = await iniciar(t, { largura: 320, altura: 568 }), { p } = a; await a.admin('POST', '/fidelidade/cupons', { codigo: 'VOLTA10', premio: 'reais', valor: 1000, minimo: 2500, onde: 'todos' }); await p.reload();
  await a.colocar('X-Burger'); await a.botao('Ver meu pedido (1)', false).click(); await a.endereco(); await a.botao('Continuar').click();
  await a.botao('Tem um cupom?').click(); await a.campo('Código do cupom').fill('nada'); await a.botao('Usar').click(); await a.ver('Cupom não encontrado'); await a.campo('Código do cupom').fill('volta10'); await a.botao('Usar').click();
  await a.ver('R$ 10,00 de desconto'); await a.ver('- R$ 10,00'); await a.semSobra(); await a.foto('cupom');
  // Troca por um item barato: o cupom deixa de valer e o botão resolve
  await a.botao('Colocar mais coisas').click(); await a.colocar('Refrigerante lata'); await a.botao('Ver meu pedido (2)', false).click(); await a.botao('Tirar um X-Burger').click(); await a.ver(/a partir de R\$ 25,00/);
  await a.botao('Tire o cupom para continuar').click(); await a.botao('Tem um cupom?').waitFor(); await a.botao('Pix').click(); await a.botao('Fazer o pedido').click(); await a.ver('Esperando o restaurante aceitar'); assert.deepEqual(a.erros, []);
});

// ---------- Lado do restaurante ----------
const rest = async (t, opcoes, tela) => {
  const a = await abrir(opcoes); t.after(a.fechar); a.pagina.setDefaultTimeout(10000); a.servidor.integracoes.informar = async () => {};
  a.botao = (nome, exact = true) => a.pagina.getByRole('button', { name: nome, exact }); a.campo = (nome) => a.pagina.getByLabel(nome, { exact: true }); a.ver = (texto) => a.pagina.getByText(texto).first().waitFor();
  a.foto = async (nome) => { if (!process.env.CAPTURAS) return; await a.pagina.waitForTimeout(350); await a.pagina.screenshot({ path: `${process.env.CAPTURAS}/rest-${nome}-${a.pagina.viewportSize().width}.png` }); };
  a.semSobra = async () => assert.deepEqual(await a.pagina.evaluate(() => { const r = document.documentElement, ruins = []; if (r.scrollHeight > innerHeight || r.scrollWidth > innerWidth) ruins.push('a página rola'); for (const e of document.querySelectorAll('.tela, .tela-meio, .tela-topo, .tela-pe, .cartao, .janela-meio, .entregas-lista')) if (e.scrollWidth > e.clientWidth + 1) ruins.push('largo demais: ' + e.className + ' ' + e.textContent.slice(0, 40)); return ruins; }), []);
  a.pedir = async (muda = {}) => { // um cliente pede pela página
    const u = `http://localhost:${a.servidor.publico.porta()}/api`, loja = await (await fetch(u + '/loja')).json(), x = loja.produtos.find((p) => p.nome === 'X-Burger'), b = loja.bairros[0];
    const r = await fetch(u + '/pedidos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chave: crypto.randomUUID(), tipo: 'entrega', nome: 'Cliente Inventado', telefone: '51988880000', endereco: { rua: 'Rua Inventada', numero: '25', bairro_id: b.id, complemento: '', referencia: '' }, forma_id: loja.formas[0].id, troco_para: 0, recado: '', itens: [{ produto_id: x.id, qtd: 1, opcoes: [], obs: '' }], total: x.preco + b.taxa, ...muda }) });
    const j = await r.json(); assert.equal(r.status, 200, j.erro); return { ...j, ver: async () => (await fetch(`${u}/pedidos/${j.codigo}`)).json() };
  };
  await a.pagina.evaluate((h) => { location.hash = h; }, tela); return a;
};

for (const [largura, altura] of [[360, 640], [1366, 700]]) test(`Entregas: aceita, recusa com motivo e pausa o cardápio online (${largura}x${altura})`, async (t) => {
  const a = await rest(t, { papel: 'atendente', largura, altura }, 'entregas'), { pagina } = a;
  await a.admin('POST', '/ajustes', { online_horarios: SEMPRE, online_ligado: '1' });
  await pagina.evaluate(() => { window.toques = 0; window.addEventListener('campainha', () => window.toques++); }); await pagina.locator('.casca').click({ position: { x: 5, y: 5 } });
  const um = await a.pedir(), dois = await a.pedir({ telefone: '51977770000' }); await pagina.waitForFunction(() => window.toques > 0);
  if (largura < 700) await pagina.locator('.entregas-abas button').first().click();
  const cartao = (n) => pagina.getByRole('article', { name: 'Pedido ' + n, exact: true });
  await cartao(um.numero).getByText('Primeiro pedido').waitFor(); await a.ver('Recebendo pedidos online'); await a.semSobra(); await a.foto('entregas');
  assert.equal(await cartao(um.numero).getByRole('link', { name: 'WhatsApp' }).getAttribute('href'), 'https://wa.me/5551988880000');
  await cartao(um.numero).getByRole('button', { name: 'Aceitar pedido' }).click(); await cartao(dois.numero).getByRole('button', { name: 'Recusar' }).click(); assert.ok(await a.botao('Recusar o pedido').isDisabled());
  await a.botao('Muitos pedidos agora').click(); await a.semSobra(); await a.foto('recusar'); await a.botao('Recusar o pedido').click(); await a.ver(`Pedido ${dois.numero} recusado.`);
  assert.equal((await um.ver()).etapa, 'cozinha'); assert.deepEqual([(await dois.ver()).etapa, (await dois.ver()).motivo], ['cancelado', 'Muitos pedidos agora']);
  await a.botao('Pausar').click(); await a.ver('Cardápio online pausado'); await a.botao('Voltar a receber').click(); await a.ver('Recebendo pedidos online');
  const parou = await pagina.evaluate(() => window.toques); await pagina.waitForTimeout(10500); assert.equal(await pagina.evaluate(() => window.toques), parou); // ninguém esperando: silêncio
  assert.deepEqual(a.erros, []);
});

for (const [largura, altura] of [[360, 640], [1366, 700]]) test(`Ajustes: liga o cardápio online, o horário e a descrição do produto (${largura}x${altura})`, async (t) => {
  const a = await rest(t, { papel: 'admin', largura, altura }, 'ajustes/online'), { pagina } = a;
  await a.ver('Horário de atendimento'); await pagina.getByRole('group', { name: 'Cardápio online ligado' }).getByRole('button', { name: 'Sim' }).click(); await a.botao('Salvar').click(); await a.ver(/Preencha o horário/);
  await a.botao('Abrir todos os dias das 18:00 às 23:00').click(); await pagina.getByRole('group', { name: 'Segunda' }).getByRole('checkbox').uncheck();
  await a.botao('Mais um horário em Sexta').click(); const h = pagina.getByLabel('Sexta, abre'); await h.nth(0).fill('1100'); await pagina.getByLabel('Sexta, fecha').nth(0).fill('14:00'); await h.nth(1).fill('18:00'); await pagina.getByLabel('Sexta, fecha').nth(1).fill('00:30');
  await a.campo('WhatsApp do restaurante').count(); await pagina.getByLabel('WhatsApp do restaurante').fill('(51) 90000-0001'); await pagina.getByLabel('Pedido mínimo para entregar (R$)').fill('20,00');
  await a.semSobra(); await a.foto('ajustes'); await a.botao('Salvar').click(); await a.botao('Tudo salvo').waitFor();
  const c = (await a.admin('GET', '/ajustes')).config; assert.deepEqual([c.online_ligado, c.online_minimo, c.online_whatsapp], ['1', '2000', '51900000001']); assert.deepEqual(JSON.parse(c.online_horarios), [[['18:00', '23:00']], [], [['18:00', '23:00']], [['18:00', '23:00']], [['18:00', '23:00']], [['11:00', '14:00'], ['18:00', '00:30']], [['18:00', '23:00']]]);
  await pagina.locator('.aj-corpo .tela-meio').evaluate((e) => { e.scrollTop = 99999; }); await a.foto('ajustes-fim');
  // Endereço que não chega aqui não liga
  await pagina.getByLabel('Endereço criado').fill('https://nao-existe.invalid'); await a.botao('Testar e ligar').click(); await pagina.locator('.aviso.erro').waitFor();
  // Com endereço ligado: código, copiar, imprimir e a página reserva
  a.servidor.banco.salvarConfig({ online_endereco: 'https://cardapio.exemplo.com.br' }); await pagina.reload(); await a.ver('https://cardapio.exemplo.com.br'); await a.botao('Na impressora do caixa').click(); await a.ver('Imprimindo o código');
  // Divulgar: a mensagem leva o link no fim, e o cartaz sai sozinho numa folha A4
  const zap = () => a.pagina.getByRole('link', { name: 'Abrir no WhatsApp' }).getAttribute('href').then((h) => new URL(h)); assert.match((await zap()).searchParams.get('text'), /^Olá! .*:\nhttps:\/\/cardapio.exemplo.com.br$/); assert.equal((await zap()).pathname, '/');
  await pagina.getByLabel('Mensagem para o WhatsApp').fill('Peça já & economize\nTodo dia'); await pagina.getByLabel('Chamada do cartaz').fill('Peça de casa'); await a.semSobra(); await a.foto('divulgar'); await a.botao('Salvar').click(); await a.botao('Tudo salvo').waitFor();
  assert.equal((await zap()).searchParams.get('text'), 'Peça já & economize\nTodo dia\nhttps://cardapio.exemplo.com.br'); assert.equal((await a.admin('GET', '/ajustes')).config.online_mensagem, 'Peça já & economize\nTodo dia');
  await a.botao('Cartaz em folha A4').click(); await a.semSobra(); await a.foto('cartaz'); await pagina.evaluate(() => { window.print = () => { window.imprimiu = true; }; }); await a.botao('Imprimir').click(); assert.ok(await pagina.evaluate(() => window.imprimiu));
  const pdf = await pagina.pdf({ preferCSSPageSize: true, printBackground: false }), cru = pdf.toString('latin1'); if (process.env.CAPTURAS) require('node:fs').writeFileSync(`${process.env.CAPTURAS}/cartaz-${largura}.pdf`, pdf);
  assert.equal(cru.match(/\/Type \/Page\b/g).length, 1); assert.match(cru, /\/MediaBox \[0 0 59[45][.\d]* 84[12]/); await pagina.keyboard.press('Escape'); await pagina.getByRole('dialog').waitFor({ state: 'detached' }); assert.equal(await pagina.locator('.cartaz-folha').count(), 0);
  await pagina.getByText('Quando o computador está desligado').click(); await a.botao('Mostrar o código').click(); assert.match(await pagina.getByLabel('Código da página reserva').inputValue(), /11:00 às 14:00/); await a.semSobra(); await a.foto('endereco');
  await a.botao('Desligar o endereço').click(); await a.botao('Desligar').click(); await pagina.getByLabel('Endereço criado').waitFor();
  // Descrição e esconder do cardápio online
  await pagina.evaluate(() => { location.hash = 'ajustes/cardapio'; }); await a.botao('Mudar Pudim').click(); await pagina.getByLabel('Descrição').fill('Leite condensado e calda'); await a.semSobra(); await a.foto('produto'); await a.botao('Salvar').click(); await pagina.getByRole('dialog').waitFor({ state: 'detached' });
  const loja = async () => (await (await fetch(`http://localhost:${a.servidor.publico.porta()}/api/loja`)).json()).produtos.find((p) => p.nome === 'Pudim'); assert.equal((await loja()).descricao, 'Leite condensado e calda');
  await a.botao('Mudar Pudim').click(); await pagina.getByRole('group', { name: 'Mostrar no cardápio online?' }).getByRole('button', { name: 'Não' }).click(); await a.botao('Salvar').click(); await pagina.getByRole('dialog').waitFor({ state: 'detached' }); assert.equal(await loja(), undefined);
  assert.deepEqual(a.erros, []);
});

// ---------- Avisos do pedido ----------
// O navegador de teste não tem o correio do Google: trocamos só a inscrição. O resto é de verdade.
const CORREIO = () => {
  let atual = null; const p = window.PushManager?.prototype; if (!p) return;
  p.getSubscription = async () => atual;
  p.subscribe = async ({ applicationServerKey }) => { window.inscricoes = (window.inscricoes || 0) + 1; const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), b = (x) => btoa(String.fromCharCode(...new Uint8Array(x))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const keys = { p256dh: b(await crypto.subtle.exportKey('raw', par.publicKey)), auth: b(crypto.getRandomValues(new Uint8Array(16))) };
    return atual = { options: { applicationServerKey }, toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/teste', keys }), unsubscribe: async () => { atual = null; return true; } }; };
};
const pedirNaTela = async (a) => { await a.colocar('X-Burger'); await a.botao('Ver meu pedido (1)', false).click(); await a.botao('Continuar').click(); await a.endereco(); await a.botao('Continuar').click(); await a.botao('Pix').click(); await a.botao('Fazer o pedido').click(); await a.ver('Esperando o restaurante aceitar'); return (await a.admin('GET', '/entregas')).find((x) => x.origem === 'online'); };

for (const [largura, altura] of [[320, 568], [390, 760]]) test(`avisos: pede depois do pedido, liga, mostra com a página fechada e abre o pedido (${largura}x${altura})`, async (t) => {
  const a = await iniciar(t, { largura, altura }), { p, contexto } = a, foram = []; a.servidor.online.avisos.mudou = () => {};
  await contexto.addInitScript(CORREIO); await contexto.addInitScript(() => { let r = 'default'; Object.defineProperty(Notification, 'permission', { get: () => r }); Notification.requestPermission = async () => (r = 'granted'); window.toques = 0; addEventListener('avisou', () => window.toques++); }); await p.reload();
  assert.equal(await a.botao('Quero receber avisos').count(), 0); const v = await pedirNaTela(a), codigo = (await p.evaluate(() => location.hash)).split('/')[1];
  await a.ver('Quer saber quando o pedido mudar?'); await a.semSobra(); await a.foto('avisos-pedir'); assert.equal(await p.evaluate(() => window.inscricoes), undefined);
  await a.botao('Quero receber avisos').click(); await a.ver('Avisos ligados'); await a.semSobra(); await a.foto('avisos-ligados');
  assert.equal(a.servidor.banco.um('SELECT COUNT(*) AS n FROM avisos_celular WHERE venda_id = ?', v.id).n, 1);
  // O aviso chega no celular (como o correio faria) e o toque abre o pedido
  await contexto.grantPermissions(['notifications'], { origin: a.loja }); const cdp = await contexto.newCDPSession(p), registro = new Promise((ok) => cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => e.registrations[0] && ok(e.registrations[0].registrationId))); await cdp.send('ServiceWorker.enable');
  // Guardamos o que a página mandou mostrar: na máquina de testes não há central de avisos, e o sistema pode fechar o aviso na hora
  const sw = contexto.serviceWorkers()[0]; await sw.evaluate(() => { self.mostrou = []; const mostrar = self.registration.showNotification.bind(self.registration); self.registration.showNotification = (titulo, o) => { self.mostrou.push({ titulo, body: o.body, data: o.data, tag: o.tag }); return mostrar(titulo, o); }; });
  await p.goto(a.loja + '/#meus'); await cdp.send('ServiceWorker.deliverPushMessage', { origin: a.loja, registrationId: await registro, data: JSON.stringify({ titulo: `Pedido ${v.id} saiu para entrega`, texto: 'Já está a caminho.', codigo, etapa: 'rua' }) });
  let mostrou = []; for (let i = 0; i < 100 && !mostrou.length; i++) { await p.waitForTimeout(50); mostrou = await sw.evaluate(() => self.mostrou); }
  assert.deepEqual(mostrou, [{ titulo: `Pedido ${v.id} saiu para entrega`, body: 'Já está a caminho.', data: { codigo }, tag: 'pedido-' + codigo }]);
  await sw.evaluate(() => { const e = new Event('notificationclick'); e.notification = { data: self.mostrou[0].data, close() {} }; e.waitUntil = (x) => x.catch(() => {}); self.dispatchEvent(e); });
  await p.waitForFunction((c) => location.hash === '#pedido/' + c, codigo); await a.ver('Esperando o restaurante aceitar');
  // Atalho da tela de início: abre direto no pedido; o endereço da ficha leva o código
  const ficha = await p.evaluate(async () => (await fetch(document.querySelector('link[rel=manifest]').href)).json()); assert.deepEqual([ficha.start_url, ficha.display], ['/?pedido=' + codigo, 'standalone']);
  await p.goto(a.loja + ficha.start_url); await a.ver('Esperando o restaurante aceitar'); assert.deepEqual([foram.length, a.erros], [0, []]);
});

test('avisos: sem permissão, a página aberta toca e muda o título; bloqueado explica; iPhone ensina o atalho', async (t) => {
  const a = await iniciar(t), { p, contexto } = a;
  await contexto.addInitScript(() => { Object.defineProperty(Notification, 'permission', { get: () => 'denied' }); window.toques = 0; addEventListener('avisou', () => window.toques++); }); await p.reload();
  const v = await pedirNaTela(a); await a.ver('Os avisos estão bloqueados'); await a.semSobra(); assert.equal(await p.evaluate(() => window.toques), 0);
  await a.admin('POST', `/entregas/${v.id}`, { para: 'cozinha' }); await p.waitForFunction(() => window.toques === 1, null, { timeout: 12000 }); assert.match(await p.title(), /^Sua comida está sendo feita - /);
  await a.admin('POST', `/entregas/${v.id}`, { para: 'rua' }); await p.waitForFunction(() => window.toques === 2, null, { timeout: 12000 });
  const codigo = (await p.evaluate(() => location.hash)).split('/')[1];
  const outro = await contexto.browser().newContext({ viewport: { width: 390, height: 760 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' }), i = await outro.newPage(); t.after(() => outro.close());
  await i.addInitScript(() => { delete window.PushManager; }); await i.goto(`${a.loja}/#pedido/${codigo}`); await i.getByText('Receber avisos no iPhone').click(); await i.getByText('Adicionar à Tela de Início').waitFor(); if (process.env.CAPTURAS) await i.screenshot({ path: `${process.env.CAPTURAS}/online-iphone.png` });
  // No restaurante: a mensagem pronta para quem não recebe
  await a.pagina.evaluate(() => { location.hash = 'entregas'; }); const zap = a.pagina.getByRole('link', { name: 'Avisar no WhatsApp' }).first(); await zap.waitFor(); const u = new URL(await zap.getAttribute('href')); assert.equal(u.pathname, '/5551988880000'); assert.match(u.searchParams.get('text'), new RegExp(`Seu pedido ${v.numero ?? v.rotulo} saiu para entrega`));
  assert.deepEqual(a.erros, []);
});
