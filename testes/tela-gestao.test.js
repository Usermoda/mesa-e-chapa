// Testes de navegador: Estoque e Relatórios
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { abrir } = require('./apoio');

const FOTOS = process.env.FOTOS; // pasta para guardar capturas (opcional)
const foto = async (p, nome) => { if (FOTOS) { await p.waitForTimeout(250); await p.screenshot({ path: `${FOTOS}/v2-${nome}.png` }); } };
const botao = (p, nome, exact = true) => p.getByRole('button', { name: nome, exact });
const janela = (p) => p.locator('dialog').last();
const ir = async (p, t) => { await p.locator('.lado').waitFor(); await p.evaluate((x) => { location.hash = x; }, t); };
const usar = async (opcoes, fn) => { const a = await abrir(opcoes); try { a.pagina.setDefaultTimeout(8000); await fn(a, a.pagina); assert.deepEqual(a.erros, []); } finally { await a.fechar(); } };
// A página nunca rola: nem para baixo, nem para o lado. E nada pode ficar mais largo que o lugar onde está.
const semRolagem = async (p, onde) => assert.deepEqual(await p.evaluate(() => { const r = document.documentElement; return [r.scrollHeight <= innerHeight, r.scrollWidth <= innerWidth, [...document.querySelectorAll('.tela, .tela-meio, dialog, .cartao')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className)]; }), [true, true, []], onde);
const TELAS = [[1366, 700], [911, 460], [390, 780], [360, 600]];

test('estoque: chegou, perdeu, contou, ligou, desligou e histórico', () => usar({}, async (a, p) => {
  const linha = (nome) => p.locator('.est-linha', { hasText: nome }), saldo = (n) => linha('Refrigerante lata').locator('.est-numero', { hasText: new RegExp(`^${n}$`) }).waitFor();
  await ir(p, 'estoque'); await saldo(11); await linha('Refrigerante lata').getByText('Está acabando').waitFor(); // 13 comprados, 2 vendidos, avisa em 12
  await botao(p, 'Acabando (1)').waitFor();
  await botao(p, 'Chegou mercadoria: Refrigerante lata').click(); await p.getByLabel('Quantos chegaram?').fill('1,5'); await botao(p, 'Salvar').click(); await janela(p).getByText('números inteiros').waitFor();
  await p.getByLabel('Quantos chegaram?').fill('24'); await botao(p, 'Salvar').click(); await saldo(35); await botao(p, 'Acabando (0)').waitFor();
  await botao(p, 'Perdi ou estragou: Refrigerante lata').click(); await p.getByLabel('Quantos perdeu?').fill('2'); await botao(p, 'Salvar').click(); await janela(p).getByText('Diga o motivo').waitFor(); await foto(p, 'estoque-perda-1280');
  await p.getByLabel('O que aconteceu?').fill('Caiu no chão'); await botao(p, 'Salvar').click(); await saldo(33);
  await botao(p, 'Contei tudo: Refrigerante lata').click(); await p.getByLabel('Quantos você contou?').fill('10'); await botao(p, 'Salvar').click(); await saldo(10);
  // Começa a controlar outro produto
  await botao(p, 'Controlar outro').click(); await janela(p).getByLabel('Procurar produto').fill('pudim'); assert.equal(await janela(p).getByRole('button', { name: /^Controlar/ }).count(), 1); await foto(p, 'estoque-escolher-1280');
  await botao(p, 'Controlar Pudim').click(); await p.getByLabel('Quantos você tem agora?').fill('8'); await p.getByLabel('Avisar quando chegar em').fill('2'); await botao(p, 'Salvar').click(); await linha('Pudim').waitFor();
  // Filtro e busca
  await botao(p, 'Acabando (1)').click(); await linha('Pudim').waitFor({ state: 'detached' }); await botao(p, 'Acabando (1)').click();
  await p.getByLabel('Procurar no estoque').fill('PÚD'); await linha('Refrigerante lata').waitFor({ state: 'detached' }); await linha('Pudim').waitFor();
  await p.getByLabel('Procurar no estoque').fill('zzz'); await p.getByText('Nenhum produto encontrado.').waitFor(); await p.getByLabel('Procurar no estoque').fill('');
  await botao(p, 'Histórico').click(); await p.getByText('Perderam-se 2 de Refrigerante lata').waitFor(); await p.getByText('Contagem de Refrigerante lata: antes 33, agora 10').waitFor(); await foto(p, 'estoque-historico-1280');
  await botao(p, 'Produtos').click(); await botao(p, 'Avisa em 2, mudar: Pudim').click(); await botao(p, 'Parar de controlar este produto').click(); await linha('Pudim').waitFor({ state: 'detached' });
}));

test('custo: na entrada, na linha do produto, no valor do estoque e na ficha do cardápio', () => usar({}, async (a, p) => {
  const linha = p.locator('.est-linha', { hasText: 'Refrigerante lata' }), preco = (await a.admin('GET', '/cardapio')).produtos.find((x) => x.nome === 'Refrigerante lata').preco; assert.equal(preco, 700);
  await ir(p, 'estoque'); await p.getByText('1 produto sem custo').waitFor(); assert.equal(await p.getByText('Valor do estoque').count(), 0);
  // Tinha 11 sem custo. Chegaram 24 por R$ 72,00
  await botao(p, 'Chegou mercadoria: Refrigerante lata').click(); await p.getByLabel('Quantos chegaram?').fill('24'); await p.getByLabel('Quanto custou?').fill('72,0,'); await botao(p, 'Salvar').click(); await janela(p).getByText('Digite um valor').waitFor();
  await p.getByLabel('Quanto custou?').fill('72,00'); await janela(p).getByText('Dá R$ 3,00 cada um.').waitFor(); await foto(p, 'custo-entrada-1280'); await botao(p, 'Salvar').click();
  await linha.getByText('Vende por R$ 7,00, sobra R$ 4,00 (57%)').waitFor(); await p.locator('.est-valor').getByText('R$ 105,00').waitFor(); await foto(p, 'custo-lista-1280');
  // Valor de cada um: 35 a R$ 3,00 e mais 35 a R$ 4,00 dão R$ 3,50
  await botao(p, 'Chegou mercadoria: Refrigerante lata').click(); await p.getByLabel('Quantos chegaram?').fill('35'); await p.getByLabel('Quanto custou?').fill('4,00'); await botao(p, 'Cada um').click(); await janela(p).getByText('Dá R$ 140,00 por tudo.').waitFor(); await botao(p, 'Salvar').click();
  await botao(p, 'Custa R$ 3,50, mudar: Refrigerante lata').click(); await p.getByLabel('Quanto custa cada um').fill('8,00'); await janela(p).getByText('menos do que custa').waitFor(); await foto(p, 'custo-mudar-1280'); await botao(p, 'Salvar').click(); await linha.getByText('menos do que custa').waitFor();
  await botao(p, 'Perdi ou estragou: Refrigerante lata').click(); await p.getByLabel('Quantos perdeu?').fill('2'); await p.getByLabel('O que aconteceu?').fill('Caiu'); await botao(p, 'Salvar').click();
  await botao(p, 'Histórico').click(); await p.getByText('Prejuízo de R$ 16,00.').waitFor(); await p.getByText('Custou R$ 72,00, R$ 3,00 cada.').waitFor(); await foto(p, 'custo-historico-1280');
  // Começar a controlar já com o custo
  await botao(p, 'Produtos').click(); await botao(p, 'Controlar outro').click(); await botao(p, 'Controlar Pudim').click(); await p.getByLabel('Quantos você tem agora?').fill('8'); await p.getByLabel('Quanto custa cada um').fill('5'); await foto(p, 'custo-ligar-1280'); await botao(p, 'Salvar').click(); await botao(p, 'Custa R$ 5,00, mudar: Pudim').waitFor();
  // Na ficha do cardápio, para um lanche que não tem estoque
  await ir(p, 'ajustes/cardapio'); await botao(p, 'Mudar X-Burger').click(); await p.getByLabel('Quanto custa para você?').fill('10,00'); await janela(p).getByText(/sobra R\$/).waitFor(); await foto(p, 'custo-ficha-1280'); await botao(p, 'Salvar').click(); await janela(p).waitFor({ state: 'detached' });
  assert.equal((await a.admin('GET', '/ajustes')).produtos.find((x) => x.nome === 'X-Burger').custo, 1000);
}));

test('relatórios: números, planilha protegida, fechamento e cancelamento', () => usar({}, async (a, p) => {
  const card = await a.admin('GET', '/cardapio'), pudim = card.produtos.find((x) => x.nome === 'Pudim'), perigoso = await a.admin('POST', '/cadastro/produtos', { nome: '=1+1;"x"', categoria_id: pudim.categoria_id, preco: 500 });
  const v = await a.admin('POST', '/vendas', { chave: 'relatorio-01', tipo: 'balcao', itens: [{ produto_id: perigoso.id, qtd: 1 }] }); await a.admin('POST', `/vendas/${v.id}/pagar`, { chave: 'relatorio-02', forma_id: card.formas[0].id, recebido: 500 });
  await ir(p, 'relatorios'); await p.locator('.total', { hasText: 'R$ 33,00' }).waitFor(); // 2 pudins + 5,00
  await p.locator('.rel-numeros .cartao', { hasText: 'Média por venda' }).getByText('R$ 16,50').waitFor();
  // Barras: o mais vendido ocupa tudo (2 pudins); o outro, a metade
  assert.deepEqual(await p.locator('.rel-coluna').first().locator('.rel-barra div').evaluateAll((l) => l.map((e) => e.style.width)), ['100%', '50%']);
  await botao(p, `Ver Balcão ${v.rotulo}`).click(); await botao(p, 'Cancelar esta venda').click(); assert.ok(await botao(p, 'Cancelar a venda').isDisabled()); await foto(p, 'relatorios-cancelar-1280');
  await botao(p, 'Fechar').last().click(); await botao(p, 'Fechar').click();
  const espera = p.waitForEvent('download'); await botao(p, 'Baixar planilha').click(); const csv = fs.readFileSync(await (await espera).path(), 'utf8');
  assert.ok(csv.startsWith('\ufeffPeríodo;')); assert.ok(csv.includes(`"'=1+1;""x""";1;5,00`)); assert.ok(csv.includes('Total vendido;33,00'));
  // Cancela uma venda com o caixa ainda aberto
  await botao(p, `Ver Balcão ${v.rotulo}`).click(); await botao(p, 'Cancelar esta venda').click(); await p.getByLabel('Qual o motivo?').fill('Pedido errado'); await botao(p, 'Cancelar a venda').click(); await p.getByText('Cancelada. Pedido errado').waitFor(); await botao(p, 'Fechar').click(); await p.locator('.total', { hasText: 'R$ 28,00' }).first().waitFor();
  // Depois de fechar o caixa, não dá mais: o erro aparece na janela
  await a.admin('POST', '/caixa/fechar', { contado: 19000 }); await p.getByText('Faltou R$ 10,00').waitFor();
  const outra = (await a.admin('GET', '/relatorio?de=2000-01-01&ate=2999-01-01')).ultimas.find((x) => x.status === 'paga').numero;
  await botao(p, `Ver Balcão ${outra}`).click(); await botao(p, 'Cancelar esta venda').click(); await p.getByLabel('Qual o motivo?').fill('Teste'); await botao(p, 'Cancelar a venda').click(); await janela(p).getByText('já foi fechado').waitFor(); await foto(p, 'relatorios-erro-1280'); await botao(p, 'Fechar').click();
  await botao(p, 'Ontem').click(); await p.getByText('Nenhuma venda paga neste período.').waitFor(); await botao(p, 'Escolher datas').click(); await p.getByLabel('Do dia').fill('2026-02-02'); await p.getByLabel('Até o dia').fill('2026-02-01'); await p.getByText('O primeiro dia precisa ser antes').waitFor();
}));

test('relatório do estoque: compras, sobra, perdas, sem custo e planilha', () => usar({}, async (a, p) => {
  const { produtos, formas } = await a.admin('GET', '/cardapio'), id = (n) => produtos.find((x) => x.nome === n).id, lata = id('Refrigerante lata');
  await a.admin('POST', `/estoque/${lata}`, { chave: 'rel-entrada-1', tipo: 'entrada', qtd: 24, custo: 7200 }); await a.admin('POST', `/estoque/${lata}`, { chave: 'rel-perda-01', tipo: 'perda', qtd: 2, motivo: 'Caiu' }); await a.admin('POST', `/estoque/${id('X-Burger')}/custo`, { custo: 3000 });
  const v = await a.admin('POST', '/vendas', { chave: 'rel-venda-01', tipo: 'balcao', itens: [{ produto_id: lata, qtd: 4 }, { produto_id: id('X-Burger'), qtd: 1 }] }); await a.admin('POST', `/vendas/${v.id}/pagar`, { chave: 'rel-pagar-01', forma_id: formas[0].id, recebido: v.falta });
  await ir(p, 'relatorios'); await p.locator('.tela-topo').getByRole('button', { name: 'Estoque', exact: true }).click();
  const cartao = (nome) => p.locator('.rel-numeros .cartao', { hasText: nome }), parte = (nome) => p.locator('section', { hasText: nome });
  await cartao('Sobrou nas vendas').getByText('R$ 14,00').waitFor(); // latas: 28,00 - 12,00. X-Burger: 28,00 - 30,00
  await cartao('Vendeu').getByText('Fora R$ 28,00 sem custo').waitFor(); await cartao('Compras').getByText('R$ 72,00').waitFor(); await cartao('Perdas e faltas').getByText('R$ 6,00').waitFor(); await cartao('Valor do estoque agora').getByText('R$ 87,00').waitFor(); // 29 latas
  await parte('Quanto sobrou por produto').getByText('4 por R$ 28,00, custou R$ 12,00').waitFor(); await parte('Quanto sobrou por produto').getByText('-R$ 2,00').waitFor(); await parte('Vendidos sem custo').getByText('Pudim').waitFor(); await foto(p, 'relatorio-estoque-1280');
  const espera = p.waitForEvent('download'); await botao(p, 'Baixar planilha').click(); const baixado = await espera, csv = fs.readFileSync(await baixado.path(), 'utf8');
  assert.match(baixado.suggestedFilename(), /^estoque-/); assert.ok(csv.includes('Sobrou;14,00')); assert.ok(csv.includes('Refrigerante lata;4;28,00;12,00;16,00;0;0,00')); assert.ok(csv.includes('X-Burger;1;28,00;30,00;-2,00;0;0,00'));
  await botao(p, 'Ontem').click(); await p.getByText('Nada perdido neste período.').waitFor(); await botao(p, 'Vendas').click(); await p.getByText('Nenhuma venda paga neste período.').waitFor();
}));

test('estoque e relatórios cabem em todas as telas, com muita coisa e letra enorme', () => usar({}, async (a, p) => {
  // Movimento inventado: vários produtos com estoque e 30 vendas pagas
  const { produtos, formas } = await a.admin('GET', '/cardapio');
  for (const [i, x] of produtos.entries()) if (i % 5 && x.estoque == null) { await a.admin('POST', `/cadastro/produtos/${x.id}`, { controla_estoque: true, estoque_minimo: i === 3 ? 900 : 5 }); await a.admin('POST', `/estoque/${x.id}`, { chave: `cheio-estoque-${i}`, tipo: 'entrada', qtd: 200 + i, motivo: 'Compra', custo: i % 3 ? 123456 : undefined }); }
  for (let i = 0; i < 30; i++) { const x = produtos.filter((y) => y.estoque == null)[i % 11], v = await a.admin('POST', '/vendas', { chave: `cheio-venda-${i}`, tipo: 'balcao', itens: [{ produto_id: x.id, qtd: 1 + i % 3 }] }); await a.admin('POST', `/vendas/${v.id}/pagar`, { chave: `cheio-pagar-${i}`, forma_id: formas[i % 4].id, recebido: v.falta }); }
  await a.admin('POST', '/caixa/fechar', { contado: 20000 });
  for (const letra of ['normal', 'enorme']) {
    await a.admin('POST', '/ajustes', { letra }); await p.reload();
    for (const [largura, altura] of [...TELAS, [1920, 1000]]) {
      await p.setViewportSize({ width: largura, height: altura });
      const nome = `${largura}${letra === 'enorme' ? '-enorme' : ''}`;
      await ir(p, 'estoque'); await p.locator('.est-linha').first().waitFor(); await semRolagem(p, `estoque ${nome}`); await foto(p, `estoque-${nome}`);
      assert.ok(await botao(p, 'Controlar outro').isVisible());
      await ir(p, 'relatorios'); await p.locator('.rel-barra').first().waitFor(); await semRolagem(p, `relatórios ${nome}`); await foto(p, `relatorios-${nome}`);
      await p.locator('.tela-topo').getByRole('button', { name: 'Estoque', exact: true }).click(); await p.getByText('Quanto sobrou por produto').waitFor(); await semRolagem(p, `relatório do estoque ${nome}`); await foto(p, `relatorio-estoque-${nome}`); await botao(p, 'Vendas').last().click();
    }
  }
}));
