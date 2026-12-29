// Testa no navegador a nota mostrada na tela antes de imprimir
const test = require('node:test');
const assert = require('node:assert/strict');
const { abrir } = require('./apoio');

const botao = (p, name) => p.getByRole('button', { name, exact: true });
const nota = (p) => p.getByRole('img', { name: 'Nota como vai sair no papel' });
const ir = async (p, t) => { await p.locator('.casca').waitFor(); await p.evaluate((x) => { location.hash = x; }, t); };
const abrirConta = async (p, nome) => { await p.getByRole('button', { name: /^Contas abertas/ }).click(); await p.locator('.caixa-cartao', { hasText: nome }).click(); };
const contas = async (a) => (await a.admin('GET', '/impressoes')).lista.filter((i) => i.titulo.startsWith('Conta:')).length;
const vender = async (p) => { await botao(p, 'Doces').click(); await p.getByRole('button', { name: /^Colocar Pudim/ }).click(); await p.getByRole('button', { name: /^Colocar no pedido/ }).click(); await botao(p, 'Receber').click(); await botao(p, 'Pix').click(); await p.getByRole('button', { name: /^Receber R\$/ }).click(); await p.getByText('Pagamento recebido!').waitFor(); };

test('caixa: mostra a nota, Enter imprime, Esc não, e dá para desligar', async () => {
  const a = await abrir({ largura: 1366, altura: 700 }), p = a.pagina; p.setDefaultTimeout(8000);
  try {
    const antes = await contas(a); await ir(p, 'caixa'); await vender(p); await nota(p).getByText(/1x Pudim/).waitFor();
    if (process.env.FOTOS) await p.screenshot({ path: `${process.env.FOTOS}/nota-receber.png` });
    assert.equal(await contas(a), antes); await p.waitForTimeout(450); await p.keyboard.press('Enter'); await p.getByText('A nota foi para a impressora.').waitFor(); await p.getByText('Pagamento recebido!').waitFor({ state: 'detached' }); assert.equal(await contas(a), antes + 1);
    await vender(p); await nota(p).waitFor(); await p.keyboard.press('Escape'); await p.getByText('Pagamento recebido!').waitFor({ state: 'detached' }); assert.equal(await contas(a), antes + 1);
    // Conta aberta: o botão Imprimir também mostra antes
    await p.evaluate(() => { location.hash = 'caixa'; }); await abrirConta(p, 'Mesa 4'); await botao(p, 'Imprimir').focus(); await p.keyboard.press('Enter'); await nota(p).waitFor(); await p.keyboard.press('Enter'); await p.waitForTimeout(500); assert.equal(await contas(a), antes + 1); /* dois Enter seguidos não imprimem sem ver */ if (process.env.FOTOS) await p.screenshot({ path: `${process.env.FOTOS}/nota-conta.png` });
    await botao(p, 'Não imprimir').click(); await nota(p).waitFor({ state: 'detached' }); assert.equal(await contas(a), antes + 1);
    // Desligado: volta a imprimir direto
    await a.admin('POST', '/ajustes', { ver_nota: '0' }); await p.reload(); await ir(p, 'caixa'); await vender(p); assert.equal(await nota(p).count(), 0); assert.equal(await contas(a), antes + 2); await botao(p, 'Pronto').click();
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});

test('no celular a nota cabe na tela e os botões ficam à vista', async () => {
  const a = await abrir({ largura: 360, altura: 600 }), p = a.pagina; p.setDefaultTimeout(8000);
  try {
    await ir(p, 'entregas'); await botao(p, 'Imprimir a nota').first().click(); await nota(p).getByText(/LEVAR ENTREGA/).waitFor();
    const r = await nota(p).locator('.mi-papel').boundingBox(); assert.ok(r.x >= 0 && r.x + r.width <= 360); for (const n of ['Imprimir', 'Não imprimir']) { const b = await p.locator('dialog').getByRole('button', { name: n, exact: true }).boundingBox(); assert.ok(b.y + b.height <= 600 && b.height < 80, n); }
    if (process.env.FOTOS) await p.screenshot({ path: `${process.env.FOTOS}/nota-360.png` });
    assert.ok(await p.locator('dialog .janela-meio').evaluate((e) => e.scrollWidth <= e.clientWidth)); assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});
