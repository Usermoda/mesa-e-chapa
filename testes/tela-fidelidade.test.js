// Testes de navegador: a tela Fidelidade e o cupom no Caixa e no Delivery. Clientes inventados.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { abrir } = require('./apoio');

const FOTOS = process.env.FOTOS;
const foto = async (p, nome) => { if (FOTOS) { await p.waitForTimeout(250); await p.screenshot({ path: `${FOTOS}/fid-${nome}.png` }); } };
const botao = (p, nome, exact = true) => p.getByRole('button', { name: nome, exact });
const janela = (p) => p.locator('dialog').last();
const ir = async (p, t) => { await p.locator('.lado').waitFor(); await p.evaluate((x) => { location.hash = x; }, t); };
const usar = async (opcoes, fn) => { const a = await abrir(opcoes); try { a.pagina.setDefaultTimeout(8000); await fn(a, a.pagina); assert.deepEqual(a.erros, []); } finally { await a.fechar(); } };
const semRolagem = async (p, onde) => assert.deepEqual(await p.evaluate(() => { const r = document.documentElement; return [r.scrollHeight <= innerHeight, r.scrollWidth <= innerWidth, [...document.querySelectorAll('.tela, .tela-meio, dialog, .janela-meio, .cartao')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className)]; }), [true, true, []], onde);

let k = 0; const chave = () => `telafid-${String(++k).padStart(5, '0')}`;
// Faz e recebe pedidos de balcão para um cliente
async function pedidos(a, cliente, quantos, produto = 'X-Burger') {
  const card = await a.admin('GET', '/cardapio'), p = card.produtos.find((x) => x.nome === produto), pix = card.formas.find((f) => f.nome === 'Pix').id;
  for (let i = 0; i < quantos; i++) { const v = await a.admin('POST', '/vendas', { chave: chave(), tipo: 'balcao', cliente_id: cliente.id, itens: [{ produto_id: p.id, qtd: 1 }] }); await a.admin('POST', `/vendas/${v.id}/pagar`, { chave: chave(), forma_id: pix, recebido: v.falta }); }
}
const pessoa = (a, nome, fim) => a.admin('POST', '/clientes', { nome, telefone: `519000000${fim}`, ofertas: true });

test('criar campanha e cupom, mudar, pausar e apagar', () => usar({}, async (a, p) => {
  await ir(p, 'fidelidade'); await botao(p, 'Criar a primeira campanha').click(); const j = janela(p);
  await j.getByLabel('Quantos pedidos').fill('3'); assert.ok(await botao(j, 'Diga o valor do desconto').isDisabled());
  await j.getByLabel('Quanto de desconto?').fill('10,00'); await j.getByLabel('Pedido mínimo para contar').fill('20,00'); await j.getByText('perto de 17%').waitFor(); await foto(p, 'campanha-nova');
  await botao(j, 'Começar a campanha').click(); await p.getByText('A cada 3 pedidos, o cliente ganha R$ 10,00 de desconto').waitFor();
  await botao(p, 'Mudar').click(); await botao(janela(p), 'Um produto').click(); await janela(p).getByLabel('Qual produto?').selectOption({ label: 'Pudim: R$ 14,00' }); await botao(janela(p), 'Salvar').click();
  await p.getByText('o cliente ganha 1 Pudim grátis').waitFor(); await botao(p, 'Pausar').click(); await p.getByText('Pausada', { exact: true }).waitFor(); await botao(p, 'Ligar').click(); await p.getByText('Funcionando').waitFor();

  await botao(p, 'Cupons').click(); await botao(p, 'Criar o primeiro cupom').click();
  await janela(p).getByLabel('Código que o cliente vai dizer').fill('volta 10'); await botao(janela(p), 'Desconto em %').click(); await janela(p).getByLabel('Quantos % de desconto?').fill('10'); await foto(p, 'cupom-novo'); await botao(janela(p), 'Criar cupom').click();
  await p.getByText('10% de desconto').waitFor(); await p.getByText('VOLTA10', { exact: true }).waitFor();
  await botao(p, 'Novo cupom').click(); await janela(p).getByLabel('Código que o cliente vai dizer').fill('VOLTA10'); await botao(janela(p), 'Entrega grátis').click(); await botao(janela(p), 'Criar cupom').click(); await p.getByText('Já existe um cupom com este código.').waitFor(); await janela(p).getByLabel('Código que o cliente vai dizer').fill('FRETE'); await botao(janela(p), 'Criar cupom').click();
  await botao(p, 'Mudar o cupom FRETE').click(); await botao(janela(p), 'Apagar').click(); await botao(janela(p), 'Apagar').click(); await p.getByText('FRETE', { exact: true }).waitFor({ state: 'detached' });
}));

test('caixa: escolher o cliente traz o prêmio, dá para tirar, e o cupom entra pelo código', () => usar({}, async (a, p) => {
  await p.locator('.caixa').waitFor(); await p.getByRole('button', { name: /^Colocar X-Burger/ }).click(); await botao(p, /^Colocar no pedido/).click(); await botao(p, 'Receber').waitFor();
  assert.equal(await botao(p, 'Tem um cupom?').count(), 0); // sem campanha nem cupom, nada muda no caixa
  await a.admin('POST', '/fidelidade/campanhas', { pedidos: 2, premio: 'reais', valor: 1000, onde: 'todos', minimo: 0, dias: 30 }); await a.admin('POST', '/fidelidade/cupons', { codigo: 'METADE', premio: 'pct', valor: 50, onde: 'todos' });
  const c = await pessoa(a, 'Teresa Exemplo', '07'); await pedidos(a, c, 2);
  const total = (t) => p.locator('.caixa-total .valor', { hasText: t }).waitFor(); await total('R$ 28,00');
  await botao(p, 'Escolher o cliente').click(); await janela(p).getByLabel('Procurar cliente').fill('teresa'); await janela(p).getByLabel('Procurar cliente').press('Enter');
  await total('R$ 18,00'); await p.getByText('Prêmio fidelidade: R$ 10,00 de desconto').waitFor(); await foto(p, 'caixa-premio');
  await botao(p, 'Tirar o cupom').click(); await total('R$ 28,00');
  await botao(p, 'Tem um cupom?').click(); await janela(p).getByLabel('Código do cupom').fill('errado'); await botao(janela(p), 'Usar o cupom').click(); await janela(p).getByText('Cupom não encontrado').waitFor();
  await janela(p).getByLabel('Código do cupom').fill('metade'); await botao(janela(p), 'Usar o cupom').click(); await total('R$ 14,00');
  await botao(p, 'Tirar o cupom').click(); await botao(p, 'Usar: R$ 10,00 de desconto').click(); await total('R$ 18,00');
  // A resposta da gravação se perde no caminho: tentar de novo não pode criar outra venda
  const antes = (await a.admin('GET', '/vendas/abertas')).length; let caiu = false;
  await p.route('**/api/vendas', async (r) => { if (caiu) return r.continue(); caiu = true; await r.fetch(); await r.abort(); });
  await botao(p, 'Receber').click(); await p.getByText('Sem conexão com o caixa').first().waitFor(); await botao(p, 'Receber').click(); await janela(p).getByText('R$ 18,00').first().waitFor();
  assert.equal((await a.admin('GET', '/vendas/abertas')).length, antes + 1); a.erros.length = 0;
  await botao(janela(p), 'Fechar').click(); await p.getByText('Prêmio fidelidade: R$ 10,00 de desconto').waitFor(); await foto(p, 'caixa-conta');
  await botao(p, 'Tirar o cupom').click(); await total('R$ 28,00');
}));

test('delivery: o prêmio do cliente entra no total', () => usar({}, async (a, p) => {
  await a.admin('POST', '/fidelidade/campanhas', { pedidos: 2, premio: 'entrega', onde: 'delivery', minimo: 0, dias: 0 });
  const [c] = await a.admin('GET', '/clientes?q=Cliente'), dono = await a.admin('GET', `/clientes/${c.id}`), card = await a.admin('GET', '/cardapio'), forma = card.formas.find((f) => f.nome === 'Pix').id;
  for (let i = 0; i < 2; i++) { const v = await a.admin('POST', '/vendas', { chave: chave(), tipo: 'entrega', cliente_id: c.id, endereco_id: dono.enderecos[0].id, forma_id: forma, itens: [{ produto_id: card.produtos.find((x) => x.nome === 'X-Burger').id, qtd: 1 }] }); await a.admin('POST', `/vendas/${v.id}/pagar`, { chave: chave(), forma_id: forma, recebido: v.falta }); await a.admin('POST', `/entregas/${v.id}`, { para: 'rua' }); await a.admin('POST', `/entregas/${v.id}`, { para: 'entregue' }); }
  await ir(p, 'delivery'); await p.locator('.clientes-cartao', { hasText: 'Cliente Exemplo' }).click(); await p.getByRole('button', { name: /^Colocar X-Burger/ }).click(); await botao(p, /^Colocar no pedido/).click();
  await p.locator('.delivery-total .valor', { hasText: 'R$ 28,00' }).waitFor(); await p.getByText('Prêmio fidelidade: entrega grátis').waitFor(); await foto(p, 'delivery-premio');
  await p.locator('.delivery-pedido').getByRole('button', { name: 'Pix' }).click(); await botao(p, 'Enviar para a cozinha').click(); await p.getByText('Pedido enviado!').waitFor(); await p.locator('.total', { hasText: 'R$ 28,00' }).first().waitFor();
}));

test('quem chamar: mensagem pronta, não quer ofertas e regras; tudo cabe nas telas', () => usar({}, async (a, p) => {
  await a.admin('POST', '/ajustes', { fid_vezes: '2' });
  const fiel = await pessoa(a, 'Bruna Exemplo', '11'), sumiu = await pessoa(a, 'Diego Exemplo de Sobrenome Muito Comprido', '12'); await pedidos(a, fiel, 2); await pedidos(a, sumiu, 3);
  a.servidor.banco.executar("UPDATE vendas SET encerrada_em = datetime('now', 'localtime', '-40 days') WHERE cliente_id = ?", sumiu.id);
  await a.admin('POST', '/fidelidade/campanhas', { pedidos: 4, premio: 'reais', valor: 1000, onde: 'todos', minimo: 3000, dias: 30 }); await a.admin('POST', '/fidelidade/campanhas', { pedidos: 12, premio: 'entrega', onde: 'delivery', minimo: 0, dias: 0 });
  await a.admin('POST', '/fidelidade/cupons', { codigo: 'CODIGOBEMCOMPRIDO123', premio: 'produto', produto_id: 1, onde: 'delivery', minimo: 5000, vale_ate: '2099-12-31', limite: 50, um_por_cliente: true, primeiro_pedido: true }); await pedidos(a, fiel, 3, 'X-Bacon');
  for (const letra of ['normal', 'enorme']) {
    await a.admin('POST', '/ajustes', { letra }); await p.reload();
    for (const [largura, altura] of [[1366, 700], [911, 460], [390, 780], [360, 600]]) {
      await p.setViewportSize({ width: largura, height: altura }); const nome = `${largura}${letra === 'enorme' ? '-enorme' : ''}`; await ir(p, 'fidelidade');
      await botao(p, 'Campanhas').click(); await p.getByText('Perto de ganhar').waitFor(); await semRolagem(p, `campanhas ${nome}`); await foto(p, `campanhas-${nome}`);
      await botao(p, 'Nova campanha').click(); await semRolagem(p, `nova campanha ${nome}`); await botao(janela(p), 'Fechar').click();
      await botao(p, 'Cupons').click(); await p.locator('.fid-cupom').waitFor(); await semRolagem(p, `cupons ${nome}`); await foto(p, `cupons-${nome}`); await botao(p, 'Novo cupom').click(); await semRolagem(p, `novo cupom ${nome}`); await botao(janela(p), 'Fechar').click();
      await p.locator('.abas button', { hasText: 'Quem chamar' }).click(); await p.locator('.fid-pessoa').first().waitFor(); await semRolagem(p, `chamar ${nome}`); await foto(p, `chamar-${nome}`);
      await p.locator('.fid-pessoa').first().click(); await semRolagem(p, `mensagem ${nome}`); await botao(janela(p), 'Fechar').click();
      await botao(p, 'Mudar as regras').click(); await semRolagem(p, `regras ${nome}`); await botao(janela(p), 'Fechar').click();
      await ir(p, 'clientes'); await p.locator('.clientes-cartao', { hasText: 'Bruna' }).click(); await p.getByText('Aceita receber ofertas?').waitFor(); await semRolagem(p, `ficha ${nome}`); await foto(p, `ficha-${nome}`);
    }
  }
  await p.setViewportSize({ width: 1280, height: 800 }); await ir(p, 'fidelidade'); await p.locator('.abas button', { hasText: 'Quem chamar' }).click();
  await p.evaluate(() => { window.abriu = []; window.open = (u) => { window.abriu.push(u); return null; }; });
  await p.locator('.fid-pessoa', { hasText: 'Diego' }).click(); await janela(p).getByLabel('Desconto', { exact: true }).fill('20,00'); await foto(p, 'chamar-janela'); await botao(janela(p), 'Abrir no WhatsApp').click();
  await janela(p).getByText(/Você ganhou R\$ 20,00 de desconto/).waitFor(); await foto(p, 'chamar-pronto'); assert.match((await p.evaluate(() => window.abriu))[0], /^https:\/\/wa\.me\/5551900000012\?text=/); await botao(janela(p), 'Pronto').click(); await p.locator('.fid-pessoa', { hasText: 'Diego' }).waitFor({ state: 'detached' });
  const falta = p.locator('.fid-pessoa', { hasText: 'Bruna' }); await falta.click(); await botao(janela(p), 'Não quer ofertas').click(); await falta.waitFor({ state: 'detached' });
  await botao(p, 'Mudar as regras').click(); await janela(p).getByLabel('Sumiu depois de quantos dias?').fill('45'); await botao(janela(p), 'Salvar').click(); await p.getByText('Salvo', { exact: true }).waitFor(); assert.equal((await a.admin('GET', '/fidelidade/sugestoes')).config.fid_dias, 45);
}));
