// Cardápio online do lado do restaurante: aceitar e recusar em Entregas, e os Ajustes
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { SEMPRE, rest } = require('./apoio-online');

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
  // Bebida alcoólica: sai do cardápio online mesmo com "Mostrar" em Sim
  const marcar = async (nome, valor) => { await pagina.getByRole('group', { name: nome }).getByRole('button', { name: valor }).click(); };
  await a.botao('Mudar Pudim').click(); await marcar('Mostrar no cardápio online?', 'Sim'); await a.botao('Salvar').click(); await pagina.getByRole('dialog').waitFor({ state: 'detached' }); assert.ok(await loja());
  await a.botao('Mudar Pudim').click(); await marcar('É bebida alcoólica?', 'Sim'); assert.equal(await pagina.getByRole('group', { name: 'Mostrar no cardápio online?' }).count(), 0); await a.semSobra(); await pagina.getByRole('group', { name: 'É bebida alcoólica?' }).scrollIntoViewIfNeeded(); await a.foto('alcoolico'); await a.botao('Salvar').click(); await pagina.getByRole('dialog').waitFor({ state: 'detached' }); assert.equal(await loja(), undefined);
  await pagina.evaluate(() => { location.hash = 'ajustes/online'; }); await a.ver(/Falta preencher: CNPJ, razão social/); await pagina.getByText(/Falta preencher/).scrollIntoViewIfNeeded(); await a.semSobra(); await a.foto('falta'); await pagina.getByRole('link', { name: 'Ajustes > Cadastro da loja' }).click(); await pagina.getByLabel('CNPJ').first().waitFor();
  assert.deepEqual(a.erros, []);
});
