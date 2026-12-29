// Guarda as páginas do cardápio no celular do cliente. Sempre tenta a versão do restaurante primeiro;
// só usa a guardada quando o computador de lá não responde.
const CAIXA = 'cardapio-1';
const PAGINA = ['/', '/base.js', '/formatos.js', '/base.css', '/icones.js', '/comida.js', '/lib/preact.js', '/lib/figtree.woff2', '/publico/estilo.css', '/publico/app.js', '/publico/base.js', '/publico/cardapio.js', '/publico/pedido.js', '/publico/acompanhar.js'];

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
