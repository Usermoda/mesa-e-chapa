// =====================================================================
// REDE: acha o computador principal do restaurante
// Um computador que é só terminal pergunta para cada endereço da rede (192.168.0.1, 192.168.0.2...)
// se ali tem o nosso programa. Também serve para achar de novo quando o roteador muda o endereço.
// =====================================================================
const os = require('node:os');
const { Aviso, exigir } = require('./util');
const { enderecoOnline } = require('./acesso');

const PROGRAMA = 'mesa-e-chapa'; // /api/prova responde com esta palavra

// Pergunta quem é. Devolve null se não for o nosso programa
async function quemE(endereco, espera = 1500, buscar = fetch) {
  try {
    const r = await buscar(endereco + '/api/prova', { redirect: 'manual', signal: AbortSignal.timeout(espera) }), j = r.ok && await r.json();
    if (j?.programa !== PROGRAMA) return null;
    return { endereco, id: String(j.loja_id || ''), nome: String(j.nome || ''), loja: String(j.loja || ''), configurado: j.configurado !== false };
  } catch { return null; }
}

// Os vizinhos de cada placa de rede deste computador: os 254 endereços que só mudam no último número
function vizinhos(placas = os.networkInterfaces()) {
  const meus = Object.values(placas).flat().filter((i) => i && i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.')).map((i) => i.address);
  const redes = [...new Set(meus.map((ip) => ip.replace(/\.\d+$/, '')))].sort((a, b) => Number(b.startsWith('192.168.')) - Number(a.startsWith('192.168.'))).slice(0, 4);
  return redes.flatMap((r) => Array.from({ length: 254 }, (_, i) => `${r}.${i + 1}`)).filter((ip) => !meus.includes(ip));
}

// Pergunta para todos, 60 por vez
async function procurar({ porta = 8090, ips = vizinhos(), buscar } = {}) {
  const achados = [], fila = [...ips];
  await Promise.all(Array.from({ length: 60 }, async () => { while (fila.length) { const x = await quemE(`http://${fila.shift()}:${porta}`, 1500, buscar); if (x?.configurado) achados.push(x); } }));
  return achados.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

// O que a pessoa digitou: "192.168.0.10", "http://192.168.0.10:8090/baixar" ou o endereço da internet
function lerEndereco(t, porta = 8090) {
  const x = String(t ?? '').trim().replace(/\/baixar\/?$/, ''), m = /^(?:http:\/\/)?(localhost|\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?\/?$/i.exec(x);
  if (m) { exigir(m[1] === 'localhost' || m[1].split('.').every((n) => +n <= 255), 'Endereço inválido. Exemplo: 192.168.0.10'); return `http://${m[1]}:${m[2] || porta}`; }
  try { return enderecoOnline(x); } catch { throw new Aviso('Endereço inválido. Exemplo: 192.168.0.10'); }
}

module.exports = { procurar, quemE, vizinhos, lerEndereco, PROGRAMA };
