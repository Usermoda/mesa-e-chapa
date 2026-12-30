// Guarda as páginas do cardápio no celular do cliente. Sempre tenta a versão do restaurante primeiro;
// só usa a guardada quando o computador de lá não responde.
const CAIXA = 'cardapio-1';
const PAGINA = ['/', '/base.js', '/formatos.js', '/base.css', '/icones.js', '/comida.js', '/lib/preact.js', '/lib/figtree.woff2', '/publico/estilo.css', '/publico/app.js', '/publico/base.js', '/publico/lugar.js', '/publico/cardapio.js', '/publico/pedido.js', '/publico/acompanhar.js', '/publico/avisos.js'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CAIXA).then((c) => c.addAll(PAGINA)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((k) => k !== CAIXA).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const caminho = new URL(e.request.url).pathname;
  if (e.request.method !== 'GET' || !PAGINA.includes(caminho)) return; // pedidos e preços nunca vêm do guardado
  e.respondWith((async () => {
    const caixa = await caches.open(CAIXA);
    try {
      const r = await fetch(e.request);
      if (r.ok) { e.waitUntil(caixa.put(caminho, r.clone())); return r; }
      return (r.status >= 500 && await caixa.match(caminho)) || r;
    } catch { return (await caixa.match(caminho)) || Response.error(); }
  })());
});

// ---------- Avisos do pedido ----------
// Chegou um aviso do restaurante (servidor/avisos-celular.js). Funciona com a página fechada.
// Sempre mostramos algo: o iPhone tira a permissão de quem recebe um aviso e não mostra.
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch { /* aviso sem texto */ }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Seu pedido mudou', { body: d.texto || 'Toque para ver.', tag: 'pedido-' + (d.codigo || ''), renotify: true, // o novo toma o lugar do anterior, e toca de novo
    icon: '/icone.png', lang: 'pt-BR', data: { codigo: d.codigo || '' } }));
});
// Tocou no aviso: abre o pedido, na página que já estava aberta ou numa nova
self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const tela = 'pedido/' + e.notification.data.codigo;
  e.waitUntil((async () => {
    const aberta = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0];
    if (!aberta) return self.clients.openWindow('/#' + tela);
    aberta.postMessage({ abrir: tela }); return aberta.focus();
  })());
});
