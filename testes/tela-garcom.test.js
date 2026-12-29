// Testa a tela do garçom num navegador de verdade, com dados inventados.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { abrir } = require('./apoio');

const FOTOS = process.env.FOTOS; // pasta para guardar capturas (opcional)
const foto = async (a, nome) => { if (FOTOS && fs.existsSync(FOTOS)) await a.pagina.screenshot({ path: `${FOTOS}/v2-garcom-${nome}.png` }); };
const botao = (a, nome, exact = false) => a.pagina.getByRole('button', { name: nome, exact });
// A página nunca rola, e o botão principal está sempre inteiro dentro da tela
const cabe = async (p, principal) => {
  assert.deepEqual(await p.evaluate(() => { const r = document.documentElement; return [r.scrollHeight <= innerHeight, r.scrollWidth <= innerWidth, [...document.querySelectorAll('.tela-meio, dialog, .janela-meio')].every((x) => x.scrollWidth <= x.clientWidth + 1)]; }), [true, true, true], 'nada pode sobrar para fora da tela');
  if (!principal) return;
  const c = await principal.boundingBox(), t = p.viewportSize();
  assert.ok(c && c.height >= 43 && c.x >= 0 && c.y >= 0 && c.x + c.width <= t.width && c.y + c.height <= t.height, `botão principal fora da tela: ${JSON.stringify([c, t])}`);
};
// [largura, altura, tamanho da letra]
const TAMANHOS = [[1366, 700, 'normal'], [911, 460, 'normal'], [390, 780, 'normal'], [360, 600, 'normal'], [1366, 700, 'enorme'], [911, 460, 'enorme'], [360, 600, 'enorme'], [1920, 1000, 'normal']];
const letra = (p, l) => p.evaluate((x) => { document.documentElement.className = 'letra-' + x; }, l);
const semRolagem = (a) => cabe(a.pagina);
// Toca no produto. Se ele tem opções, a janela abre e a pessoa confirma.
const colocar = async (a, nome) => { await botao(a, `Colocar ${nome},`).click(); await botao(a, 'Colocar no pedido').click(); };
const celular = (mais) => abrir({ papel: 'garcom', largura: 390, altura: 844, ...mais });

test('garçom faz um pedido completo numa mesa livre', async () => {
  const a = await celular(), p = a.pagina;
  await botao(a, /^1 Livre/).waitFor(); await botao(a, /^4 Ocupada R\$ 70,00/).waitFor(); await botao(a, /^7 Quer a conta/).waitFor();
  await p.getByText('Garçom: Garçom').waitFor(); await p.getByText('10 livres').waitFor(); await semRolagem(a);
  assert.equal(await p.locator('.lado').count(), 0); // tela inteira, sem o menu
  await botao(a, /^1 Livre/).click();
  assert.ok(await botao(a, 'Toque nos produtos').isDisabled());

  // 2 X-Burger: o segundo sem cebola e sem ervilha
  await botao(a, 'Colocar X-Burger,').click(); await botao(a, 'Colocar mais um X-Burger').click();
  const segundo = p.getByRole('group', { name: '2º X-Burger' });
  await segundo.getByRole('button', { name: 'Sem cebola' }).click(); await segundo.getByRole('button', { name: 'Sem ervilha' }).click();
  await cabe(p, botao(a, 'Colocar no pedido')); await foto(a, 'personalizar-390'); await botao(a, 'Colocar no pedido').click();

  // Bebida: as opções de gelo aparecem ao tocar
  await p.getByLabel('Procurar no cardápio').fill('agua'); // acha "Água" sem o acento
  await botao(a, 'Colocar Água,').click(); await botao(a, 'Com gelo').waitFor(); await botao(a, 'Sem gelo').click(); await foto(a, 'gelo-390'); await botao(a, 'Colocar no pedido').click();

  await cabe(p, botao(a, 'Conferir pedido (3 itens)')); await botao(a, 'Conferir pedido (3 itens)').click();
  await p.getByText('Sem cebola, Sem ervilha').waitFor(); assert.equal(await p.getByRole('group', { name: 'X-Burger' }).count(), 2);
  await p.getByText('R$ 61,00').waitFor(); // 28 + 28 + 5
  await p.getByLabel('Recado para a cozinha').fill('Mesa com criança');
  await cabe(p, botao(a, 'Enviar para a cozinha')); await foto(a, 'conferir-390'); await botao(a, 'Enviar para a cozinha').click();
  await p.getByText('Pedido enviado!').waitFor(); await cabe(p, botao(a, 'Voltar para o começo'));

  const conta = await a.admin('GET', '/mesas/1');
  assert.deepEqual(conta.itens.map((i) => [i.nome, i.qtd, i.detalhes, i.preco]), [['X-Burger', 1, '', 2800], ['X-Burger', 1, 'Sem cebola, Sem ervilha', 2800], ['Água', 1, 'Sem gelo', 500]]);
  assert.equal(a.servidor.banco.um('SELECT recado FROM envios ORDER BY id DESC LIMIT 1').recado, 'Mesa com criança');
  // No papel da cozinha cada X-Burger sai na sua linha, e o detalhe fica logo abaixo do segundo
  const papel = JSON.parse(a.servidor.banco.um("SELECT conteudo FROM impressoes WHERE conteudo LIKE '%Sem ervilha%' ORDER BY id DESC LIMIT 1").conteudo);
  const linhas = (papel.linhas || papel).map((l) => l.t).filter(Boolean), i = linhas.indexOf('1x X-Burger');
  assert.ok(i >= 0, 'o papel precisa ter "1x X-Burger"');
  assert.deepEqual(linhas.slice(i, i + 5), ['1x X-Burger', '1x X-Burger', '>> Sem cebola, Sem ervilha', '1x Água', '>> Sem gelo']);

  await botao(a, 'Voltar para o começo').click(); await botao(a, /^1 Ocupada/).waitFor();
  assert.deepEqual(a.erros, []); await a.fechar();
});

test('todas as telas cabem, do celular pequeno ao computador, com o botão à vista', async () => {
  const a = await celular(), p = a.pagina;
  const medir = async (nome, principal, espera) => {
    for (const [largura, altura, l] of TAMANHOS) {
      await p.setViewportSize({ width: largura, height: altura }); await letra(p, l); await espera?.waitFor();
      const alvo = typeof principal === 'function' ? principal(largura) : principal;
      await cabe(p, alvo); await foto(a, `${nome}-${largura}${l === 'enorme' ? '-enorme' : ''}`);
    }
    await p.setViewportSize({ width: 390, height: 780 }); await letra(p, 'normal');
  };
  await botao(a, /^1 Livre/).waitFor(); await medir('mesas', botao(a, 'Sair'));
  await botao(a, /^4 Ocupada/).click(); await botao(a, 'Fazer mais um pedido').waitFor(); await medir('conta', botao(a, 'Fazer mais um pedido'));
  await botao(a, 'Fazer mais um pedido').click(); await colocar(a, 'X-Burger'); await colocar(a, 'X-Salada'); await colocar(a, 'X-Bacon');
  await medir('cardapio', (largura) => (largura > 760 ? botao(a, 'Enviar para a cozinha') : botao(a, /^Conferir pedido/)));
  await botao(a, /^Conferir pedido/).click(); await medir('conferir', botao(a, 'Enviar para a cozinha'));
  // Tirou tudo enquanto conferia: volta ao cardápio e, ao colocar outro, continua nele
  for (const x of ['X-Burger', 'X-Salada', 'X-Bacon']) await botao(a, `Tirar um ${x}`).click();
  await botao(a, 'Toque nos produtos').waitFor(); await colocar(a, 'X-Salada'); await botao(a, 'Conferir pedido (1 item)').click();
  await botao(a, 'Enviar para a cozinha').click(); await p.getByText('Pedido enviado!').waitFor(); await medir('enviado', botao(a, 'Voltar para o começo'));
  assert.deepEqual(a.erros, []); await a.fechar();
});

test('Wi-Fi cai no envio: o pedido fica na tela e repetir não duplica', async () => {
  const a = await celular();
  await botao(a, /^2 Livre/).click(); await colocar(a, 'X-Salada'); await botao(a, /^Conferir pedido/).click();
  // 1) Sem rede nenhuma
  await a.pagina.context().setOffline(true);
  await botao(a, 'Enviar para a cozinha').click();
  await a.pagina.getByText('O pedido continua aqui.').waitFor(); await foto(a, 'sem-rede');
  assert.equal(await a.admin('GET', '/mesas/2'), null);
  await a.pagina.context().setOffline(false);
  // 2) O pedido chega ao servidor, mas a resposta se perde no caminho
  const chaves = [];
  await a.pagina.route('**/api/mesas/2/pedido', async (rota) => { chaves.push(rota.request().postDataJSON().chave); await rota.fetch(); await rota.abort(); }, { times: 1 });
  await botao(a, 'Enviar de novo').click();
  await a.pagina.waitForFunction(() => !document.querySelector('[aria-busy="true"]')); await a.pagina.getByText('O pedido continua aqui.').waitFor();
  assert.equal((await a.admin('GET', '/mesas/2')).itens.length, 1);
  // 3) Repetir usa a mesma chave: continua um item só
  const [pedido] = await Promise.all([a.pagina.waitForRequest('**/api/mesas/2/pedido'), botao(a, 'Enviar de novo').click()]);
  assert.equal(pedido.postDataJSON().chave, chaves[0]);
  await a.pagina.getByText('Pedido enviado!').waitFor();
  assert.equal((await a.admin('GET', '/mesas/2')).itens.length, 1);
  assert.deepEqual(a.erros.filter((e) => !/ERR_/.test(e)), []); await a.fechar();
});

test('sair do pedido com itens pede confirmação, também no "voltar" do celular', async () => {
  const a = await celular();
  await botao(a, /^3 Livre/).click(); await colocar(a, 'X-Bacon');
  await botao(a, 'Voltar', true).click(); await a.pagina.getByText('Sair do pedido?').waitFor(); await foto(a, 'sair');
  await botao(a, 'Fechar', true).click(); await botao(a, 'Conferir pedido (1 item)').waitFor();
  await a.pagina.goBack(); await a.pagina.getByText('Sair do pedido?').waitFor();
  await botao(a, 'Apagar e sair').click(); await botao(a, /^3 Livre/).click();
  await botao(a, 'Toque nos produtos').waitFor(); // o pedido antigo sumiu
  await botao(a, 'Voltar', true).click(); await botao(a, /^3 Livre/).waitFor(); // vazio: sai sem perguntar
  assert.deepEqual(a.erros, []); await a.fechar();
});

test('mesa ocupada: ver itens, pedir a conta, trocar e juntar', async () => {
  const a = await celular();
  await botao(a, /^4 Ocupada/).click();
  await a.pagina.getByText('2x X-Burger').waitFor(); await a.pagina.getByRole('region', { name: 'Conta' }).getByText('R$ 70,00').waitFor(); await semRolagem(a); await foto(a, 'mesa');
  await botao(a, 'Pedir a conta').click(); await botao(a, /^4 Quer a conta/).click();
  await a.pagina.getByText('A conta já foi pedida').waitFor();
  await botao(a, 'Trocar ou juntar').click(); await botao(a, 'Mesa 5, livre').click(); await foto(a, 'trocar');
  await botao(a, 'Levar para a Mesa 5').click(); await a.pagina.getByRole('heading', { name: 'Mesa 5' }).waitFor();
  assert.equal(await a.admin('GET', '/mesas/4'), null);
  await botao(a, 'Trocar ou juntar').click(); await botao(a, 'Juntar mesas').click(); await botao(a, 'Mesa 7, ocupada').click(); await foto(a, 'juntar');
  await botao(a, 'Juntar com 7').click(); await a.pagina.getByRole('heading', { name: 'Mesa 5 + 7' }).waitFor(); await a.pagina.getByRole('region', { name: 'Conta' }).getByText('R$ 106,00').waitFor();
  assert.equal((await a.admin('GET', '/mesas/7')).itens.length, 3);
  assert.deepEqual(a.erros, []); await a.fechar();
});

test('estoque baixo, produto em falta e impressora com problema', async () => {
  const a = await celular({ largura: 360, altura: 640 });
  const produtos = (await a.admin('GET', '/cardapio')).produtos, id = (n) => produtos.find((p) => p.nome === n).id;
  await a.admin('POST', '/ajustes', { estoque_bloquear: '1', letra: 'enorme', palavra_mesa: 'Comanda' });
  await a.admin('POST', `/estoque/${id('Refrigerante lata')}`, { chave: 'teste-contagem-1', tipo: 'contagem', qtd: 2 });
  await a.admin('POST', `/cadastro/produtos/${id('Água')}`, { disponivel: false });
  await a.admin('POST', `/cadastro/produtos/${id('Suco natural')}`, { controla_estoque: true });
  await a.pagina.reload(); await a.pagina.getByText('Qual comanda?').waitFor(); await semRolagem(a); await foto(a, 'mesas-360-enorme');
  await botao(a, /^1 Livre/).click(); await botao(a, 'Bebidas').click();
  await a.pagina.getByText('Só tem 2').waitFor(); await a.pagina.getByText('Em falta').waitFor(); await a.pagina.getByText('Acabou').waitFor();
  assert.ok(await botao(a, 'Colocar Água,').isDisabled()); assert.ok(await botao(a, 'Colocar Suco natural,').isDisabled());
  await botao(a, 'Colocar Refrigerante lata,').click(); const mais = botao(a, 'Colocar mais um Refrigerante lata'); await mais.click(); assert.ok(await mais.isDisabled()); await botao(a, 'Colocar no pedido').click();
  assert.ok(await botao(a, 'Colocar Refrigerante lata,').isDisabled());
  await semRolagem(a); await foto(a, 'cardapio-360-enorme-aviso');
  await botao(a, 'Conferir pedido (2 itens)').click(); await semRolagem(a); await foto(a, 'conferir-360-enorme');
  // Alguém vende um antes: o aviso aparece e o servidor recusa com uma frase clara
  await a.admin('POST', `/estoque/${id('Refrigerante lata')}`, { chave: 'teste-contagem-2', tipo: 'contagem', qtd: 1 }); await a.pagina.getByRole('group', { name: 'Refrigerante lata' }).getByText('Só tem 1').waitFor();
  await botao(a, 'Enviar para a cozinha').click(); await a.pagina.getByText(/Só tem 1 de Refrigerante lata/).waitFor();
  await botao(a, 'Tirar um Refrigerante lata').click();
  a.servidor.impressao.definirImpressora(async () => { throw new Error('Sem papel'); });
  await botao(a, /^Enviar/).click(); await a.pagina.getByText('Pedido enviado!').waitFor();
  await a.pagina.getByText('A impressora da cozinha pode estar com problema.', { exact: false }).waitFor(); await semRolagem(a); await foto(a, 'impressora');
  assert.deepEqual(a.erros, []); await a.fechar();
});

test('caixa usa as mesas dentro do menu: pedido ao lado, e o menu não apaga sem perguntar', async () => {
  const a = await abrir({ papel: 'atendente', largura: 1366, altura: 700 }), p = a.pagina;
  await botao(a, 'Mesas', true).click(); await botao(a, /^4 Ocupada/).waitFor(); await semRolagem(a); await foto(a, 'menu-mesas-1366');
  await botao(a, /^4 Ocupada/).click(); await botao(a, 'Fazer mais um pedido').waitFor(); await botao(a, /^1 Livre/).waitFor(); await foto(a, 'menu-conta-1366'); // o quadro continua ao lado da conta
  await botao(a, 'Fazer mais um pedido').click();
  assert.ok(await botao(a, 'Enviar para a cozinha').isDisabled()); assert.equal(await botao(a, /^Conferir pedido/).count(), 0);
  await colocar(a, 'X-Burger'); await p.getByRole('group', { name: 'X-Burger' }).waitFor(); // aparece ao lado, sem trocar de tela
  await botao(a, 'Clientes', true).click(); await p.getByText('Sair do pedido?').waitFor(); await botao(a, 'Fechar', true).click();
  for (const [largura, altura] of TAMANHOS) { await p.setViewportSize({ width: largura, height: altura }); await cabe(p, largura > 760 ? botao(a, 'Enviar para a cozinha') : botao(a, /^Conferir pedido/)); await foto(a, `menu-cardapio-${largura}`); }
  await p.setViewportSize({ width: 1366, height: 700 }); await botao(a, 'Enviar para a cozinha').click();
  await p.getByText('Pedido enviado!').waitFor(); await cabe(p, botao(a, 'Voltar para o começo'));
  assert.equal((await a.admin('GET', '/mesas/4')).itens.length, 3);
  assert.deepEqual(a.erros, []); await a.fechar();
});

test('a ligação com o caixa parou: a mesa mostra o que foi pedido, e não a escolha dos produtos', async () => {
  const a = await celular(), p = a.pagina;
  await p.addInitScript(() => { window.EventSource = class { constructor() { setTimeout(() => this.onopen?.(), 10); } addEventListener() {} close() {} }; }); await p.reload();
  await botao(a, /^1 Livre/).click(); assert.equal(await botao(a, /^Já pedido/).count(), 0);
  await colocar(a, 'X-Burger'); await botao(a, /^Conferir pedido/).click(); await botao(a, 'Enviar para a cozinha').click(); await p.getByText('Pedido enviado!').waitFor();
  await cabe(p, botao(a, 'Ver o que já foi pedido')); await foto(a, 'enviado-lista'); await botao(a, 'Voltar para o começo').click();
  await botao(a, /^1 Ocupada R\$ 28,00/).click(); await p.getByText('1x X-Burger').waitFor(); await p.getByText(/^Pedido das \d\d:\d\d$/).waitFor(); await foto(a, 'ja-pedido-mesa');
  // No cardápio, a lista também está à mão
  await botao(a, 'Fazer mais um pedido').click(); await botao(a, 'Já pedido: 1 item, R$ 28,00').click(); await p.getByRole('dialog').getByText('1x X-Burger').waitFor(); await cabe(p); await p.waitForTimeout(400); await foto(a, 'ja-pedido');
  await p.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click();
  // Outro garçom pediu na mesa que este celular ainda mostra como livre
  await botao(a, 'Voltar').click(); await botao(a, 'Voltar').click(); await botao(a, /^2 Livre/).waitFor();
  await a.admin('POST', '/mesas/2/pedido', { chave: 'outro-garcom-1', itens: [{ produto_id: 1, qtd: 3 }] });
  await botao(a, /^2 Livre/).click(); await botao(a, 'Já pedido: 3 itens, R$ 84,00').waitFor(); await foto(a, 'ja-pedido-cardapio');
  // Voltou para o programa: a lista de mesas se atualiza
  await p.evaluate(() => { location.hash = 'mesas'; }); await a.admin('POST', '/mesas/3/pedido', { chave: 'outro-garcom-2', itens: [{ produto_id: 1, qtd: 1 }] });
  await p.evaluate(() => window.dispatchEvent(new Event('pageshow'))); await botao(a, /^3 Ocupada/).waitFor();
  assert.deepEqual(a.erros, []); await a.fechar();
});

test('o celular recarregou o programa: o pedido que faltava enviar continua, e não sai repetido', async () => {
  const a = await celular(), p = a.pagina;
  await botao(a, /^1 Livre/).click(); await colocar(a, 'X-Burger'); await botao(a, /^Conferir pedido/).click(); await p.getByLabel('Recado para a cozinha').fill('Sem pressa');
  await p.reload(); await p.getByText('Confira o pedido').waitFor(); assert.equal(await p.getByLabel('Recado para a cozinha').inputValue(), 'Sem pressa');
  // Abriu de novo pelo ícone, no começo do programa
  await p.goto('about:blank'); await p.goto(a.url); await botao(a, 'Conferir pedido (1 item)').click();
  // O caixa recebeu, mas a resposta se perdeu e o programa recarregou: enviar de novo não repete
  await p.route('**/api/mesas/1/pedido', async (r) => { await r.fetch(); await r.abort(); }); await botao(a, 'Enviar para a cozinha').click(); await p.getByText(/O pedido continua aqui/).waitFor();
  await p.unroute('**/api/mesas/1/pedido'); await p.reload(); await botao(a, /^Enviar/).click(); await p.getByText('Pedido enviado!').waitFor();
  assert.deepEqual((await a.admin('GET', '/mesas/1')).itens.map((i) => i.qtd), [1]);
  await p.reload(); await p.getByText('Pedido enviado!').waitFor(); assert.equal(await p.evaluate(() => localStorage.getItem('pedido-da-mesa')), null);
  // Quem escolhe apagar não vê o pedido voltar
  await p.evaluate(() => { location.hash = 'mesas/2/cardapio'; }); await colocar(a, 'X-Bacon'); await botao(a, 'Voltar').click(); await botao(a, 'Apagar e sair').click(); await botao(a, /^2 Livre/).waitFor(); await p.reload(); await botao(a, /^2 Livre/).waitFor();
  await a.fechar();
});
