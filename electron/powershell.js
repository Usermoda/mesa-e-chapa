// =====================================================================
// POWERSHELL
// Algumas tarefas do Windows (abrir a gaveta, liberar os celulares na rede)
// não existem no Electron. Pedimos ao PowerShell, que já vem no Windows.
//
// Segurança: nunca juntamos texto digitado por alguém ao comando. O que
// muda (nome da impressora) vai separado, em "variaveis".
// =====================================================================
const { execFile } = require('node:child_process');
const path = require('node:path');

// O PowerShell aceita o comando inteiro em base64: assim aspas não atrapalham
const codificar = (comando) => Buffer.from(comando, 'utf16le').toString('base64');

function powershell(comando, { variaveis = {}, limite = 20_000 } = {}) {
  if (process.platform !== 'win32') return Promise.reject(new Error('Só funciona no Windows.'));
  const programa = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const inicio = "$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; [Console]::OutputEncoding = [Text.Encoding]::UTF8;\n";
  return new Promise((ok, falhou) => {
    execFile(programa, ['-NoProfile', '-NonInteractive', '-EncodedCommand', codificar(inicio + comando)],
      { env: { ...process.env, ...variaveis }, timeout: limite, windowsHide: true },
      (erro, saida, saidaErro) => (erro ? falhou(Object.assign(new Error(saidaErro || erro.message), { codigo: erro.code })) : ok(saida.trim())));
  });
}

module.exports = { powershell, codificar };
