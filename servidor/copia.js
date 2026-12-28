// =====================================================================
// CÓPIA DE SEGURANÇA
// 1) Todo dia: uma cópia simples na pasta "copias", no próprio computador.
// 2) Se o Admin escolher uma pasta (pendrive, nuvem): uma cópia protegida
//    por senha (AES-256). Sem a senha, ninguém lê, nem nós.
// =====================================================================
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { exigir } = require('./util');
const { agora } = require('./banco');

const MARCA = Buffer.from('RESTCOP1');
const chaveDe = (senha, sal) => crypto.scryptSync(senha, sal, 32);

function proteger(origem, destino, senha) {
  const sal = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', chaveDe(senha, sal), iv);
  const corpo = Buffer.concat([c.update(fs.readFileSync(origem)), c.final()]);
  fs.writeFileSync(destino + '.tmp', Buffer.concat([MARCA, sal, iv, c.getAuthTag(), corpo]));
  fs.renameSync(destino + '.tmp', destino);
}
function abrir(arquivo, senha, destino) {
  exigir(fs.existsSync(arquivo), 'Não achei este arquivo.');
  const b = fs.readFileSync(arquivo);
  let dados = b;
  if (b.subarray(0, 8).equals(MARCA)) {
    try {
      const d = crypto.createDecipheriv('aes-256-gcm', chaveDe(senha, b.subarray(8, 24)), b.subarray(24, 36));
      d.setAuthTag(b.subarray(36, 52));
      dados = Buffer.concat([d.update(b.subarray(52)), d.final()]);
    } catch { exigir(false, 'A senha da cópia está errada ou o arquivo está com defeito.'); }
  }
  exigir(dados.subarray(0, 15).toString() === 'SQLite format 3', 'Este arquivo não é uma cópia de segurança.');
  fs.writeFileSync(destino, dados);
  const t = new DatabaseSync(destino); // confere se está inteira antes de aceitar
  const certo = t.prepare('PRAGMA integrity_check').get().integrity_check === 'ok' && t.prepare("SELECT 1 FROM sqlite_master WHERE name = 'vendas'").get();
  t.close();
  if (!certo) { fs.rmSync(destino); exigir(false, 'Esta cópia está com defeito.'); }
}

function criarCopia(banco, arquivoBanco, lerSenha) {
  const pasta = path.join(path.dirname(arquivoBanco), 'copias');
  function fazer() {
    const dia = agora().slice(0, 10);
    const local = path.join(pasta, `copia-${dia}.db`);
    banco.copiarPara(local);
    // Guarda só as 30 mais novas
    const velhas = fs.readdirSync(pasta).filter((f) => /^copia-.*\.db$/.test(f)).sort().slice(0, -30);
    for (const f of velhas) fs.rmSync(path.join(pasta, f), { force: true });
    const fora = banco.config().pasta_copia, senha = lerSenha();
    if (!fora || !senha) return { local, fora: '' };
    exigir(fs.existsSync(fora), 'A cópia local foi feita, mas não achei a pasta de fora. O pendrive está conectado?');
    const destino = path.join(fora, `restaurante-${dia}.copia`);
    proteger(local, destino, senha);
    return { local, fora: destino };
  }
  const feitaHoje = () => fs.existsSync(path.join(pasta, `copia-${agora().slice(0, 10)}.db`));
  return { fazer, feitaHoje, pasta };
}

module.exports = { criarCopia, proteger, abrir };
