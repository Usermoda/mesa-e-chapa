// Avisos no celular do cliente: cifra, assinatura, para onde pode mandar, tentativas e o que fica guardado
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { cifrar, assinar, conferirEndereco } = require('../servidor/avisos-celular');
const { criarServidor } = require('../servidor/servidor');

const b = (t) => Buffer.from(t, 'base64url');
// Um celular inventado, que sabe abrir o que recebe (o caminho contrário de "cifrar")
function celular(nome = 'a') {
  const ecdh = crypto.createECDH('prime256v1'), auth = crypto.randomBytes(16); ecdh.generateKeys();
  const hkdf = (s, sal, info, n) => Buffer.from(crypto.hkdfSync('sha256', s, sal, info, n));
  return { dados: { endereco: `https://fcm.googleapis.com/fcm/send/${nome}`, p256dh: ecdh.getPublicKey('base64url'), auth: auth.toString('base64url') },
    abrir: (corpo) => {
      const sal = corpo.subarray(0, 16), deles = corpo.subarray(21, 21 + corpo[20]), resto = corpo.subarray(21 + corpo[20]);
      const base = hkdf(ecdh.computeSecret(deles), auth, Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), deles]), 32);
      const d = crypto.createDecipheriv('aes-128-gcm', hkdf(base, sal, 'Content-Encoding: aes128gcm\0', 16), hkdf(base, sal, 'Content-Encoding: nonce\0', 12)); d.setAuthTag(resto.subarray(-16));
      const t = Buffer.concat([d.update(resto.subarray(0, -16)), d.final()]); assert.equal(t.at(-1), 2); return JSON.parse(t.subarray(0, -1));
    } };
}

test('cifra: igual ao exemplo publicado na RFC 8291', () => {
  const r = cifrar('When I grow up, I want to be a watermelon', { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' },
    { nosso: b('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'), sal: b('DGv6ra1nlYgDCS1FRnbzlw') });
  assert.equal(r.toString('base64url'), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

test('assinatura: confere com a chave pública e vale 12 horas', () => {
  const e = crypto.createECDH('prime256v1'); e.generateKeys(); const publica = e.getPublicKey(), agora = Date.now();
  const [h, c, s] = assinar('https://web.push.apple.com', 'https://loja.com.br', { publica: publica.toString('base64url'), privada: b(e.getPrivateKey('base64url')).toString('base64url') }, agora).split('.');
  const key = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: publica.subarray(1, 33).toString('base64url'), y: publica.subarray(33).toString('base64url') } });
  assert.ok(crypto.verify('sha256', Buffer.from(`${h}.${c}`), { key, dsaEncoding: 'ieee-p1363' }, b(s)));
  assert.deepEqual(JSON.parse(b(c)), { aud: 'https://web.push.apple.com', exp: Math.floor(agora / 1000) + 43200, sub: 'https://loja.com.br' });
});

test('endereço: só os correios dos navegadores, nunca outro lugar da rede', () => {
  const { dados } = celular(), com = (endereco) => () => conferirEndereco({ ...dados, endereco });
  for (const certo of ['https://fcm.googleapis.com/fcm/send/x', 'https://web.push.apple.com/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-bl2p.notify.windows.com/w/?token=x']) assert.equal(com(certo)().endereco, certo);
  for (const ruim of ['http://fcm.googleapis.com/x', 'https://192.168.0.1/x', 'https://localhost/x', 'https://fcm.googleapis.com:8443/x', 'https://a@fcm.googleapis.com/x', 'https://fcm.googleapis.com.site.com/x', 'https://push.apple.com.site.com/', 'https://site.com/fcm.googleapis.com', 'file:///x', '', null, 5, 'https://fcm.googleapis.com/' + 'x'.repeat(1000)]) assert.throws(com(ruim), /não consegue receber/, String(ruim).slice(0, 50));
  for (const muda of [{ p256dh: 'x' }, { auth: 'x' }, { p256dh: 'B' + 'A'.repeat(86) }, { p256dh: null }]) assert.throws(() => conferirEndereco({ ...dados, ...muda }), /não consegue receber/);
});

// Um restaurante com um pedido feito, e um correio falso que guarda o que recebe
async function montar(responder = () => 201) {
  const chegou = [], s = criarServidor({ arquivoBanco: ':memory:', porta: 0, sistema: { avisosCelular: { esperas: [20, 20], buscar: async (url, o) => {
    chegou.push({ url, ...o }); const r = await responder(chegou.length, url); if (r instanceof Error) throw r; return new Response(null, { status: r }); } } } });
  const porta = await s.ouvir(), dono = { cookie: '' };
  const chamar = (p, quem = {}) => async (rota, corpo, esperado = 200) => { const r = await fetch(`http://localhost:${p}/api${rota}`, { method: corpo ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', cookie: quem.cookie || '' }, body: corpo && JSON.stringify(corpo) }); if (r.headers.get('set-cookie')) quem.cookie = r.headers.get('set-cookie').split(';')[0]; const j = await r.json(); assert.equal(r.status, esperado, `${rota}: ${JSON.stringify(j)}`); return j; };
  const admin = chamar(porta, dono), cliente = chamar(s.publico.porta());
  const { provisorias } = await admin('/instalar', { nome_restaurante: 'Lancheria Exemplo', origem_rua: 'Rua de Exemplo', origem_numero: '1', origem_bairro: 'Centro', qtd_mesas: 5, senha: 'panela azul 11', impressora_caixa: 'Caixa', impressora_cozinha: 'Cozinha', exemplo: true }); assert.ok(provisorias);
  s.impressao.definirImpressora(async () => {});
  await admin('/ajustes', { online_horarios: JSON.stringify(Array.from({ length: 7 }, () => [['00:00', '00:00']])), online_ligado: '1' }); s.banco.salvarConfig({ online_endereco: 'https://cardapio.exemplo.com.br' });
  const loja = await cliente('/loja'), x = loja.produtos.find((p) => p.nome === 'X-Burger'), bairro = loja.bairros[0]; let n = 0;
  const pedir = (tipo = 'entrega') => cliente('/pedidos', { chave: `teste-avisos-0000${++n}`, tipo, nome: 'Cliente Inventado', telefone: `5198888000${n}`, endereco: tipo === 'entrega' ? { rua: 'Rua Inventada', numero: '25', bairro_id: bairro.id, complemento: '', referencia: '' } : null, forma_id: loja.formas[0].id, troco_para: 0, recado: 'Segredo', itens: [{ produto_id: x.id, qtd: 1, opcoes: [], obs: '' }], total: x.preco + (tipo === 'entrega' ? bairro.taxa : 0) });
  const guardados = () => s.banco.todos('SELECT * FROM avisos_celular'), espera = (ms = 90) => new Promise((ok) => setTimeout(ok, ms));
  return { s, admin, cliente, loja, pedir, chegou, guardados, espera };
}

test('pedido: avisa cada mudança uma vez, sem dados da pessoa, e esquece o celular no fim', async () => {
  const m = await montar(), cel = celular(), p = await m.pedir(), ler = (i) => cel.abrir(m.chegou[i].body);
  assert.deepEqual(await m.cliente(`/pedidos/${p.codigo}/avisar`, cel.dados), { ok: true }); await m.cliente(`/pedidos/${p.codigo}/avisar`, cel.dados); // tocou duas vezes
  assert.equal(m.guardados().length, 1); assert.equal((await m.admin('/entregas'))[0].online.avisos, true);
  await m.admin(`/entregas/${p.numero}`, { para: 'cozinha' }); await m.espera(); assert.equal(m.chegou.length, 1);
  assert.deepEqual(ler(0), { titulo: `Pedido ${p.numero} aceito`, texto: 'Sua comida está sendo feita.', codigo: p.codigo, etapa: 'cozinha' });
  const { url, headers, redirect } = m.chegou[0]; assert.equal(url, cel.dados.endereco); assert.deepEqual([headers.TTL, headers.Urgency, headers['Content-Encoding'], redirect], ['3600', 'high', 'aes128gcm', 'error']); assert.match(headers.Topic, /^[\w-]{1,32}$/); assert.match(headers.Authorization, new RegExp(`^vapid t=.+, k=${m.loja.avisos}$`));
  assert.ok(!JSON.stringify(headers).includes(p.codigo)); // o correio não pode receber o código que abre o pedido
  // O motoboy leva e entrega; o dinheiro ainda não chegou no caixa
  const moto = await m.admin('/usuarios', { nome: 'Moto', papel: 'motoboy' }); assert.ok(moto.usuario);
  await m.admin(`/entregas/${p.numero}`, { para: 'rua' }); await m.espera(); assert.equal(ler(1).titulo, `Pedido ${p.numero} saiu para entrega`);
  const quem = m.s.banco.um("SELECT id FROM funcionarios WHERE papel = 'motoboy' ORDER BY id DESC").id; m.s.banco.executar("INSERT INTO entregas_motoboy (venda_id, funcionario_id, saiu_em, resultado, resultado_em) VALUES (?, ?, '2026-01-01 10:00:00', 'entregue', '2026-01-01 10:20:00')", p.numero, quem);
  m.s.online.avisos.mudou(p.numero); m.s.online.avisos.mudou(p.numero); await m.espera(); // dois sinais juntos: um aviso só
  assert.equal(m.chegou.length, 3); assert.deepEqual([ler(2).titulo, ler(2).texto], [`Pedido ${p.numero} entregue`, 'Bom apetite!']);
  assert.equal(m.guardados().length, 0); assert.deepEqual(await m.cliente(`/pedidos/${p.codigo}/avisar`, cel.dados), { ok: false }); // já acabou
  assert.equal(new Set(m.chegou.map((c) => c.headers.Topic)).size, 1); // o aviso novo toma o lugar do antigo
  for (const c of m.chegou) assert.doesNotMatch(JSON.stringify(cel.abrir(c.body)), /Inventad|8888|Segredo|Burger/);
  await m.s.fechar();
});

test('recusado avisa sem dizer o motivo; quem desistiu sozinho não recebe; retirada tem o texto dela', async () => {
  const m = await montar(), cel = celular(), um = await m.pedir(), dois = await m.pedir('retirada');
  await m.cliente(`/pedidos/${um.codigo}/avisar`, cel.dados); await m.admin(`/entregas/${um.numero}/recusar`, { motivo: 'Acabou um dos itens' }); await m.espera();
  assert.deepEqual([cel.abrir(m.chegou[0].body).titulo, cel.abrir(m.chegou[0].body).texto], [`Pedido ${um.numero} cancelado`, 'Toque para ver o motivo.']); assert.equal(m.guardados().length, 0);
  await m.cliente(`/pedidos/${dois.codigo}/avisar`, cel.dados); await m.cliente(`/pedidos/${dois.codigo}/desistir`, {}); await m.espera(); assert.equal(m.chegou.length, 1); assert.equal(m.guardados().length, 0);
  const tres = await m.pedir('retirada'); await m.admin(`/entregas/${tres.numero}`, { para: 'cozinha' });
  assert.match((await m.admin('/entregas')).find((v) => v.id === tres.numero).online.mensagem, new RegExp(`Lancheria Exemplo. Seu pedido ${tres.numero} está pronto. Já pode vir buscar!\nAcompanhe: https://cardapio.exemplo.com.br/#pedido/${tres.codigo}`));
  await m.s.fechar();
});

test('correio com problema: tenta de novo, desiste, esquece quem saiu, e o pedido nunca espera', async (t) => {
  t.mock.method(console, 'error', () => {});
  const plano = { a: [new Error('sem internet'), 503, 201], b: [410], c: [500, 500, 500, 500] }, vez = {};
  const m = await montar((_, url) => { const k = url.at(-1); return plano[k][vez[k] = (vez[k] ?? -1) + 1]; }), p = await m.pedir();
  for (const k of 'abc') await m.cliente(`/pedidos/${p.codigo}/avisar`, celular(k).dados);
  await m.cliente(`/pedidos/${p.codigo}/avisar`, celular('d').dados, 429); // no máximo 3 aparelhos
  await m.cliente(`/pedidos/${p.codigo}/avisar`, { ...celular().dados, endereco: 'https://192.168.0.1/x' }, 400); await m.cliente(`/pedidos/${'A'.repeat(22)}/avisar`, celular().dados, 404);
  await m.admin(`/entregas/${p.numero}`, { para: 'cozinha' }); await m.espera(200);
  assert.deepEqual(vez, { a: 2, b: 0, c: 2 }); // "a" chegou na terceira, "b" saiu e "c" parou depois das tentativas
  assert.deepEqual(m.guardados().map((g) => [g.endereco.at(-1), g.avisado]), [['a', 'cozinha'], ['c', 'novo']]);
  assert.equal(JSON.stringify(await m.admin('/ajustes')).includes(m.s.banco.um('SELECT privada FROM chave_avisos').privada), false); // a chave secreta não sai
  await m.s.fechar();
});
