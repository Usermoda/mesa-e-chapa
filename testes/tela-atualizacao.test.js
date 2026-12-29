// A faixa "Atualização disponível": aparece só com versão pronta, some com "Depois" e só instala com confirmação
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { abrir } = require('./apoio');

test('faixa de atualização no caixa', async () => {
  let pronta = '', instalou = 0;
  const a = await abrir({ papel: 'atendente', largura: 911, altura: 460, sistema: { atualizacao: () => ({ texto: '', pronta }), instalarAtualizacao: () => { instalou++; } } });
  try {
    const { pagina: p } = a, faixa = p.locator('.faixa-nova');
    await p.locator('.casca').waitFor();
    assert.equal(await faixa.count(), 0); // sem versão nova, nada aparece
    pronta = '9.9.9'; a.servidor.avisar('inicio'); // o programa terminou de baixar
    await faixa.waitFor();
    assert.match(await faixa.textContent(), /Atualização disponível.*9\.9\.9/);
    for (const [width, height] of [[1366, 700], [911, 460], [390, 780]]) {
      await p.setViewportSize({ width, height });
      const m = await p.evaluate(() => ({ rola: document.documentElement.scrollHeight - innerHeight, faixa: document.querySelector('.faixa-nova').offsetHeight, fim: document.querySelector('.casca').getBoundingClientRect().bottom - innerHeight }));
      assert.ok(m.rola <= 0 && m.fim <= 1 && m.faixa < 60, JSON.stringify({ width, ...m }));
      if (process.env.FOTOS) await p.screenshot({ path: `${process.env.FOTOS}/faixa-${width}.png` });
    }
    await p.setViewportSize({ width: 1366, height: 700 });
    await faixa.getByRole('button', { name: 'Depois' }).click();
    assert.equal(await faixa.count(), 0);
    await p.getByRole('button', { name: 'Atualizar o programa' }).click(); // continua no menu
    await p.getByText('Elas continuam guardadas').waitFor();
    if (process.env.FOTOS) await p.screenshot({ path: `${process.env.FOTOS}/faixa-janela.png` });
    assert.equal(instalou, 0); // só depois de confirmar
    await p.getByRole('button', { name: 'Atualizar agora' }).click();
    await p.waitForTimeout(1300);
    assert.equal(instalou, 1);
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});

test('o garçom não vê a faixa', async () => {
  const a = await abrir({ papel: 'garcom', largura: 390, altura: 780, sistema: { atualizacao: () => ({ texto: '', pronta: '9.9.9' }) } });
  try { await a.pagina.waitForTimeout(800); assert.equal(await a.pagina.locator('.faixa-nova').count(), 0); } finally { await a.fechar(); }
});
