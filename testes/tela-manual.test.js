// O manual precisa falar das telas como elas são hoje
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { abrir } = require('./apoio');
const { FOTOS } = require('../build/manual');
const TELAS = path.join(__dirname, '..', 'telas');
const ler = async (a) => a.pagina.evaluate(async () => (await import('/manual/assuntos.js')).ASSUNTOS);

test('manual: botões citados existem, fotos existem e a tela funciona', async (t) => {
  const a = await abrir({ papel: 'admin', movimento: false }); t.after(() => a.fechar());
  const p = a.pagina, assuntos = await ler(a);
  // Todo o texto das telas, menos o do próprio manual
  const codigo = fs.readdirSync(path.join(TELAS), { recursive: true }).map(String).filter((f) => /\.(js|html)$/.test(f) && !/manual|^lib/.test(f)).map((f) => fs.readFileSync(path.join(TELAS, f), 'utf8')).join('\n');
  for (const x of assuntos) for (const parte of x.partes) {
    for (const [, nome] of [...parte.passos, parte.dica || ''].join('\n').matchAll(/\*\*(.+?)\*\*/g)) assert.ok(codigo.includes(nome), `${x.id}: não existe mais "${nome}" nas telas`);
    if (!parte.foto) continue;
    assert.ok(FOTOS[parte.foto], `${x.id}: falta ensinar a tirar a foto ${parte.foto} em build/manual.js`);
    assert.ok(fs.existsSync(path.join(TELAS, 'manual', 'fotos', parte.foto + '.webp')), `falta a foto ${parte.foto}: rode npm run manual`);
    assert.ok(FOTOS[parte.foto].marcas(p).length <= parte.passos.length, `${parte.foto}: tem mais números na foto do que passos`);
  }
  await p.getByRole('button', { name: 'Manual', exact: true }).click();
  await p.getByLabel('Procurar no manual').fill('sem cebola');
  await p.getByRole('button', { name: 'Vender no balcão' }).click();
  await p.getByRole('heading', { name: 'Montar o pedido' }).waitFor();
  await p.getByRole('button', { name: 'Aumentar a foto: Montar o pedido' }).click();
  await p.locator('dialog img').waitFor(); await p.keyboard.press('Escape'); await p.locator('dialog').waitFor({ state: 'detached' });
  await p.getByRole('button', { name: 'Abrir esta tela' }).click();
  await p.getByRole('heading', { name: 'Pedido novo' }).waitFor();
  assert.deepEqual(a.erros, []);
});

test('manual: o atendente só vê o que ele pode fazer', async (t) => {
  const a = await abrir({ papel: 'atendente', movimento: false }); t.after(() => a.fechar());
  await a.pagina.getByRole('button', { name: 'Manual', exact: true }).click();
  await a.pagina.getByRole('button', { name: 'Fechar o caixa' }).waitFor();
  assert.equal(await a.pagina.getByRole('button', { name: 'Usuários e senhas' }).count(), 0);
});
