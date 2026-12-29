// =====================================================================
// AVISO NO CELULAR DO CLIENTE ("Seu pedido saiu para entrega"), mesmo com a
// página fechada. Chama-se Web Push e funciona assim:
//   1. O navegador do cliente cria um endereço só dele, no correio do fabricante
//      (Google, Apple, Mozilla ou Microsoft), e duas chaves.
//   2. Nós ciframos a mensagem com essas chaves e mandamos para aquele endereço.
//   3. O correio entrega no celular. Ele não consegue ler a mensagem.
// Regras seguidas: RFC 8291 (cifrar) e RFC 8292 (provar quem está mandando).
// O endereço do celular fica guardado só até o pedido acabar.
// =====================================================================
const crypto = require('node:crypto');
const { agora } = require('./banco');
const { exigir, Aviso } = require('./util');

const b64 = (b) => Buffer.from(b).toString('base64url');

// ---------- Cifrar a mensagem (RFC 8291) ----------
// "nosso" e "sal" são sorteados a cada mensagem. Só o teste manda os dele.
function cifrar(texto, { p256dh, auth }, { nosso, sal = crypto.randomBytes(16) } = {}) {
  const ecdh = crypto.createECDH('prime256v1');
  if (nosso) ecdh.setPrivateKey(nosso); else ecdh.generateKeys();
  const deles = Buffer.from(p256dh, 'base64url'), nossa = ecdh.getPublicKey();
  const hkdf = (segredo, s, info, tam) => Buffer.from(crypto.hkdfSync('sha256', segredo, s, info, tam));
  const base = hkdf(ecdh.computeSecret(deles), Buffer.from(auth, 'base64url'), Buffer.concat([Buffer.from('WebPush: info\0'), deles, nossa]), 32);
  const c = crypto.createCipheriv('aes-128-gcm', hkdf(base, sal, 'Content-Encoding: aes128gcm\0', 16), hkdf(base, sal, 'Content-Encoding: nonce\0', 12));
  const cifrado = Buffer.concat([c.update(texto, 'utf8'), c.update(Buffer.from([2])), c.final(), c.getAuthTag()]); // o 2 marca o fim da mensagem
  const tamanho = Buffer.alloc(4); tamanho.writeUInt32BE(4096);
  return Buffer.concat([sal, tamanho, Buffer.from([nossa.length]), nossa, cifrado]);
}

// ---------- Provar que somos nós (RFC 8292) ----------
// Um bilhete assinado que vale 12 horas e só serve para um correio
function assinar(origem, contato, { publica, privada }, quando = Date.now()) {
  const p = Buffer.from(publica, 'base64url');
  const key = crypto.createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b64(p.subarray(1, 33)), y: b64(p.subarray(33, 65)), d: privada } });
  const corpo = [{ typ: 'JWT', alg: 'ES256' }, { aud: origem, exp: Math.floor(quando / 1000) + 12 * 3600, sub: contato }].map((x) => b64(JSON.stringify(x))).join('.');
  return `${corpo}.${b64(crypto.sign('sha256', Buffer.from(corpo), { key, dsaEncoding: 'ieee-p1363' }))}`;
}

// ---------- Para onde podemos mandar ----------
// O endereço vem do celular de um desconhecido. Só aceitamos os correios dos navegadores: sem isto, alguém
// poderia fazer este computador chamar outros aparelhos da rede do restaurante.
const CORREIOS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)+push\.apple\.com$/, /^([a-z0-9-]+\.)+notify\.windows\.com$/];
function conferirEndereco(d) {
  const ruim = 'Este navegador não consegue receber os avisos.';
  exigir(typeof d?.endereco === 'string' && d.endereco.length <= 1000 && URL.canParse(d.endereco), ruim);
  const u = new URL(d.endereco);
  exigir(u.protocol === 'https:' && !u.port && !u.username && !u.password && CORREIOS.some((c) => c.test(u.hostname)), ruim);
  const p = typeof d.p256dh === 'string' && /^[\w-]{87}$/.test(d.p256dh) && Buffer.from(d.p256dh, 'base64url');
  exigir(p && p.length === 65 && p[0] === 4 && typeof d.auth === 'string' && /^[\w-]{22}$/.test(d.auth), ruim);
  try { crypto.ECDH.convertKey(p, 'prime256v1'); } catch { throw new Aviso(ruim); } // ponto que não existe na curva
  return { endereco: u.href, p256dh: d.p256dh, auth: d.auth };
}

// ---------- O que o aviso diz ----------
// Nada de nome, endereço, itens ou motivo: aparece na tela bloqueada, onde qualquer um lê
const FRASES = {
  cozinha: ['aceito', 'Sua comida está sendo feita.'],
  rua: ['saiu para entrega', 'Já está a caminho.'],
  entregue: ['entregue', 'Bom apetite!'],
  cancelado: ['cancelado', 'Toque para ver o motivo.'],
};
const ACABOU = ['entregue', 'cancelado'];
const ESPERAS = [10_000, 60_000, 300_000]; // a internet caiu: tenta de novo depois de 10 s, 1 min e 5 min

// estado(vendaId) diz o número, o tipo, o código e a etapa do pedido como o cliente vê (vem de pedidos-online.js)
function criarAvisosCelular(banco, estado, { buscar = fetch, esperas = ESPERAS } = {}) {
  const { um, todos, executar } = banco;
  const relogios = new Set();

  // As chaves do restaurante nascem na primeira vez que alguém precisa delas
  function chaves() {
    const c = um('SELECT publica, privada FROM chave_avisos WHERE id = 1'); if (c) return c;
    const e = crypto.createECDH('prime256v1'); e.generateKeys();
    const nova = { publica: b64(e.getPublicKey()), privada: b64(Buffer.concat([Buffer.alloc(32), e.getPrivateKey()]).subarray(-32)) };
    executar('INSERT INTO chave_avisos (id, publica, privada) VALUES (1, ?, ?)', nova.publica, nova.privada);
    return nova;
  }

  // O cliente tocou em "Quero receber avisos"
  function pedirAvisos(vendaId, dados) {
    const s = conferirEndereco(dados), v = estado(vendaId);
    if (ACABOU.includes(v.etapa)) return { ok: false };
    const ja = um('SELECT 1 FROM avisos_celular WHERE venda_id = ? AND endereco = ?', vendaId, s.endereco);
    exigir(ja || um('SELECT COUNT(*) AS n FROM avisos_celular WHERE venda_id = ?', vendaId).n < 3, 'Este pedido já avisa em 3 aparelhos.', 429);
    executar('INSERT INTO avisos_celular (venda_id, endereco, p256dh, auth, avisado, criado_em) VALUES (?,?,?,?,?,?) ON CONFLICT (venda_id, endereco) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth',
      vendaId, s.endereco, s.p256dh, s.auth, v.etapa, agora());
    return { ok: true };
  }
  const recebe = (vendaId) => !!um('SELECT 1 FROM avisos_celular WHERE venda_id = ?', vendaId);
  const esquecer = (vendaId) => executar('DELETE FROM avisos_celular WHERE venda_id = ?', vendaId);

  // Manda uma mensagem. Devolve 'foi', 'sumiu' (o celular não quer mais) ou 'falhou' (vale tentar de novo)
  async function mandar(a, v) {
    const [titulo, texto] = v.etapa === 'entregue' && v.tipo === 'retirada' ? ['concluído', 'Bom apetite!'] : FRASES[v.etapa], c = chaves();
    const contato = banco.config().online_endereco || 'https://github.com/Usermoda/mesa-e-chapa';
    try {
      const r = await buscar(a.endereco, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000), body: cifrar(JSON.stringify({ titulo: `Pedido ${v.numero} ${titulo}`, texto, codigo: v.codigo, etapa: v.etapa }), a),
        // Os cabeçalhos vão abertos: o código do pedido, que abre a página dele, só pode ir embaralhado (sha256).
        // Topic: se o celular estiver sem internet, o aviso novo toma o lugar do antigo. TTL: passou de 1 hora, não adianta mais
        headers: { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '3600', Urgency: 'high', Topic: crypto.createHash('sha256').update(v.codigo).digest('base64url').slice(0, 32), Authorization: `vapid t=${assinar(new URL(a.endereco).origin, contato, c)}, k=${c.publica}` } });
      r.body?.cancel().catch(() => {});
      if (r.ok) return 'foi';
      if (r.status !== 404 && r.status !== 410) console.error('Aviso no celular: o correio respondeu', r.status);
      return r.status === 429 || r.status >= 500 ? 'falhou' : 'sumiu';
    } catch (e) { console.error('Aviso no celular:', e.cause?.code || e.message); return 'falhou'; }
  }

  // Avisa todos os celulares deste pedido que ainda não sabem do estado de agora
  // Um pedido de cada vez: se ele mudar de novo durante o envio, "outra" faz mandar o novo logo depois, sem repetir o mesmo aviso
  const indo = new Map(); // venda -> { outra }
  async function avisar(vendaId, tentativa = 0) {
    const ja = indo.get(vendaId); if (ja) { ja.outra = true; return; }
    const eu = { outra: false }; indo.set(vendaId, eu);
    try { await enviar(vendaId, tentativa); } finally { indo.delete(vendaId); }
    if (eu.outra && banco.db.isOpen) return avisar(vendaId);
  }
  async function enviar(vendaId, tentativa) {
    const v = estado(vendaId); if (!v || !FRASES[v.etapa]) return;
    let falhou = false;
    await Promise.all(todos('SELECT * FROM avisos_celular WHERE venda_id = ? AND avisado <> ?', vendaId, v.etapa).map(async (a) => {
      const r = await mandar(a, v); if (!banco.db.isOpen) return;
      if (r === 'foi') executar('UPDATE avisos_celular SET avisado = ? WHERE venda_id = ? AND endereco = ?', v.etapa, vendaId, a.endereco);
      else if (r === 'sumiu') executar('DELETE FROM avisos_celular WHERE venda_id = ? AND endereco = ?', vendaId, a.endereco);
      else falhou = true;
    }));
    if (!banco.db.isOpen) return;
    // Só repetimos o que ainda vale: se o pedido andou enquanto mandávamos, o aviso novo toma o lugar
    if (falhou && estado(vendaId)?.etapa === v.etapa && tentativa < esperas.length) return depois(() => avisar(vendaId, tentativa + 1), esperas[tentativa]);
    if (ACABOU.includes(estado(vendaId)?.etapa) && ACABOU.includes(v.etapa)) esquecer(vendaId); // não precisamos mais do endereço do celular
  }
  function depois(fazer, tempo) {
    const r = setTimeout(() => { relogios.delete(r); if (banco.db.isOpen) Promise.resolve(fazer()).catch((e) => console.error('Aviso no celular:', e)); }, tempo);
    r.unref(); relogios.add(r);
  }
  // O pedido mudou. Espera a gravação terminar antes de ler o estado e mandar: a venda nunca espera a internet.
  const mudou = (vendaId) => depois(() => avisar(vendaId), 0);

  return { chavePublica: () => chaves().publica, pedirAvisos, recebe, esquecer, mudou, avisar,
    faxina: () => executar("DELETE FROM avisos_celular WHERE criado_em < ?", agora(new Date(Date.now() - 864e5))),
    parar: () => { for (const r of relogios) clearTimeout(r); relogios.clear(); } };
}

module.exports = { criarAvisosCelular, cifrar, assinar, conferirEndereco };
