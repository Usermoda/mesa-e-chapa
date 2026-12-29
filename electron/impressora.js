// =====================================================================
// IMPRESSORA
// Recebe o papel pronto em HTML (feito em servidor/impressao.js) e manda
// para uma impressora instalada no Windows, sem abrir nenhuma janela.
// =====================================================================
const { BrowserWindow, session } = require('electron');
const { powershell } = require('./powershell');

const LIMITE = 30_000; // desiste depois de 30 segundos

let folha = null; // janela escondida onde o papel é "desenhado"
function abrirFolha(largura) {
  const sessao = session.fromPartition('impressao'); // separada das telas e só na memória
  sessao.webRequest.onBeforeRequest((pedido, responder) => responder({ cancel: !pedido.url.startsWith('data:') })); // sem internet
  sessao.setPermissionRequestHandler((_, __, responder) => responder(false));
  folha = new BrowserWindow({ show: false, width: Math.ceil(largura / 25.4 * 96), height: 100, useContentSize: true,
    webPreferences: { session: sessao, sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false } });
  folha.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  return folha;
}

// Mede a altura do conteúdo, para gastar só o papel necessário.
// A página não roda programa nenhum, então perguntamos direto ao navegador.
async function medirAltura(paginas) {
  const d = paginas.debugger;
  d.attach('1.3');
  try {
    await d.sendCommand('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => 1)', awaitPromise: true }); // a letra do papel já carregou?
    const { root } = await d.sendCommand('DOM.getDocument');
    const { nodeId } = await d.sendCommand('DOM.querySelector', { nodeId: root.nodeId, selector: 'body' });
    return (await d.sendCommand('DOM.getBoxModel', { nodeId })).model.height; // em pixels
  } finally { d.detach(); }
}

// Tamanho da página em mícrons (1 mm = 1000). A altura nunca fica menor que a
// largura, senão alguns programas de impressora viram o papel de lado.
function tamanhoPagina(alturaPx, larguraMm) {
  const largura = larguraMm * 1000;
  return { width: largura, height: Math.max(largura, Math.ceil(alturaPx / 96 * 25_400) + 2000) };
}

async function mandar(nome, html, larguraMm) {
  const janela = abrirFolha(larguraMm), paginas = janela.webContents;
  await janela.loadURL('data:text/html;charset=utf-8;base64,' + Buffer.from(html).toString('base64'));
  const pageSize = tamanhoPagina(await medirAltura(paginas), larguraMm);
  await new Promise((ok, falhou) => {
    paginas.print({ silent: true, deviceName: nome, pageSize, margins: { marginType: 'printableArea' }, printBackground: true, color: false },
      (certo, motivo) => (certo ? ok() : falhou(new Error(`A impressora "${nome}" não aceitou o papel. Confira se ela está ligada. (${motivo})`))));
  });
}

async function listarImpressoras(janela) {
  return (await janela.webContents.getPrintersAsync()).map((i) => i.name);
}

// Cria a função "imprimir" que o servidor usa. "pegarJanela" devolve a janela principal.
function criarImpressora(pegarJanela) {
  let fila = Promise.resolve(); // garante um papel por vez

  async function imprimirAgora(nome, html, larguraMm, gaveta) {
    let relogio;
    const demorou = new Promise((_, falhou) => {
      relogio = setTimeout(() => falhou(new Error(`A impressora "${nome}" demorou demais para responder. Confira se ela está ligada.`)), LIMITE);
    });
    const trabalho = async () => {
      if (!(await listarImpressoras(pegarJanela())).includes(nome)) throw new Error(`Não achei a impressora "${nome}" neste computador. Confira o cabo e escolha a impressora de novo em Ajustes.`);
      if (!html) return abrirGaveta(nome); // sem papel: só a gaveta
      // A gaveta abre à parte: se ela falhar, o papel sai do mesmo jeito
      if (gaveta) abrirGaveta(nome).catch((e) => console.error('Gaveta não abriu:', e.message));
      await mandar(nome, html, larguraMm);
    };
    try { await Promise.race([trabalho(), demorou]); } finally {
      clearTimeout(relogio);
      if (folha && !folha.isDestroyed()) folha.destroy();
      folha = null;
    }
  }

  return (nome, html, largura, gaveta) => {
    const vez = fila.then(() => imprimirAgora(nome, html, Number(largura) === 58 ? 58 : 80, gaveta));
    fila = vez.catch(() => {}); // um erro não trava os próximos
    return vez;
  };
}

// ---------- Gaveta de dinheiro ----------
// A gaveta é ligada na impressora. Ela abre quando a impressora recebe os
// bytes 1B 70 00 19 FA "crus", sem passar pelo desenho da página. O pedaço em
// C# abaixo chama as funções do próprio Windows que fazem isso (winspool).
const COMANDO_GAVETA = `
Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
public static class Cru {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class Documento { public string Nome; public string Saida; public string Tipo; }
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool OpenPrinter(string nome, out IntPtr impressora, IntPtr padrao);
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)] static extern int StartDocPrinter(IntPtr impressora, int nivel, [In] Documento documento);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool StartPagePrinter(IntPtr impressora);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool WritePrinter(IntPtr impressora, byte[] dados, int tamanho, out int escritos);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndPagePrinter(IntPtr impressora);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndDocPrinter(IntPtr impressora);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool ClosePrinter(IntPtr impressora);
  static void Conferir(bool certo, string etapa) { if (!certo) throw new Exception(etapa + ": " + new Win32Exception(Marshal.GetLastWin32Error()).Message); }
  public static void Enviar(string nome, byte[] dados) {
    IntPtr p; int escritos;
    Conferir(OpenPrinter(nome, out p, IntPtr.Zero), "OpenPrinter");
    try {
      Conferir(StartDocPrinter(p, 1, new Documento { Nome = "Gaveta", Tipo = "RAW" }) != 0, "StartDocPrinter");
      Conferir(StartPagePrinter(p), "StartPagePrinter");
      Conferir(WritePrinter(p, dados, dados.Length, out escritos) && escritos == dados.Length, "WritePrinter");
      Conferir(EndPagePrinter(p), "EndPagePrinter");
      Conferir(EndDocPrinter(p), "EndDocPrinter");
    } finally { ClosePrinter(p); }
  }
}
'@
[Cru]::Enviar($env:IMPRESSORA_GAVETA, [byte[]](0x1B, 0x70, 0x00, 0x19, 0xFA))
`;
const abrirGaveta = (nome) => powershell(COMANDO_GAVETA, { variaveis: { IMPRESSORA_GAVETA: nome } });

module.exports = { criarImpressora, listarImpressoras, tamanhoPagina, abrirGaveta };
