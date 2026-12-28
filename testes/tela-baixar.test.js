// Página do QR Code: baixa o APK do próprio computador e abre o aplicativo já vinculado
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { abrir } = require('./apoio');
const PASTA = path.join(__dirname, '..', 'telas', 'baixar'), APK = path.join(PASTA, 'Mesa-e-Chapa.apk');

test('celular baixa o aplicativo e abre vinculado', async (t) => {
  const criei = !fs.existsSync(APK);
  if (criei) { fs.mkdirSync(PASTA, { recursive: true }); fs.writeFileSync(APK, 'apk de mentira'); t.after(() => fs.rmSync(APK)); }
  const a = await abrir({ papel: null, largura: 390, altura: 844 });
  const c = await a.pagina.context().browser().newContext({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/140' }); const p = await c.newPage();
  await p.goto(a.url + '/baixar'); await p.getByText('Já instalei, abrir agora').waitFor();
  assert.equal(await p.getByText('Já instalei, abrir agora').getAttribute('href'), 'mesaechapa://vincular?endereco=' + encodeURIComponent(a.url));
  const [arquivo] = await Promise.all([p.waitForEvent('download'), p.getByText('Baixar no celular').click()]); assert.equal(arquivo.suggestedFilename(), 'Mesa-e-Chapa.apk');
  if (process.env.FOTOS) await p.screenshot({ path: process.env.FOTOS + '/baixar.png', fullPage: true });
  await a.pagina.goto(a.url + '/baixar'); await a.pagina.getByText('é para celulares Android').waitFor(); assert.equal(await a.pagina.getByText('Baixar no celular').count(), 0);
  await a.pagina.getByText('Usar no navegador').click(); await a.pagina.getByRole('button', { name: /Garçom/ }).waitFor();
  // Quem abre pelo navegador já vê o convite para instalar, uma vez só
  for (const [ua, frase] of [['Mozilla/5.0 (Linux; Android 14) Chrome/140', 'três pontinhos'], ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604', 'Adicionar à Tela de Início']]) {
    const n = await a.pagina.context().browser().newContext({ viewport: { width: 390, height: 844 }, userAgent: ua }), q = await n.newPage();
    await q.goto(a.url); await q.getByText(frase).waitFor(); if (process.env.FOTOS) await q.screenshot({ path: `${process.env.FOTOS}/convite-${frase.length}.png` });
    await q.getByText('Entendi').click(); await q.reload(); await q.getByRole('button', { name: /Garçom/ }).waitFor(); assert.equal(await q.getByText('Colocar na tela inicial?').count(), 0);
  }
  assert.deepEqual(a.erros, []); await a.fechar();
});
