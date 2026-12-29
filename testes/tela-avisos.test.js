// Avisos do pedido no celular do cliente
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { iniciar } = require('./apoio-online');

// O navegador de teste não tem o correio do Google: trocamos só a inscrição. O resto é de verdade.
const CORREIO = () => {
  let atual = null; const p = window.PushManager?.prototype; if (!p) return;
  p.getSubscription = async () => atual;
  p.subscribe = async ({ applicationServerKey }) => { window.inscricoes = (window.inscricoes || 0) + 1; const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), b = (x) => btoa(String.fromCharCode(...new Uint8Array(x))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const keys = { p256dh: b(await crypto.subtle.exportKey('raw', par.publicKey)), auth: b(crypto.getRandomValues(new Uint8Array(16))) };
    return atual = { options: { applicationServerKey }, toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/teste', keys }), unsubscribe: async () => { atual = null; return true; } }; };
};
const pedirNaTela = async (a) => { await a.colocar('X-Burger'); await a.botao('Ver meu pedido (1)', false).click(); await a.botao('Continuar').click(); await a.endereco(); await a.botao('Continuar').click(); await a.botao('Pix').click(); await a.botao('Fazer o pedido').click(); await a.ver('Esperando o restaurante aceitar'); return (await a.admin('GET', '/entregas')).find((x) => x.origem === 'online'); };

for (const [largura, altura] of [[320, 568], [390, 760]]) test(`avisos: pede depois do pedido, liga, mostra com a página fechada e abre o pedido (${largura}x${altura})`, async (t) => {
  const a = await iniciar(t, { largura, altura }), { p, contexto } = a, foram = []; a.servidor.online.avisos.mudou = () => {};
  await contexto.addInitScript(CORREIO); await contexto.addInitScript(() => { let r = 'default'; Object.defineProperty(Notification, 'permission', { get: () => r }); Notification.requestPermission = async () => (r = 'granted'); window.toques = 0; addEventListener('avisou', () => window.toques++); }); await p.reload();
  assert.equal(await a.botao('Quero receber avisos').count(), 0); const v = await pedirNaTela(a), codigo = (await p.evaluate(() => location.hash)).split('/')[1];
  await a.ver('Quer saber quando o pedido mudar?'); await a.semSobra(); await a.foto('avisos-pedir'); assert.equal(await p.evaluate(() => window.inscricoes), undefined);
  await a.botao('Quero receber avisos').click(); await a.ver('Avisos ligados'); await a.semSobra(); await a.foto('avisos-ligados');
  assert.equal(a.servidor.banco.um('SELECT COUNT(*) AS n FROM avisos_celular WHERE venda_id = ?', v.id).n, 1);
  // O aviso chega no celular (como o correio faria) e o toque abre o pedido
  await contexto.grantPermissions(['notifications'], { origin: a.loja }); const cdp = await contexto.newCDPSession(p), registro = new Promise((ok) => cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => e.registrations[0] && ok(e.registrations[0].registrationId))); await cdp.send('ServiceWorker.enable');
  // Guardamos o que a página mandou mostrar: na máquina de testes não há central de avisos, e o sistema pode fechar o aviso na hora
  const sw = contexto.serviceWorkers()[0]; await sw.evaluate(() => { self.mostrou = []; const mostrar = self.registration.showNotification.bind(self.registration); self.registration.showNotification = (titulo, o) => { self.mostrou.push({ titulo, body: o.body, data: o.data, tag: o.tag }); return mostrar(titulo, o); }; });
  await p.goto(a.loja + '/#meus'); await cdp.send('ServiceWorker.deliverPushMessage', { origin: a.loja, registrationId: await registro, data: JSON.stringify({ titulo: `Pedido ${v.id} saiu para entrega`, texto: 'Já está a caminho.', codigo, etapa: 'rua' }) });
  let mostrou = []; for (let i = 0; i < 100 && !mostrou.length; i++) { await p.waitForTimeout(50); mostrou = await sw.evaluate(() => self.mostrou); }
  assert.deepEqual(mostrou, [{ titulo: `Pedido ${v.id} saiu para entrega`, body: 'Já está a caminho.', data: { codigo }, tag: 'pedido-' + codigo }]);
  await sw.evaluate(() => { const e = new Event('notificationclick'); e.notification = { data: self.mostrou[0].data, close() {} }; e.waitUntil = (x) => x.catch(() => {}); self.dispatchEvent(e); });
  await p.waitForFunction((c) => location.hash === '#pedido/' + c, codigo); await a.ver('Esperando o restaurante aceitar');
  // Atalho da tela de início: abre direto no pedido; o endereço da ficha leva o código
  const ficha = await p.evaluate(async () => (await fetch(document.querySelector('link[rel=manifest]').href)).json()); assert.deepEqual([ficha.start_url, ficha.display], ['/?pedido=' + codigo, 'standalone']);
  await p.goto(a.loja + ficha.start_url); await a.ver('Esperando o restaurante aceitar'); assert.deepEqual([foram.length, a.erros], [0, []]);
});

test('avisos: sem permissão, a página aberta toca e muda o título; bloqueado explica; iPhone ensina o atalho', async (t) => {
  const a = await iniciar(t), { p, contexto } = a;
  await contexto.addInitScript(() => { Object.defineProperty(Notification, 'permission', { get: () => 'denied' }); window.toques = 0; addEventListener('avisou', () => window.toques++); }); await p.reload();
  const v = await pedirNaTela(a); await a.ver('Os avisos estão bloqueados'); await a.semSobra(); assert.equal(await p.evaluate(() => window.toques), 0);
  await a.admin('POST', `/entregas/${v.id}`, { para: 'cozinha' }); await p.waitForFunction(() => window.toques === 1, null, { timeout: 12000 }); assert.match(await p.title(), /^Sua comida está sendo feita - /);
  await a.admin('POST', `/entregas/${v.id}`, { para: 'rua' }); await p.waitForFunction(() => window.toques === 2, null, { timeout: 12000 });
  const codigo = (await p.evaluate(() => location.hash)).split('/')[1];
  const outro = await contexto.browser().newContext({ viewport: { width: 390, height: 760 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' }), i = await outro.newPage(); t.after(() => outro.close());
  await i.addInitScript(() => { delete window.PushManager; }); await i.goto(`${a.loja}/#pedido/${codigo}`); await i.getByText('Receber avisos no iPhone').click(); await i.getByText('Adicionar à Tela de Início').waitFor(); if (process.env.CAPTURAS) await i.screenshot({ path: `${process.env.CAPTURAS}/online-iphone.png` });
  // No restaurante: a mensagem pronta para quem não recebe
  await a.pagina.evaluate(() => { location.hash = 'entregas'; }); const zap = a.pagina.getByRole('link', { name: 'Avisar no WhatsApp' }).first(); await zap.waitFor(); const u = new URL(await zap.getAttribute('href')); assert.equal(u.pathname, '/5551988880000'); assert.match(u.searchParams.get('text'), new RegExp(`Seu pedido ${v.numero ?? v.rotulo} saiu para entrega`));
  assert.deepEqual(a.erros, []);
});
