// As telas do aplicativo do cliente, abertas no navegador como ficam dentro do Android e do iPhone (https://localhost)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { montar } = require('../aplicativo-cliente/montar');
const { loja, franquia } = require('./apoio-lojas');

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
// lojas = { 'https://endereco': 'http://localhost:porta' }
async function aplicativo(t, lojas, largura = 390, altura = 760) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'app-')); montar(pasta);
  const navegador = await chromium.launch({ executablePath: process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium'].find((x) => fs.existsSync(x)), args: ['--no-sandbox'] });
  t.after(async () => { await navegador.close(); fs.rmSync(pasta, { recursive: true, force: true }); });
  const contexto = await navegador.newContext({ viewport: { width: largura, height: altura }, locale: 'pt-BR', hasTouch: true, serviceWorkers: 'block' }), fora = new Set();
  await contexto.route('https://localhost/**', (r) => { const arquivo = path.join(pasta, new URL(r.request().url()).pathname.replace(/\/$/, '/index.html')); return fs.existsSync(arquivo) ? r.fulfill({ body: fs.readFileSync(arquivo), contentType: TIPOS[path.extname(arquivo)] || 'application/octet-stream' }) : r.fulfill({ status: 404 }); });
  for (const [casa, porta] of Object.entries(lojas)) await contexto.route(casa + '/**', async (r) => {
    if (fora.has(casa)) return r.abort(); const q = r.request(), h = await q.allHeaders();
    const x = await fetch(porta + new URL(q.url()).pathname + new URL(q.url()).search, { method: q.method(), headers: { ...(h['content-type'] ? { 'content-type': h['content-type'] } : {}), ...(h['x-aparelho'] ? { 'x-aparelho': h['x-aparelho'] } : {}), origin: 'https://localhost' }, body: q.method() === 'POST' ? q.postData() : undefined });
    return r.fulfill({ status: x.status, headers: Object.fromEntries(x.headers), body: Buffer.from(await x.arrayBuffer()) });
  });
  const p = await contexto.newPage(), erros = []; p.setDefaultTimeout(6000);
  p.on('pageerror', (e) => erros.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && erros.push(m.text()));
  const botao = (nome, exact = true) => p.getByRole('button', { name: nome, exact }), campo = (nome) => p.getByLabel(nome, { exact: true }), ver = (texto) => p.getByText(texto).first().waitFor();
  const foto = async (nome) => { if (!process.env.CAPTURAS) return; await p.waitForTimeout(350); await p.screenshot({ path: `${process.env.CAPTURAS}/app-${nome}-${largura}.png` }); };
  const semSobra = async () => assert.deepEqual(await p.evaluate(() => { const r = document.documentElement, ruins = []; if (r.scrollHeight > innerHeight || r.scrollWidth > innerWidth) ruins.push('a página rola');
    for (const e of document.querySelectorAll('.tela, .tela-meio, .tela-topo, .tela-pe, .cartao')) if (e.scrollWidth > e.clientWidth + 1) ruins.push('largo demais: ' + e.className);
    for (const e of document.querySelectorAll('.tela-pe .botao')) { const q = e.getBoundingClientRect(); if (q.bottom > innerHeight + 1 || q.height < 43) ruins.push('botão cortado: ' + e.textContent); } return ruins; }), []);
  await p.goto('https://localhost/'); return { p, contexto, erros, botao, campo, ver, foto, semSobra, fora };
}
const adicionar = async (a, casa) => { await a.botao('Digitar o endereço').click(); await a.p.locator('input').first().fill(casa); await a.botao('Abrir o cardápio').click(); };

for (const [largura, altura] of [[390, 760], [320, 560]]) test(`duas lojas do mesmo dono: indica a mais perto, faz o pedido nela e deixa trocar (${largura})`, async (t) => {
  const { centro, jardim } = await franquia(t), a = await aplicativo(t, { 'https://centro.exemplo.com': centro.publico, 'https://jardim.exemplo.com': jardim.publico }, largura, altura), { p } = a;
  await a.foto('inicio'); await a.semSobra();
  await adicionar(a, 'centro.exemplo.com'); // o código da mesa é da loja do Centro
  await a.ver('Escolha a loja'); await a.foto('lojas'); await a.semSobra();
  await a.botao('Digitar o meu endereço').click(); await a.campo('Rua').fill('sete de setembro'); await a.campo('Número').fill('100'); await a.foto('endereco'); await a.semSobra();
  await a.botao('Ver a loja mais perto').click(); await a.ver('Mais perto de você'); await a.foto('perto'); await a.semSobra();
  assert.match(await p.locator('.lugar-indicada').innerText(), /Jardim[\s\S]*Aberta · [\d,]+ km · Entrega\sR\$\s3,00/); assert.match(await p.locator('.lugar-abrir').nth(1).innerText(), /Centro[\s\S]*Entrega\sR\$\s9,00/);
  await p.locator('.lugar-indicada').click(); await p.locator('.loja-produto').first().waitFor(); await a.ver('Jardim'); await a.foto('cardapio'); await a.semSobra();

  // O pedido vai para a loja escolhida, já com o endereço procurado
  await p.locator('.loja-produto', { hasText: 'X-Burger' }).first().click(); await p.locator('.tela-pe .botao.grande').click(); await p.locator('.loja-capa').waitFor();
  assert.equal(await p.evaluate(() => JSON.parse(Object.entries({ ...localStorage }).find(([k]) => k.includes('https://jardim.exemplo.com|dados'))[1]).enderecos[0].numero), '100');
  await p.reload(); await p.locator('.loja-produto').first().waitFor(); // reabrir volta para a mesma loja

  await a.botao('Trocar de loja').click(); await a.ver('Mais perto de você'); await p.locator('.lugar-abrir', { hasText: 'Centro' }).last().click(); await p.locator('.loja-produto').first().waitFor();
  assert.equal(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('restaurantes')).map((k) => JSON.parse(localStorage[k]).length)[0]), 1, 'as duas lojas são um restaurante só na lista');

  // Computador de uma loja desligado: ela vai para o fim, e a outra é indicada
  await a.botao('Trocar de loja').click(); await a.ver('Mais perto de você'); a.fora.add('https://jardim.exemplo.com'); await p.reload(); await a.ver('Sem resposta agora'); await a.ver('A mais perto que atende você'); assert.match(await p.locator('.lugar-indicada').innerText(), /Centro/); await a.foto('desligada');
  await a.botao('Voltar').click(); await a.ver('Lancheria Exemplo'); await a.foto('lista'); await a.semSobra(); assert.deepEqual(a.erros, []);
});

test('uma loja só: vai direto ao cardápio e o pedido vai, aparece no restaurante e é cancelado sem cookie', async (t) => {
  const l = await loja(t, { rua: 'Rua do Centro', casa: 'https://centro.exemplo.com', bairros: [['Centro Histórico', 500]] }), a = await aplicativo(t, { 'https://centro.exemplo.com': l.publico }), { p } = a;
  await adicionar(a, 'https://centro.exemplo.com/#pedido/abc'); await p.locator('.loja-produto').first().waitFor();
  await p.locator('.loja-produto', { hasText: 'X-Burger' }).first().click(); await p.locator('.tela-pe .botao.grande').click(); await p.locator('.loja-capa').waitFor();
  await a.botao('Ver meu pedido (1)', false).click(); await a.foto('sacola'); await a.semSobra();
  await a.campo('Seu nome').fill('Cliente Inventado'); await a.campo('Celular com DDD').fill('(51) 98888-0000'); await a.campo('Rua').fill('Rua do Centro'); await a.campo('Número').fill('50');
  await p.locator('select[name=bairro]').selectOption({ index: 1 }); await a.botao('Continuar').click(); await a.botao('Pix').click(); await a.botao('Fazer o pedido').click(); await a.ver('Esperando o restaurante aceitar'); await a.foto('pedido');
  assert.deepEqual(await a.contexto.cookies(), []); const [v] = (await l.api('GET', '/entregas')).filter((x) => x.origem === 'online'); assert.ok(v, 'o pedido chegou no restaurante');
  // Só este celular vê o pedido e pode cancelar: o código guardado vai em cada pergunta
  await p.reload(); await a.ver('Esperando o restaurante aceitar'); await a.botao('Cancelar o pedido').click(); await p.getByRole('dialog').getByRole('button', { name: 'Cancelar o pedido' }).click(); await a.ver('Este pedido foi cancelado');
  assert.deepEqual(a.erros, []);
});
