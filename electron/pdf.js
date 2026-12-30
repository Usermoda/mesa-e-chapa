// =====================================================================
// PDF
// Recebe uma folha pronta em HTML (servidor/cardapio-pdf.js) e devolve o
// arquivo PDF. Usa uma janela escondida, sem internet e sem programas.
// =====================================================================
const { BrowserWindow, session } = require('electron');

const LIMITE = 60_000; // desiste depois de 1 minuto

// Roda dentro da folha: espera a letra e troca cada foto por uma JPEG pequena.
// O PDF guarda WEBP e PNG sem compactar, e o arquivo ficaria pesado demais para o WhatsApp.
const PREPARAR = `(async () => {
  await document.fonts.ready;
  for (const i of document.querySelectorAll('img.foto')) {
    try {
      await i.decode(); const c = document.createElement('canvas'), k = Math.min(1, 320 / Math.min(i.naturalWidth, i.naturalHeight));
      c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
      const d = c.getContext('2d'); d.fillStyle = '#FFF'; d.fillRect(0, 0, c.width, c.height); d.drawImage(i, 0, 0, c.width, c.height);
      i.src = c.toDataURL('image/jpeg', 0.8); await i.decode();
    } catch { i.remove(); } // foto estragada não impede o cardápio de sair
  }
})()`;

async function desenhar(html) {
  const sessao = session.fromPartition('pdf'); // separada das telas e só na memória
  sessao.webRequest.onBeforeRequest((pedido, responder) => responder({ cancel: !pedido.url.startsWith('data:') })); // sem internet
  sessao.setPermissionRequestHandler((_, __, responder) => responder(false));
  const folha = new BrowserWindow({ show: false, width: 420, height: 740, webPreferences: { session: sessao, sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false } });
  let relogio;
  const demorou = new Promise((_, falhou) => { relogio = setTimeout(() => falhou(new Error('O PDF demorou demais.')), LIMITE); });
  const trabalho = async () => {
    const paginas = folha.webContents; paginas.setWindowOpenHandler(() => ({ action: 'deny' }));
    await folha.loadURL('data:text/html;charset=utf-8;base64,' + Buffer.from(html).toString('base64'));
    paginas.debugger.attach('1.3');
    try {
      const r = await paginas.debugger.sendCommand('Runtime.evaluate', { expression: PREPARAR, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    } finally { paginas.debugger.detach(); }
    return paginas.printToPDF({ preferCSSPageSize: true, printBackground: true });
  };
  try { return await Promise.race([trabalho(), demorou]); } finally { clearTimeout(relogio); if (!folha.isDestroyed()) folha.destroy(); }
}

let fila = Promise.resolve(); // um por vez
function fazerPdf(html) { const vez = fila.then(() => desenhar(html)); fila = vez.catch(() => {}); return vez; }

module.exports = { fazerPdf, PREPARAR };
