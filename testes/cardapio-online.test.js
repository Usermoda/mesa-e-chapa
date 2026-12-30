// Cardápio online: as regras do pedido e a separação entre a página do cliente e o sistema do restaurante
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { criarServidor } = require('../servidor/servidor');
const { lerSemana, conferirSemana, situacao, resumo } = require('../servidor/horarios');
const { codigoReserva } = require('../servidor/pedidos-online');

const SEMPRE = JSON.stringify(Array.from({ length: 7 }, () => [['00:00', '00:00']])); // aberto o dia inteiro
let n = 0; const chave = () => `teste-online-${String(++n).padStart(5, '0')}`;

async function montar({ ajustes = {}, sistema = {} } = {}) {
  const papeis = [], s = criarServidor({ arquivoBanco: ':memory:', porta: 0, sistema });
  s.impressao.definirImpressora(async (imp, html) => { papeis.push({ imp, html: html.replace(/<style>[\s\S]*?<\/style>/, '') }); });
  const porta = await s.ouvir(), portaCliente = s.publico.porta();
  // Cada "pessoa" guarda o próprio cookie, como um navegador
  const pessoa = (p, extra = {}) => { let cookie = ''; const f = async (metodo, rota, corpo, esperado = 200) => {
    const r = await fetch(`http://localhost:${p}/api${rota}`, { method: metodo, headers: { ...(metodo === 'POST' ? { 'Content-Type': 'application/json' } : {}), cookie, ...extra }, body: metodo === 'POST' ? JSON.stringify(corpo || {}) : undefined });
    const c = r.headers.get('set-cookie'); if (c) { cookie = c.split(';')[0]; f.set = c; } const j = await r.json(); assert.equal(r.status, esperado, `${metodo} ${rota}: ${JSON.stringify(j)}`); return j; }; return f; };
  const admin = pessoa(porta), celular = (extra) => pessoa(portaCliente, extra);
  const { provisorias } = await admin('POST', '/instalar', { nome_restaurante: 'Lancheria Exemplo', qtd_mesas: 5, origem_rua: 'Rua do Centro', origem_numero: '10', senha: 'panela azul 11', impressora_caixa: 'Caixa', impressora_cozinha: 'Cozinha', exemplo: true });
  await admin('POST', '/ajustes', { online_horarios: SEMPRE, online_ligado: '1', ...ajustes });
  const vendedor = pessoa(porta); await vendedor('POST', '/entrar', { usuario: provisorias[0].usuario, senha: provisorias[0].senha }); await vendedor('POST', '/minha-senha', { senha: 'panela azul 22' });
  const loja = await celular()('GET', '/loja'), prod = (nome) => loja.produtos.find((p) => p.nome === nome), op = (nome) => loja.opcoes.find((o) => o.nome === nome);
  const pedido = (muda = {}) => ({ chave: chave(), tipo: 'entrega', nome: 'Cliente Exemplo', telefone: '(51) 90000-0000', endereco: { rua: 'Rua de Exemplo', numero: '100', bairro_id: loja.bairros.find((b) => b.nome === 'Centro').id, complemento: '', referencia: 'Casa azul' },
    forma_id: loja.formas[0].id, troco_para: 0, recado: '', itens: [{ produto_id: prod('X-Burger').id, qtd: 1, opcoes: [], obs: '' }], total: 3300, ...muda });
  const espera = () => new Promise((r) => setTimeout(r, 40));
  return { s, porta, portaCliente, papeis, admin, vendedor, celular, pessoa, loja, prod, op, pedido, espera };
}

test('horário: meio-dia e noite, depois da meia-noite, próximo dia e resumo', () => {
  const semana = lerSemana(conferirSemana(JSON.stringify([[], [], [['18:00', '23:00']], [['18:00', '23:00']], [['18:00', '23:00']], [['11:00', '14:00'], ['18:00', '00:30']], [['18:00', '02:00']]])));
  const em = (dia, hora) => situacao(semana, new Date(`2026-12-${dia}T${hora}:00`)); // 27/12/2026 é domingo
  assert.deepEqual([em(29, '18:00').aberto, em(29, '18:00').fecha], [true, '23:00']); // terça
  assert.equal(em(29, '23:00').abre, 'amanhã às 18:00');
  assert.equal(em(28, '12:00').abre, 'amanhã às 18:00'); assert.equal(em(27, '12:00').abre, 'terça às 18:00');
  assert.equal(em(27, '01:59').aberto, true); assert.equal(em(27, '02:00').aberto, false); // sábado até as 2 da manhã de domingo
  assert.equal(em(25, '15:00').abre, 'hoje às 18:00'); assert.equal(em(26, '00:29').fecha, '00:30');
  assert.deepEqual(resumo(semana).map((x) => `${x.dias}: ${x.horas}`), ['Segunda: Fechado', 'Terça a quinta: 18:00 às 23:00', 'Sexta: 11:00 às 14:00 e 18:00 às 00:30', 'Sábado: 18:00 às 02:00', 'Domingo: Fechado']);
  assert.equal(situacao(lerSemana('')).aberto, false); assert.equal(situacao(lerSemana(SEMPRE)).aberto, true);
  for (const ruim of ['x', '[]', '[[["25:00","26:00"]],[],[],[],[],[],[]]', '[[["18:00","23:00"],["11:00","14:00"]],[],[],[],[],[],[]]']) assert.throws(() => conferirSemana(ruim));
});

test('pedido: chega sem imprimir, é aceito, vira cadastro, anda e o cliente acompanha', async () => {
  const m = await montar(), eu = m.celular();
  const p = m.pedido({ recado: 'Sem pressa', troco_para: 5000, total: 2 * 3300 + 700 + 500, itens: [{ produto_id: m.prod('X-Burger').id, qtd: 2, opcoes: [m.op('Bacon extra').id, m.op('Sem cebola').id], obs: 'cortar\nao meio' }, { produto_id: m.prod('Refrigerante lata').id, qtd: 1 }] });
  await eu('POST', '/pedidos', { ...p, troco_para: 100 }, 400); // troco menor que o total
  const { codigo, numero, etapa, total } = await eu('POST', '/pedidos', { ...p, troco_para: 10000 });
  assert.deepEqual([etapa, total], ['novo', 7800]); assert.match(eu.set, /HttpOnly; SameSite=Lax/); assert.doesNotMatch(eu.set, /Secure/);
  assert.equal((await eu('POST', '/pedidos', { ...p, troco_para: 10000 })).numero, numero); // a internet repetiu o envio
  await m.espera(); assert.equal(m.papeis.length, 0);
  assert.deepEqual(await m.admin('GET', '/clientes?q='), []); // ninguém aceitou: não vira cadastro

  let [v] = await m.vendedor('GET', '/entregas');
  assert.deepEqual([v.origem, v.cliente.nome, v.cliente.telefone, v.online.primeiro, v.online.cadastro], ['online', 'Cliente Exemplo', '51900000000', true, '']);
  assert.match(v.endereco, /Rua de Exemplo, 100 - Centro - Ref.: Casa azul/); assert.deepEqual(v.itens[0].detalhes.split(', ').sort(), ['Bacon extra', 'Sem cebola', 'cortar ao meio']);
  await m.vendedor('POST', `/entregas/${numero}`, { para: 'cozinha' }); await m.espera();
  assert.equal(m.papeis.length, 2); assert.match(m.papeis[0].html, /Cardápio online/); assert.match(m.papeis[1].html, /COBRAR R\$ 78,00/);
  const [c] = await m.admin('GET', '/clientes?q=exemplo'); assert.equal(c.endereco, 'Rua de Exemplo, 100 - Centro');
  let a = await eu('GET', '/pedidos/' + codigo);
  assert.equal(a.etapa, 'cozinha'); assert.match(a.previsao, /^\d\d:\d\d e \d\d:\d\d$/);
  await eu('POST', `/pedidos/${codigo}/desistir`, {}, 409); // já aceito
  await m.vendedor('POST', `/entregas/${numero}`, { para: 'rua' }); assert.equal((await eu('GET', '/pedidos/' + codigo)).etapa, 'rua');
  await m.vendedor('POST', '/caixa/abrir', { valor: 0 }); await m.vendedor('POST', `/vendas/${numero}/pagar`, { chave: chave(), forma_id: m.loja.formas[0].id, recebido: 10000 });
  await m.vendedor('POST', `/entregas/${numero}`, { para: 'entregue' });
  a = await eu('GET', '/pedidos/' + codigo); assert.equal(a.etapa, 'entregue'); assert.match(a.horas.entregue, /^\d\d:\d\d$/);
  const hoje = new Date(), dia = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
  assert.equal((await m.admin('GET', `/relatorio?de=${dia}&ate=${dia}`)).tipos[0].nome, 'Cardápio online');
  // O segundo pedido usa o mesmo cadastro e o mesmo endereço
  const dois = await eu('POST', '/pedidos', m.pedido({ nome: 'Outro Nome' })); [v] = await m.vendedor('GET', '/entregas');
  assert.deepEqual([v.online.primeiro, v.online.cadastro], [false, 'Cliente Exemplo']);
  await m.vendedor('POST', `/entregas/${dois.numero}`, { para: 'cozinha' });
  assert.equal((await m.admin('GET', '/clientes/' + c.id)).enderecos.length, 1);
  await m.s.fechar();
});

test('o que não pode: preço antigo, produto escondido ou em falta, pedido mínimo, dados errados', async () => {
  const m = await montar({ ajustes: { online_minimo: '2800', online_buscar: '0' } }), eu = m.celular();
  const nao = async (muda, status, aviso) => assert.match((await eu('POST', '/pedidos', m.pedido(muda), status)).erro, aviso);
  await nao({ total: 100 }, 409, /O total agora é R\$ 33,00/); // 28,00 + 5,00 de entrega
  assert.equal(m.s.banco.um('SELECT COUNT(*) AS n FROM vendas').n, 0); // e nada ficou gravado
  await nao({ itens: [] }, 400, /pelo menos um item/); await nao({ itens: [{ produto_id: m.prod('Pudim').id, qtd: 1 }], total: 1900 }, 400, /mínimo para entrega é R\$ 28,00/);
  await nao({ itens: [{ produto_id: m.prod('X-Burger').id, qtd: -1 }] }, 400, /quantidade/); await nao({ itens: [{ produto_id: m.prod('X-Burger').id, qtd: 999 }] }, 400, /quantidade/); await nao({ itens: [null] }, 400, /Item/);
  await nao({ telefone: '9000-0000' }, 400, /DDD/); await nao({ nome: ' \n ' }, 400, /Seu nome/); await nao({ endereco: null }, 400, /bairro/); await nao({ tipo: 'retirada' }, 400, /receber/); await nao({ tipo: 'mesa' }, 400, /receber/); await nao({ forma_id: 99 }, 400, /pagar/); await nao({ chave: 'x' }, 400, /identificação/);
  await m.admin('POST', '/cadastro/produtos/' + m.prod('X-Burger').id, { online: false, descricao: 'Pão e carne' }); await nao({}, 409, /acabou ou saiu/);
  assert.ok(!(await eu('GET', '/loja')).produtos.some((p) => p.nome === 'X-Burger'));
  await m.admin('POST', '/cadastro/produtos/' + m.prod('X-Burger').id, { online: true, controla_estoque: true }); await nao({}, 409, /acabou/); // estoque zero
  await m.admin('POST', '/cadastro/produtos/' + m.prod('X-Burger').id, { controla_estoque: false, disponivel: false }); await nao({}, 409, /acabou/);
  await m.admin('POST', '/cadastro/produtos/' + m.prod('X-Burger').id, { disponivel: true });
  const l = await eu('GET', '/loja'); assert.equal(l.produtos.find((p) => p.nome === 'X-Burger').descricao, 'Pão e carne'); assert.doesNotMatch(JSON.stringify(l), /estoque|codigo|ncm|hash/);
  await eu('POST', '/pedidos', m.pedido()); await m.s.fechar();
});

test('fechado, pausado, desligado; pausa acaba sozinha e o horário é obrigatório', async () => {
  const m = await montar(), eu = m.celular();
  await m.vendedor('POST', '/cardapio-online/pausar', { pausar: true });
  assert.deepEqual([(await eu('GET', '/loja')).aberto, (await eu('GET', '/loja')).pausado], [false, true]); assert.match((await eu('POST', '/pedidos', m.pedido(), 409)).erro, /por enquanto/);
  assert.ok(m.s.banco.config().online_pausa); m.s.banco.salvarConfig({ online_pausa: '2020-01-01 00:00:00' }); assert.equal((await eu('GET', '/loja')).aberto, true);
  await m.admin('POST', '/ajustes', { usa_delivery: '0' }); assert.equal((await eu('GET', '/loja')).aberto, false); await m.admin('POST', '/ajustes', { usa_delivery: '1' });
  assert.match((await m.admin('POST', '/ajustes', { online_horarios: '[[],[],[],[],[],[],[]]', online_ligado: '1' }, 400)).erro, /horário/);
  await m.admin('POST', '/ajustes', { online_ligado: '0' }); assert.match((await eu('POST', '/pedidos', m.pedido(), 409)).erro, /fechado/);
  assert.match((await m.admin('POST', '/ajustes', { online_prazo: 'logo' }, 400)).erro, /40 a 60/); await m.admin('POST', '/ajustes', { online_prazo: '30-45', online_whatsapp: '+55 (51) 90000-0000' });
  assert.deepEqual([m.s.banco.config().online_prazo, m.s.banco.config().online_whatsapp], ['30 a 45', '51900000000']);
  await m.s.fechar();
});

test('recusar: o cliente vê o motivo, a cozinha não recebe nada e o estoque volta', async () => {
  const m = await montar(), eu = m.celular(), id = m.prod('X-Burger').id;
  await m.admin('POST', '/cadastro/produtos/' + id, { controla_estoque: true }); await m.admin('POST', '/estoque/' + id, { chave: chave(), tipo: 'entrada', qtd: 5 });
  const a = await eu('POST', '/pedidos', m.pedido()), b = await eu('POST', '/pedidos', m.pedido());
  await m.vendedor('POST', `/entregas/${a.numero}/recusar`, { motivo: '' }, 400); await m.vendedor('POST', `/entregas/${a.numero}/recusar`, { motivo: 'Acabou o gás' });
  await m.vendedor('POST', `/entregas/${a.numero}/recusar`, { motivo: 'de novo' }, 409); await m.vendedor('POST', `/entregas/${a.numero}`, { para: 'cozinha' }, 409);
  const visto = await eu('GET', '/pedidos/' + a.codigo); assert.deepEqual([visto.etapa, visto.motivo], ['cancelado', 'Acabou o gás']);
  assert.equal((await eu('POST', `/pedidos/${b.codigo}/desistir`)).etapa, 'cancelado');
  await m.espera(); assert.equal(m.papeis.length, 0); assert.equal(m.s.banco.um('SELECT estoque FROM produtos WHERE id = ?', id).estoque, 5);
  assert.deepEqual(m.s.banco.todos("SELECT 1 FROM pedidos_online WHERE endereco <> ''"), []);
  // Uma semana depois, os dados de quem foi recusado somem
  m.s.banco.executar("UPDATE vendas SET encerrada_em = '2020-01-01 00:00:00'"); m.s.online.faxina();
  assert.deepEqual({ ...m.s.banco.um('SELECT cliente_nome, cliente_telefone, endereco FROM vendas WHERE id = ?', a.numero) }, { cliente_nome: '', cliente_telefone: '', endereco: '' });
  await m.s.fechar();
});

test('motoboy finaliza: para o cliente já é entregue, antes de o caixa receber; sem conexão, vale a hora da entrega', async () => {
  const m = await montar(), eu = m.celular(), moto = m.pessoa(m.porta);
  const { usuario, senha } = await m.admin('POST', '/usuarios', { nome: 'Moto Teste', papel: 'motoboy' });
  await moto('POST', '/entrar', { usuario, senha }); await moto('POST', '/minha-senha', { senha: 'panela azul 33' });
  const { codigo, numero } = await eu('POST', '/pedidos', m.pedido()), ver = () => eu('GET', '/pedidos/' + codigo);
  await m.vendedor('POST', `/entregas/${numero}`, { para: 'cozinha' }); m.s.banco.executar("UPDATE vendas SET aberta_em = datetime('now', 'localtime', '-1 hour')");
  // Saiu, foi e entregou sem internet. Tudo chega junto, 20 minutos depois.
  const ha = (min) => m.s.banco.um("SELECT datetime('now', 'localtime', ?) AS h", `-${min} minutes`).h, em = ha(20);
  await moto('POST', '/motoboy/sair', { pedidos: [numero], em: ha(30), enviado_em: ha(0) }); assert.equal((await ver()).etapa, 'rua');
  await moto('POST', `/motoboy/${numero}`, { resultado: 'chegou', em: ha(21), enviado_em: ha(0) }); assert.equal((await ver()).etapa, 'rua');
  await moto('POST', `/motoboy/${numero}`, { resultado: 'entregue', em, enviado_em: ha(0) });
  let a = await ver(); assert.equal(a.etapa, 'entregue'); assert.ok(Math.abs(new Date('2026-01-01T' + a.horas.entregue) - new Date('2026-01-01T' + em.slice(11, 16))) <= 60000 || em.slice(11, 13) === '23');
  assert.ok(a.falta > 0); assert.equal((await m.vendedor('GET', '/entregas'))[0].entrega_status, 'rua'); // no caixa ele ainda espera o dinheiro
  assert.match((await eu('POST', '/esquecer', {}, 409)).erro, /ainda está fechando a conta/);
  const hora = a.horas.entregue; await m.vendedor('POST', '/caixa/abrir', { valor: 0 }); await m.vendedor('POST', `/vendas/${numero}/pagar`, { chave: chave(), forma_id: m.loja.formas[0].id, recebido: 10000 });
  a = await ver(); assert.deepEqual([a.etapa, a.horas.entregue, a.falta], ['entregue', hora, 0]); // o acerto no caixa não muda a hora
  await m.s.fechar();
});

test('aceitar sozinho manda direto para a cozinha; retirada não cobra taxa', async () => {
  const m = await montar({ ajustes: { online_aceitar: '1' } }), eu = m.celular();
  const a = await eu('POST', '/pedidos', m.pedido({ tipo: 'retirada', endereco: null, total: 2800 }));
  assert.deepEqual([a.etapa, a.taxa, a.tipo], ['cozinha', 0, 'retirada']); await m.espera(); assert.equal(m.papeis.length, 2);
  assert.match(m.papeis[1].html, /Retirada 1/); assert.doesNotMatch(m.papeis[0].html, /Admin/); await m.s.fechar();
});

test('limites: dois pedidos esperando por celular e por telefone, e muitos pedidos da mesma internet', async () => {
  const m = await montar(), eu = m.celular();
  await eu('POST', '/pedidos', m.pedido()); await eu('POST', '/pedidos', m.pedido());
  await eu('POST', '/pedidos', m.pedido({ telefone: '51911111111' }), 429); // mesmo celular
  await m.celular()('POST', '/pedidos', m.pedido(), 429);                   // outro celular, mesmo telefone
  m.s.banco.salvarConfig({ online_endereco: 'https://cardapio.exemplo.com.br' });
  for (let i = 0; i < 20; i++) await m.celular({ 'cf-connecting-ip': '203.0.113.9' })('POST', '/pedidos', m.pedido({ telefone: '519222222' + String(10 + i) }));
  await m.celular({ 'cf-connecting-ip': '203.0.113.9' })('POST', '/pedidos', m.pedido({ telefone: '51933333333' }), 429);
  await m.celular({ 'cf-connecting-ip': '203.0.113.10' })('POST', '/pedidos', m.pedido({ telefone: '51933333333' }));
  await m.s.fechar();
});

test('separação: na porta do cliente não existe caixa, ajustes, login nem arquivo de fora da lista', async () => {
  const m = await montar();
  // Pedido cru, sem o navegador arrumar o endereço antes
  const cru = (caminho, { metodo = 'GET', cab = {}, corpo } = {}) => new Promise((ok, falhou) => { const r = http.request({ host: '127.0.0.1', port: m.portaCliente, path: caminho, method: metodo, headers: cab }, (x) => { let t = ''; x.on('data', (d) => { t += d; }); x.on('end', () => ok({ status: x.statusCode, texto: t, cab: x.headers })); }); r.on('error', falhou); r.end(corpo); });
  const entrada = await fetch(`http://localhost:${m.porta}/api/entrar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'admin', senha: 'panela azul 11' }) });
  const sessao = entrada.headers.get('set-cookie').split(';')[0]; // mesmo com a sessão do Admin no navegador
  const internas = require('node:fs').readFileSync(require.resolve('../servidor/servidor'), 'utf8').matchAll(/\['(GET|POST|DELETE)', '(\/api\/[^']*)'/g);
  const publicas = ['/api/prova'];
  let vistas = 0;
  for (const [, metodo, rota] of internas) {
    if (publicas.includes(rota)) continue; vistas++;
    const r = await cru(rota.replace(/:n/g, '1').replace(/:t/g, 'produtos'), { metodo, cab: { cookie: sessao, 'content-type': 'application/json' }, corpo: metodo === 'POST' ? '{}' : undefined });
    assert.equal(r.status, 404, `${metodo} ${rota} respondeu ${r.status}`);
  }
  assert.ok(vistas > 80, String(vistas));
  for (const c of ['/index.html', '/app.js', '//app.js', '/paginas/ajustes.js', '/paginas/caixa.js', '/publico/../app.js', '/publico/%2e%2e/app.js', '/publico/..%2f..%2fpackage.json', '/../servidor/servidor.js', '/publico/', '/licencas.txt', '/%', '/baixar', '/publico/index.html']) assert.equal((await cru(c)).status, 404, c);
  for (const c of ['/', '/base.js', '/base.css', '/icones.js', '/lib/preact.js', '/sw.js', '/publico/app.js']) assert.equal((await cru(c)).status, 200, c);
  const css = await cru('/base.css'); assert.equal((await cru('/base.css', { cab: { 'if-none-match': css.cab.etag } })).status, 304);
  assert.equal((await cru('/api/pedidos', { metodo: 'POST', cab: { 'content-type': 'text/plain' }, corpo: '{}' })).status, 415);
  assert.equal((await cru('/api/pedidos', { metodo: 'POST', cab: { 'content-type': 'application/json' }, corpo: '"' + 'x'.repeat(70_000) + '"' }).catch(() => ({ status: 413 }))).status, 413);
  // Código de pedido inventado, e pela internet sem o endereço ligado
  assert.equal((await cru('/api/pedidos/' + 'A'.repeat(22))).status, 404); assert.equal((await cru('/api/loja', { cab: { 'cf-connecting-ip': '203.0.113.1' } })).status, 403);
  // As rotas do cliente também não existem na porta de dentro
  assert.equal((await fetch(`http://localhost:${m.porta}/api/loja`)).status, 404);
  // Nome do restaurante com código dentro não vira código na página
  await m.admin('POST', '/ajustes', { nome_restaurante: '<script>alert(1)</script>$&' }); const pag = await cru('/'); assert.doesNotMatch(pag.texto, /<script>alert/); assert.match(pag.texto, /\$&#38;/);
  await m.s.fechar();
});

// O endereço deste computador na rede. Sem rede não há como conferir
const NA_REDE = Object.values(require('node:os').networkInterfaces()).flat().find((i) => i.family === 'IPv4' && !i.internal)?.address;
test('pelo Wi-Fi: abre o cardápio, não abre o sistema, e os limites são por aparelho', { skip: !NA_REDE && 'sem rede' }, async () => {
  const m = await montar(), base = `http://${NA_REDE}:${m.portaCliente}`, json = { 'Content-Type': 'application/json' };
  assert.ok((await m.admin('GET', '/cardapio-online')).rede.includes(base));
  assert.equal((await fetch(base + '/')).status, 200); assert.equal((await (await fetch(base + '/api/loja')).json()).produtos.length, m.loja.produtos.length);
  for (const c of ['/app.js', '/api/inicio', '/api/vendas/abertas', '/api/ajustes', '/paginas/caixa.js']) assert.equal((await fetch(base + c)).status, 404, c);
  const pedir = (i, cab = {}) => fetch(base + '/api/pedidos', { method: 'POST', headers: { ...json, ...cab }, body: JSON.stringify(m.pedido({ telefone: '519222222' + String(10 + i) })) }).then((r) => r.status);
  assert.equal(await pedir(0, { 'cf-connecting-ip': '203.0.113.7' }), 403); // fingir que vem do Cloudflare não funciona
  for (let i = 0; i < 20; i++) assert.equal(await pedir(i), 200);
  assert.equal(await pedir(30), 429);
  await m.s.fechar();
});

test('dados pessoais: não conta quem tem cadastro, e apagar só apaga o que nasceu neste celular', async () => {
  const m = await montar(), eu = m.celular(), outro = m.celular();
  await m.admin('POST', '/clientes', { nome: 'Pessoa Antiga', telefone: '51988888888' });
  const a = await eu('POST', '/pedidos', m.pedido({ telefone: '51988888888' })), b = await outro('POST', '/pedidos', m.pedido({ telefone: '51977777777' }));
  assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort()); assert.doesNotMatch(JSON.stringify([a, b, await eu('GET', '/pedidos/' + a.codigo)]), /Antiga|988888888|Rua de Exemplo|Cliente Exemplo/);
  await eu('POST', '/esquecer', {}, 409); // pedido em andamento
  await m.admin('POST', '/caixa/abrir', { valor: 0 });
  for (const x of [a, b]) { await m.admin('POST', `/entregas/${x.numero}`, { para: 'cozinha' }); await m.admin('POST', `/entregas/${x.numero}`, { para: 'rua' }); await m.admin('POST', `/vendas/${x.numero}/pagar`, { chave: chave(), forma_id: m.loja.formas[0].id, recebido: 3300 }); await m.admin('POST', `/entregas/${x.numero}`, { para: 'entregue' }); }
  m.s.banco.executar("UPDATE clientes SET criado_em = '2020-01-01 00:00:00' WHERE nome = 'Pessoa Antiga'");
  assert.deepEqual([(await eu('POST', '/esquecer')).ficou, (await outro('POST', '/esquecer')).ficou], [true, false]);
  assert.deepEqual((await m.admin('GET', '/clientes?q=')).map((c) => c.nome), ['Pessoa Antiga']);
  assert.equal(m.s.banco.um("SELECT COUNT(*) AS n FROM vendas WHERE cliente_id IS NOT NULL OR endereco <> ''").n, 0); assert.equal(m.s.banco.um('SELECT COUNT(*) AS n FROM vendas').n, 2);
  await m.s.fechar();
});

test('ofertas: só recebe quem marcou, e só depois de o pedido ser aceito', async () => {
  const m = await montar(), aceita = () => m.s.banco.um('SELECT ofertas FROM clientes')?.ofertas;
  const pedir = async (muda, aceitar = true) => { const { numero } = await m.celular()('POST', '/pedidos', m.pedido(muda)); if (aceitar) await m.vendedor('POST', `/entregas/${numero}`, { para: 'cozinha' }); return numero; };
  await pedir({}); assert.equal(aceita(), 0); // não marcou
  await pedir({ ofertas: 'sim' }); assert.equal(aceita(), 0); // só vale o "true" da caixa marcada
  const n = await pedir({ ofertas: true }, false); assert.equal(aceita(), 0); await m.vendedor('POST', `/entregas/${n}`, { para: 'cozinha' }); assert.equal(aceita(), 1);
  await pedir({}); assert.equal(aceita(), 1); // deixar desmarcada depois não tira a autorização
  const { id, ofertas_em } = m.s.banco.um('SELECT id, ofertas_em FROM clientes'); assert.match(ofertas_em, /^20/);
  await m.vendedor('POST', `/clientes/${id}/ofertas`, { quer: false }); await pedir({}); assert.equal(aceita(), 0); // pediu para parar: o pedido seguinte não religa
  await m.s.fechar();
});

test('endereço: só liga se chegar na porta certa, e os dois endereços não se misturam', async () => {
  let destino; const m = await montar({ sistema: { buscarOnline: (url, o) => fetch(url.replace('https://cardapio.exemplo.com.br', `http://localhost:${destino}`), o) } }), endereco = 'https://cardapio.exemplo.com.br';
  destino = 1; assert.match((await m.admin('POST', '/cardapio-online/endereco', { endereco }, 400)).erro, /ainda não chega/);
  destino = m.porta; assert.match((await m.admin('POST', '/cardapio-online/endereco', { endereco }, 400)).erro, /telas internas/);
  destino = m.portaCliente; assert.match((await m.admin('POST', '/online', { endereco }, 400)).erro, /endereço do cardápio online/);
  await m.vendedor('POST', '/cardapio-online/endereco', { endereco }, 403); await m.admin('POST', '/cardapio-online/endereco', { endereco });
  const s = await m.vendedor('GET', '/cardapio-online'); assert.equal(s.endereco, endereco); assert.match(s.qr, /^data:image\/png/);
  const fora = m.celular({ 'cf-connecting-ip': '203.0.113.7' }); await fora('POST', '/pedidos', m.pedido()); assert.match(fora.set, /; Secure/);
  await m.admin('POST', '/cardapio-online/imprimir'); await m.espera(); assert.match(m.papeis[0].html, /Peça pelo celular[\s\S]*<svg/);
  await m.pessoa(m.porta, { 'cf-connecting-ip': '203.0.113.7' })('GET', '/inicio', null, 403); // ligar o cardápio não abre o sistema de dentro
  await m.admin('DELETE', '/cardapio-online/endereco'); await fora('GET', '/loja', null, 403); await m.s.fechar();
});

test('página reserva: aparece só com o computador desligado e só para quem abre a página', async () => {
  const codigo = codigoReserva({ nome: 'Bar "A" </script>`${1}', cor: '#0B6B45', whatsapp: '51900000000', horarios: [{ dias: 'Todos os dias', horas: '18:00 às 23:00' }] });
  const { default: w } = await import('data:text/javascript,' + encodeURIComponent(codigo));
  const antes = globalThis.fetch, pagina = new Request('https://x.exemplo/', { headers: { accept: 'text/html' } }), dados = new Request('https://x.exemplo/api/loja');
  try {
    globalThis.fetch = async () => new Response('tudo certo', { status: 200 }); assert.equal(await (await w.fetch(pagina)).text(), 'tudo certo');
    globalThis.fetch = async () => new Response('1033', { status: 530 }); let r = await w.fetch(pagina); assert.equal(r.status, 503); assert.match(await r.text(), /Bar &#34;A&#34;[\s\S]*18:00 às 23:00[\s\S]*wa\.me\/5551900000000/); assert.equal((await w.fetch(dados)).status, 530);
    globalThis.fetch = async () => { throw new Error('caiu'); }; r = await w.fetch(pagina); assert.equal(r.status, 503); assert.equal((await w.fetch(dados)).status, 503);
  } finally { globalThis.fetch = antes; }
});

test('cupom e fidelidade: desconto certo, uma vez por cliente, sem contar quem já é cliente', async () => {
  const m = await montar({ ajustes: { online_minimo: 0 } }), eu = m.celular(), outro = m.celular(); let sub = m.prod('X-Burger').preco, taxa = m.pedido().total - sub;
  await m.admin('POST', '/fidelidade/cupons', { codigo: 'VOLTA10', premio: 'pct', valor: 10, onde: 'todos', um_por_cliente: true });
  await m.admin('POST', '/fidelidade/campanhas', { pedidos: 2, premio: 'reais', valor: 500, onde: 'todos' });
  const ver = (quem, muda, status) => quem('POST', '/cupom', { codigo: 'volta 10', telefone: '(51) 90000-0000', tipo: 'entrega', subtotal: sub, taxa, itens: [], ...muda }, status);
  assert.equal((await eu('GET', '/loja')).cupons, true); const c = await ver(eu); assert.deepEqual(Object.keys(c).sort(), ['codigo', 'desconto', 'nome', 'texto']); assert.equal(c.desconto, Math.round(sub / 10));
  assert.match((await ver(eu, { codigo: 'NADA' }, 400)).erro, /não encontrado/);
  const total = sub + taxa - c.desconto; await eu('POST', '/pedidos', m.pedido({ cupom: 'VOLTA10' }), 409); // total sem o desconto
  const p = m.pedido({ cupom: 'VOLTA10', total }), a = await eu('POST', '/pedidos', p); assert.deepEqual(a.cupom, { nome: 'Cupom VOLTA10', desconto: c.desconto });
  assert.equal((await eu('POST', '/pedidos', p)).numero, a.numero); // repetiu o envio: o mesmo pedido, não "já usado"
  // Outro pedido antes de o primeiro ser aceito também não pode usar, e ninguém descobre o motivo
  assert.equal((await ver(outro, {}, 400)).erro, 'Este cupom não vale para este pedido.'); assert.equal((await outro('POST', '/pedidos', m.pedido({ cupom: 'VOLTA10', total }), 400)).erro, 'Este cupom não vale para este pedido.');
  // Recusado: o cupom volta a valer
  await m.vendedor('POST', `/entregas/${a.numero}/recusar`, { motivo: 'Muitos pedidos agora' }); await ver(outro);
  const forma = m.loja.formas[0].id, entregar = async (x) => { await m.vendedor('POST', `/entregas/${x.numero}`, { para: 'cozinha' }); await m.vendedor('POST', `/entregas/${x.numero}`, { para: 'rua' }); await m.vendedor('POST', `/vendas/${x.numero}/pagar`, { chave: chave(), forma_id: forma, recebido: x.total }); await m.vendedor('POST', `/entregas/${x.numero}`, { para: 'entregue' }); };
  await m.admin('POST', '/caixa/abrir', { valor: 0 });
  const b = await eu('POST', '/pedidos', m.pedido({ cupom: 'VOLTA10', total })); assert.equal((await eu('POST', '/premios', { telefone: '51900000000' })).cliente, null); await entregar(b);
  assert.match((await ver(eu, {}, 400)).erro, /já usou/); assert.equal((await ver(outro, {}, 400)).erro, 'Este cupom não vale para este pedido.');
  const f = (await eu('POST', '/premios', { telefone: '51900000000' })).cliente; assert.deepEqual([f.feitos, f.precisa, f.premios.length], [1, 2, 0]);
  assert.equal((await outro('POST', '/premios', { telefone: '51900000000' })).cliente, null); assert.equal((await eu('POST', '/premios', { telefone: '51911112222' })).cliente, null);
  await entregar(await eu('POST', '/pedidos', m.pedido())); const [premio] = (await eu('POST', '/premios', { telefone: '51900000000' })).cliente.premios; assert.match(premio.texto, /R\$ 5,00/);
  assert.equal((await ver(eu, { codigo: premio.codigo, telefone: '51911112222' }, 400)).erro, 'Cupom não encontrado. Confira o código.');
  const d = await eu('POST', '/pedidos', m.pedido({ cupom: premio.codigo, total: sub + taxa - 500 })); assert.equal(d.cupom.nome, 'Prêmio fidelidade'); await entregar(d);
  await eu('POST', '/esquecer', {}); assert.deepEqual(await m.admin('GET', '/clientes?q='), []); // apaga também a fidelidade da pessoa
  await m.s.fechar();
});

test('quem vende aparece na página (sem o CPF do MEI) e bebida alcoólica sai do cardápio online', async () => {
  const m = await montar({ ajustes: { cnpj: '11.222.333/0001-81', razao_social: 'PESSOA INVENTADA 111.444.777-35', loja_telefone: '51900000001', loja_cidade: 'Porto Alegre', loja_uf: 'RS', loja_cep: '90000000', origem_bairro: 'Centro' } }), eu = m.celular();
  const { empresa } = await eu('GET', '/loja');
  assert.deepEqual(empresa, { razao_social: 'PESSOA INVENTADA', cnpj: '11.222.333/0001-81', telefone: '51900000001', endereco: 'Rua do Centro, 10, Centro, Porto Alegre - RS, CEP 90000-000' });
  await m.admin('POST', '/ajustes', { razao_social: 'PESSOA INVENTADA 11144477735' }); assert.equal((await eu('GET', '/loja')).empresa.razao_social, 'PESSOA INVENTADA');
  await m.admin('POST', '/ajustes', { razao_social: 'Lancheria 2000 Ltda' }); assert.equal((await eu('GET', '/loja')).empresa.razao_social, 'Lancheria 2000 Ltda');
  // Ninguém começa marcado; marcado some da página, e quem já estava com ele na sacola não consegue pedir
  const x = m.prod('X-Burger'), noCaixa = async () => (await m.vendedor('GET', '/cardapio')).produtos.some((p) => p.id === x.id);
  assert.ok((await m.admin('GET', '/ajustes')).produtos.every((p) => p.alcoolico === 0));
  await m.admin('POST', '/cadastro/produtos/' + x.id, { alcoolico: true });
  assert.equal((await eu('GET', '/loja')).produtos.some((p) => p.id === x.id), false); await eu('POST', '/pedidos', m.pedido(), 409); assert.equal(await noCaixa(), true);
  await m.admin('POST', '/cadastro/produtos/' + x.id, { alcoolico: false }); assert.equal((await eu('GET', '/loja')).produtos.some((p) => p.id === x.id), true);
  await m.s.fechar();
});
