// Faixa de categorias que não cabe na tela: setas nas pontas, roda do mouse, teclado e dedo
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { abrir } = require('./apoio');
const { iniciar } = require('./apoio-online');
const foto = async (p, nome) => { if (process.env.FOTOS) { await p.waitForTimeout(400); await p.screenshot({ path: `${process.env.FOTOS}/${nome}.png` }); } };
const NOVAS = ['Mini xis', 'Hot dog', 'Combos', 'Porções', 'Pizzas', 'Saladas', 'Sucos'];
const criar = async (a, nomes = NOVAS) => {
  const { categorias } = await a.admin('GET', '/ajustes');
  for (const [i, nome] of nomes.entries()) {
    const c = await a.admin('POST', '/cadastro/categorias', { nome, setor_id: categorias[0].setor_id, ordem: 20 + i });
    await a.admin('POST', '/cadastro/produtos', { nome: `${nome} da casa`, categoria_id: c.id, preco: 1500 });
  }
};
// O botão está inteiro dentro da faixa?
const aVista = (p, nome) => p.locator('.faixa-meio').evaluate((f, n) => { const a = f.getBoundingClientRect(), b = [...f.children].find((x) => x.textContent === n).getBoundingClientRect(); return b.left >= a.left - 2 && b.right <= a.right + 2; }, nome);
const espera = async (fn, oque) => { for (let i = 0; i < 60; i++) { if (await fn()) return; await new Promise((ok) => setTimeout(ok, 50)); } assert.fail(oque); };

for (const [tela, hash, largura] of [['caixa', 'caixa', 1366], ['caixa', 'caixa', 1024], ['mesa', 'mesas/2/cardapio', 1366]]) test(`${tela} em ${largura}: setas e roda do mouse mostram as categorias escondidas`, async () => {
  const a = await abrir({ papel: 'admin', largura, altura: 768 }), p = a.pagina;
  try {
    await p.locator('.casca').waitFor(); await criar(a); await p.evaluate((h) => { location.hash = h; }, hash); await p.reload(); await p.locator('.cardapio-item').first().waitFor();
    const mais = p.getByRole('button', { name: 'Ver mais', exact: true }), antes = p.getByRole('button', { name: 'Ver as anteriores' });
    await mais.waitFor(); assert.ok(await antes.isDisabled()); assert.equal(await aVista(p, 'Sucos'), false); await foto(p, `faixa-${tela}-${largura}`);
    for (let i = 0; i < 8 && await mais.isEnabled(); i++) { await mais.click(); await p.waitForTimeout(500); }
    await espera(() => aVista(p, 'Sucos'), 'a seta não mostrou a última'); assert.ok(await mais.isDisabled()); await foto(p, `faixa-${tela}-${largura}-fim`);
    await p.getByRole('button', { name: 'Sucos', exact: true }).click(); await p.getByRole('button', { name: /Colocar Sucos da casa/ }).waitFor(); assert.equal(await p.locator('.cardapio-item').count(), 1);
    // A roda do mouse volta e avança
    await p.locator('.faixa-meio').hover(); await p.mouse.wheel(0, -3000); await espera(() => aVista(p, 'Todos'), 'a roda não voltou'); await p.mouse.wheel(0, 3000); await espera(() => aVista(p, 'Sucos'), 'a roda não avançou');
    // Alt com o número abre e mostra a categoria escondida; pelas setas do teclado, o foco não para nas setas da tela
    await p.keyboard.press('Alt+Digit0'); await espera(() => aVista(p, 'Todos'), 'Alt+0'); await p.keyboard.press('Alt+Digit9'); await p.getByRole('button', { name: /Colocar Pizzas da casa|Colocar Saladas da casa/ }).waitFor();
    await p.keyboard.press('Alt+Digit0'); await espera(() => aVista(p, 'Todos'), 'Alt+0'); await p.getByRole('button', { name: 'Todos', exact: true }).focus();
    for (let i = 0; i < 11; i++) await p.keyboard.press('ArrowRight');
    assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Sucos');
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});

test('com poucas categorias não aparece seta', async () => {
  const a = await abrir({ papel: 'admin', largura: 1600, altura: 768 });
  try { await a.pagina.locator('.cardapio-item').first().waitFor(); await a.pagina.waitForTimeout(200); assert.equal(await a.pagina.locator('.faixa-seta').count(), 0); assert.deepEqual(a.erros, []); } finally { await a.fechar(); }
});

test('cardápio online: setas no computador, dedo no celular', async (t) => {
  const a = await iniciar(t, { largura: 390 }); await criar(a); await a.p.reload(); await a.p.locator('.loja-produto').first().waitFor();
  assert.equal(await a.p.locator('.faixa-meio').evaluate((f) => { f.scrollLeft = 9999; return f.scrollLeft > 0; }), true); await foto(a.p, 'faixa-online-390'); await a.semSobra();
  const c = await a.pagina.context().browser().newContext({ viewport: { width: 1280, height: 760 } }), p = await c.newPage(); await p.goto(a.loja); await p.locator('.loja-produto').first().waitFor();
  const mais = p.getByRole('button', { name: 'Ver mais', exact: true }); await mais.click(); await foto(p, 'faixa-online-1280');
  await espera(() => p.locator('.faixa-meio').evaluate((f) => f.scrollLeft > 0), 'a seta não rolou'); assert.deepEqual(a.erros, []);
});
