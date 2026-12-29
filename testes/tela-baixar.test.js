// Página do QR Code: baixa o APK do próprio computador e abre o aplicativo já vinculado
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { abrir } = require('./apoio');
const PASTA = path.join(__dirname, '..', 'telas', 'baixar'), APK = path.join(PASTA, 'Mesa-e-Chapa.apk');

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
const medir = async (p, nome, principal) => {
  for (const [width, height, l] of TAMANHOS) { await p.setViewportSize({ width, height }); await letra(p, l); await cabe(p, principal); if (process.env.FOTOS) await p.screenshot({ path: `${process.env.FOTOS}/v2-${nome}-${width}${l === 'enorme' ? '-enorme' : ''}.png` }); }
};

test('celular baixa o aplicativo e abre vinculado', async (t) => {
  const criei = !fs.existsSync(APK);
  if (criei) { fs.mkdirSync(PASTA, { recursive: true }); fs.writeFileSync(APK, 'apk de mentira'); t.after(() => fs.rmSync(APK)); }
  const a = await abrir({ papel: null, largura: 390, altura: 844 });
  const c = await a.pagina.context().browser().newContext({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/140' }); const p = await c.newPage();
  await p.goto(a.url + '/baixar'); await p.getByRole('link', { name: 'Já instalei, abrir agora' }).waitFor();
  assert.equal(await p.getByRole('link', { name: 'Já instalei, abrir agora' }).getAttribute('href'), 'mesaechapa://vincular?endereco=' + encodeURIComponent(a.url));
  const [arquivo] = await Promise.all([p.waitForEvent('download'), p.getByRole('link', { name: 'Baixar no celular' }).click()]); assert.equal(arquivo.suggestedFilename(), 'Mesa-e-Chapa.apk');
  await medir(p, 'baixar', p.getByRole('link', { name: 'Já instalei, abrir agora' })); await cabe(p, p.getByRole('link', { name: 'Baixar no celular' }));
  await a.pagina.goto(a.url + '/baixar'); await a.pagina.getByText('é para celulares Android').waitFor(); assert.equal(await a.pagina.getByRole('link', { name: 'Baixar no celular' }).count(), 0);
  await medir(a.pagina, 'baixar-navegador', a.pagina.getByRole('link', { name: 'Usar no navegador' }));
  await a.pagina.getByRole('link', { name: 'Usar no navegador' }).click(); await a.pagina.getByRole('button', { name: /Garçom/ }).waitFor();
  // Quem abre pelo navegador já vê o convite para instalar, uma vez só
  for (const [ua, frase] of [['Mozilla/5.0 (Linux; Android 14) Chrome/140', 'três pontinhos'], ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604', 'Adicionar à Tela de Início']]) {
    const n = await a.pagina.context().browser().newContext({ viewport: { width: 390, height: 844 }, userAgent: ua }), q = await n.newPage();
    await q.goto(a.url); await q.getByText(frase).waitFor(); await medir(q, `convite-${frase.length}`, q.getByRole('button', { name: 'Entendi' }));
    await q.getByText('Entendi').click(); await q.reload(); await q.getByRole('button', { name: /Garçom/ }).waitFor(); assert.equal(await q.getByText('Colocar na tela inicial?').count(), 0);
  }
  assert.deepEqual(a.erros, []); await a.fechar();
});
