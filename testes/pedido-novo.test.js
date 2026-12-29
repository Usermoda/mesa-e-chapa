// Pedido novo do cardápio online, do iFood e da 99: aviso em qualquer tela, som e "Aceitar sozinho"
const test = require('node:test');
const assert = require('node:assert/strict');
const { abrir } = require('./apoio');

const foto = async (a, nome) => { if (process.env.CAPTURAS) { await a.pagina.waitForTimeout(300); await a.pagina.screenshot({ path: `${process.env.CAPTURAS}/aviso-${nome}-${a.pagina.viewportSize().width}.png` }); } };
const externo = (n, muda = {}) => ({ canal: 'iFood', id: 'x' + n, numero: String(4820 + n), tipo: 'entrega', cliente: 'Cliente Inventado', telefone: '', endereco: 'Rua A, 1', bairro: 'Centro', taxa: 500, total: 3300, pago_online: 3300, pagamento: 'Já pago no aplicativo', troco_para: 0, recado: '',
  itens: [{ nome: 'X-Burger', codigo: '', qtd: 1, preco: 2800, detalhes: '' }], ...muda });
const iniciar = async (t, opcoes, tela) => {
  const a = await abrir(opcoes); t.after(a.fechar); a.pagina.setDefaultTimeout(10000); a.confirmou = []; a.servidor.integracoes.informar = async (v, para) => { a.confirmou.push([v.id, para]); };
  a.botao = (nome) => a.pagina.getByRole('button', { name: nome, exact: true }); a.aviso = a.pagina.getByRole('alert', { name: 'Pedido novo' });
  a.chega = (n, muda) => { const v = a.servidor.vendas.receberExterno(externo(n, muda)); a.servidor.avisar(); return v.id; };
  a.numero = (id) => a.servidor.vendas.ler(id).rotulo; // o número que aparece na tela, diferente do id
  a.etapa = async (id) => (await a.admin('GET', '/vendas/' + id)).entrega_status;
  await a.pagina.locator('#app button, body button').first().waitFor();
  await a.pagina.evaluate((h) => { window.toques = 0; window.addEventListener('campainha', () => window.toques++); location.hash = h; }, tela); return a;
};

for (const [largura, altura] of [[1366, 700], [360, 640]]) test(`Pedido novo: aviso em qualquer tela, sem atrapalhar quem está digitando (${largura}x${altura})`, async (t) => {
  const a = await iniciar(t, { papel: 'atendente', largura, altura }, 'clientes'), p = a.pagina, busca = p.getByLabel('Procurar cliente');
  await busca.click(); await p.keyboard.type('Cli'); const um = a.chega(1); await a.aviso.getByText('Pedido ' + a.numero(um), { exact: true }).waitFor(); await p.waitForFunction(() => window.toques > 0);
  // O cursor fica onde estava, e Enter não aceita o pedido
  await p.waitForTimeout(1100); await p.keyboard.type('ente'); assert.equal(await busca.inputValue(), 'Cliente'); await p.keyboard.press('Enter'); await p.keyboard.press('F10'); assert.equal(await a.etapa(um), 'novo'); await foto(a, 'cartao');
  assert.equal(await a.aviso.getByRole('button', { name: 'Recusar' }).count(), 0); await a.aviso.getByText('Para recusar, use o aplicativo iFood').waitFor();
  assert.deepEqual(await p.evaluate(() => { const r = document.querySelector('.pedido-novo').getBoundingClientRect(); return [r.left >= 0, r.right <= innerWidth, r.bottom <= innerHeight]; }), [true, true, true]);
  // Com uma janela aberta vira uma faixa, e volta quando ela fecha
  await p.evaluate(() => { document.querySelector('[data-tecla="Alt+N"]').click(); }); await p.getByText('Feche a janela para responder').waitFor(); assert.equal(await a.botao('Aceitar pedido').count(), 0); await foto(a, 'faixa');
  await p.getByLabel('Nome do cliente').fill('Pessoa'); await p.keyboard.press('Escape'); await a.botao('Aceitar pedido').waitFor();
  // O segundo espera a vez, e o botão não vale no primeiro segundo: toque duplo não aceita dois
  const dois = a.chega(2); await a.aviso.getByText('e mais 1').waitFor(); await a.botao('Aceitar pedido').click(); await a.aviso.getByText('Pedido ' + a.numero(dois), { exact: true }).waitFor(); assert.ok(await a.botao('Aceitar pedido').isDisabled());
  assert.equal(await a.etapa(um), 'cozinha'); assert.deepEqual(a.confirmou, [[um, 'cozinha']]); assert.equal(await a.etapa(dois), 'novo');
  // "Daqui a pouco" esconde e silencia. Na tela Entregas o cartão não tampa a lista
  await a.botao('Daqui a pouco').click(); await a.aviso.waitFor({ state: 'detached' }); const parou = await p.evaluate(() => window.toques); await p.waitForTimeout(6500); assert.equal(await p.evaluate(() => window.toques), parou);
  a.chega(3); await a.aviso.waitFor(); await p.evaluate(() => { location.hash = 'entregas'; }); await a.aviso.waitFor({ state: 'detached' });
  assert.deepEqual(a.erros, []);
});

test('Pedido novo: o som toca de verdade, dá para desligar neste aparelho, e o garçom não recebe', async (t) => {
  const a = await iniciar(t, { papel: 'admin', largura: 1366, altura: 700 }, 'ajustes/online'), p = a.pagina;
  await a.botao('Testar o som').click(); await p.getByText('Tocou.').waitFor(); await foto(a, 'ajuste');
  await p.getByRole('group', { name: 'Avisar de pedido novo neste aparelho' }).getByRole('button', { name: 'Não' }).click(); const antes = await p.evaluate(() => window.toques);
  a.chega(1); await p.getByLabel('1 esperando').first().waitFor(); assert.equal(await a.aviso.count(), 0); assert.equal(await p.evaluate(() => window.toques), antes);
  await p.getByRole('group', { name: 'Avisar de pedido novo neste aparelho' }).getByRole('button', { name: 'Sim' }).click(); await a.aviso.waitFor();
  const g = await iniciar(t, { papel: 'garcom' }, 'mesas'); g.chega(1); await g.pagina.waitForTimeout(600); assert.equal(await g.aviso.count(), 0); assert.equal(await g.pagina.evaluate(() => window.toques), 0);
});

test('Aceitar sozinho no iFood: confirma lá, a comanda sai na hora, e avisa se a impressora falhar', async (t) => {
  let responde = true; const chamadas = [], pedidos = {}; let eventos = [];
  const ok = (corpo, status = 200) => new Response(JSON.stringify(corpo), { status });
  const buscar = async (endereco, o) => {
    const u = new URL(endereco); chamadas.push(`${o.method} ${u.pathname}`);
    if (u.pathname.endsWith('/token')) return ok({ accessToken: 't', expiresIn: 3600 }); if (u.pathname.endsWith(':polling')) return ok(eventos);
    if (u.pathname.endsWith('acknowledgment')) { eventos = []; return ok({}); } if (u.pathname.endsWith('/confirm')) return ok({}, responde ? 202 : 500);
    return ok(pedidos[u.pathname.split('/').pop()]);
  };
  const avisos = [], a = await abrir({ papel: 'atendente', largura: 1366, altura: 700, sistema: { pedidoNovo: (x) => avisos.push(x), integracoes: { buscar, intervalo: 3600e3 } } }); t.after(a.fechar); const p = a.pagina;
  await a.admin('POST', '/integracoes/ifood', { ativo: true, aceitar: true, campos: { cliente_id: 'a', cliente_segredo: 'b', loja: 'c' } }); assert.equal((await a.admin('GET', '/ajustes')).integracoes.find((i) => i.canal === 'ifood').aceitar, true);
  const pedir = async (n) => { pedidos['p' + n] = { id: 'p' + n, displayId: String(n), orderType: 'TAKEOUT', customer: { name: 'Cliente Inventado' }, items: [{ name: 'X-Burger', quantity: 1, unitPrice: 20, totalPrice: 20 }], total: { orderAmount: 20 }, payments: { pending: 0 } }; eventos = [{ id: 'e' + n, fullCode: 'PLACED', orderId: 'p' + n }]; await a.servidor.integracoes.rodada(); return (await a.admin('GET', '/entregas')).find((v) => v.externo_id === 'p' + n); };
  await a.admin('POST', '/impressoes/teste', { impressora: 'X', largura: 80 }); // espera a primeira rodada, disparada ao ligar
  const falha = []; a.servidor.impressao.definirImpressora(async () => { if (falha.length) throw new Error(falha[0]); });
  for (const s of a.servidor.banco.todos('SELECT id FROM setores')) await a.admin('POST', '/cadastro/setores/' + s.id, { impressora: 'Cozinha' }); await a.admin('POST', '/ajustes', { impressora_caixa: 'Caixa' });
  const um = await pedir(1); assert.equal(um.entrega_status, 'cozinha'); assert.ok(chamadas.includes('POST /order/v1.0/orders/p1/confirm')); assert.deepEqual(avisos, []);
  for (let i = 0; i < 50 && !(await a.admin('GET', '/impressoes')).lista.some((x) => /: Retirada/.test(x.titulo) && x.status === 'impressa'); i++) await p.waitForTimeout(50);
  assert.deepEqual(await a.admin('GET', '/impressoes/cozinha'), []);
  // A impressora parou: aviso grande em qualquer tela, com som
  falha.push('Acabou o papel.'); const dois = await pedir(2); const aviso = p.getByRole('alert', { name: 'Não saiu na impressora' }); await aviso.getByText('Acabou o papel.').waitFor(); await aviso.getByText('Retirada ' + dois.rotulo).waitFor(); await foto({ pagina: p }, 'impressora');
  falha.length = 0; await aviso.getByRole('button', { name: 'Imprimir de novo' }).click(); await aviso.waitFor({ state: 'detached' });
  // O iFood não respondeu ao aceite: o pedido espera alguém, com o aviso na tela
  responde = false; const tres = await pedir(3); assert.equal(tres.entrega_status, 'novo'); await p.getByRole('alert', { name: 'Pedido novo' }).getByText('Pedido ' + tres.rotulo, { exact: true }).waitFor(); assert.match(avisos[0], new RegExp(`iFood: pedido ${tres.rotulo}, R\\$ 20,00`));
  // Sem a opção, sempre espera
  responde = true; await a.admin('POST', '/integracoes/ifood', { ativo: true, aceitar: false, campos: {} }); await p.waitForTimeout(100); assert.equal((await pedir(4)).entrega_status, 'novo');
  assert.deepEqual(a.erros, []);
});
