// WhatsApp: quem recebe, quando sai, quem sai da lista e a tela de Ajustes. O WhatsApp aqui é de mentira.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { abrirBanco } = require('../servidor/banco');
const { criarWhatsApp } = require('../servidor/whatsapp');
const { abrir } = require('./apoio');

const EU = { id: 1 }, em = (dia, hora) => new Date(`${dia}T${hora}:00`); // 01/01/2027 é sexta
const falso = (situacao = 'conectado') => { const z = { saiu: [], e: { situacao, codigo: 'codigo-de-teste', numero: '5551900000001' }, falha: null,
  estado: () => z.e, ouvir: (f) => { z.f = f; }, ligar: () => { z.ligou = true; }, parar: () => {}, sair: async () => { z.e = { situacao: 'desligado' }; },
  enviar: async (m) => { if (z.falha) throw z.falha; z.saiu.push(m); } }; return z; };
function montar(t, { clientes = 3, situacao, zap = falso(situacao), ...mais } = {}) {
  const banco = abrirBanco(':memory:'); banco.salvarConfig({ zap_ligado: '1' }); banco.executar("INSERT INTO funcionarios (id, nome, papel, pin_hash) VALUES (1, 'Dono', 'admin', 'x')");
  for (let i = 1; i <= clientes; i++) banco.executar('INSERT INTO clientes (id, nome, telefone, ofertas, criado_em) VALUES (?,?,?,?,\'2026-12-01 10:00:00\')', i, `Cliente${i} Exemplo`, `5190000000${i}`, i === 3 ? 0 : 1);
  const fidelidade = { querOfertas: (id, quer) => banco.executar('UPDATE clientes SET ofertas = ? WHERE id = ?', quer ? 1 : 0, id) };
  const w = criarWhatsApp({ banco, zap, fidelidade, intervalo: 0, fazerCardapio: async () => { mais.pdfs = (mais.pdfs || 0) + 1; if (mais.semPdf) throw new Error('x'); return Buffer.from('%PDF'); } });
  t.after(() => { w.parar(); banco.db.close(); }); return { banco, zap, w, mais, linhas: () => banco.todos('SELECT cliente_id AS c, situacao AS s, erro FROM zap_mensagens ORDER BY id') };
}
const ENVIO = { nome: 'Sexta', texto: 'Oi, {nome}!', com_pdf: true, hora: '18:00', dia: '2027-01-01' }, ANTES = em('2026-12-31', '10:00');

test('só recebe quem autorizou, na hora marcada, uma vez', async (t) => {
  const { zap, w, mais, linhas } = montar(t); w.salvar(0, ENVIO, EU, ANTES);
  await w.passo(em('2027-01-01', '17:59')); assert.equal(zap.saiu.length, 0);
  for (let i = 0; i < 5; i++) await w.passo(em('2027-01-01', '18:00'));
  assert.deepEqual(zap.saiu.map((m) => m.telefone), ['5551900000001', '5551900000002']); assert.equal(mais.pdfs, 1);
  assert.match(zap.saiu[0].texto, /^Oi, Cliente1!\n\nPara não receber mais ofertas, responda NÃO\.$/); assert.equal(zap.saiu[0].pdf.toString(), '%PDF');
  assert.deepEqual(linhas().map((l) => l.s), ['enviada', 'enviada']); assert.equal(w.ver().envios[0].situacao, 'terminado');
});

test('repete nos dias escolhidos, sem duas ofertas no mesmo dia', async (t) => {
  const { zap, w } = montar(t), semanal = { ...ENVIO, dia: '', semana: [5] }; w.salvar(0, semanal, EU, ANTES); w.salvar(0, { ...semanal, nome: 'Outra' }, EU, ANTES);
  for (const [dia, total] of [['2027-01-01', 2], ['2027-01-02', 2], ['2027-01-08', 4]]) { for (let i = 0; i < 6; i++) await w.passo(em(dia, '18:05')); assert.equal(zap.saiu.length, total, dia); }
  // Marcado depois do horário de hoje: só sai na semana que vem
  const b = montar(t); b.w.salvar(0, semanal, EU, em('2027-01-01', '19:00')); await b.w.passo(em('2027-01-01', '19:01')); assert.equal(b.zap.saiu.length, 0);
});

test('fora de hora, atrasado ou sem conexão não sai', async (t) => {
  const a = montar(t); a.w.salvar(0, ENVIO, EU, ANTES); await a.w.passo(em('2027-01-01', '21:01')); assert.equal(a.linhas().length, 0); assert.match(a.w.ver().envios[0].aviso, /Não saiu/);
  const b = montar(t, { situacao: 'codigo' }); b.w.salvar(0, ENVIO, EU, ANTES); await b.w.passo(em('2027-01-01', '18:00')); assert.equal(b.linhas().length, 0);
  b.zap.e = { situacao: 'conectado' }; await b.w.passo(em('2027-01-01', '19:00')); assert.equal(b.zap.saiu.length, 1);
  b.zap.e = { situacao: 'conectado' }; await b.w.passo(em('2027-01-01', '21:00')); assert.equal(b.zap.saiu.length, 1);
  await b.w.passo(em('2027-01-02', '09:00')); assert.equal(b.zap.saiu.length, 1); assert.equal(b.linhas()[1].s, 'cancelada'); // a fila de ontem não sai hoje
  const c = montar(t); c.w.salvar(0, ENVIO, EU, ANTES); await c.w.passo(em('2027-01-03', '18:00')); assert.equal(c.zap.saiu.length, 0); assert.equal(c.w.ver().envios[0].situacao, 'terminado');
});

test('quem responde NÃO sai da lista, e mudar de ideia no meio da fila vale', async (t) => {
  const { banco, zap, w, linhas } = montar(t), aceita = (id) => banco.um('SELECT ofertas FROM clientes WHERE id = ?', id).ofertas; w.salvar(0, ENVIO, EU, ANTES);
  zap.f.leu({ telefone: '5551900000001', texto: 'não' }); assert.equal(aceita(1), 1); // ainda não recebeu oferta: o "não" é de outra conversa
  await w.passo(em('2027-01-01', '18:00')); zap.f.leu({ telefone: '5551900000001', texto: 'não tem cebola?' }); assert.equal(aceita(1), 1);
  zap.f.leu({ telefone: '5551900000001', texto: ' NÃO! ' }); assert.equal(aceita(1), 0);
  banco.executar('UPDATE clientes SET ofertas = 0 WHERE id = 2'); await w.passo(em('2027-01-01', '18:01')); assert.equal(zap.saiu.length, 1); assert.equal(linhas()[1].s, 'cancelada');
  w.esquecer(1); assert.equal(linhas().length, 1);
});

test('erros: não repete, pula quem não tem WhatsApp e para depois de três', async (t) => {
  const { banco, zap, w, linhas } = montar(t, { clientes: 9 }), h = em('2027-01-01', '18:00'); const { id } = w.salvar(0, ENVIO, EU, ANTES);
  zap.falha = Object.assign(new Error('Este número não tem WhatsApp.'), { semWhatsApp: true }); await w.passo(h);
  zap.falha = Object.assign(new Error('caiu'), { desconectado: true }); await w.passo(h); assert.equal(linhas()[1].s, 'fila');
  zap.falha = new Error('estranho'); for (let i = 0; i < 6; i++) await w.passo(h);
  assert.deepEqual(linhas().map((l) => l.s), ['erro', 'erro', 'erro', 'erro', 'cancelada', 'cancelada', 'cancelada', 'cancelada']); assert.match(w.ver().envios[0].aviso, /três mensagens/); assert.equal(w.ver().envios[0].situacao, 'pausado');
  banco.executar("UPDATE zap_mensagens SET situacao = 'enviando' WHERE id = 1"); criarWhatsApp({ banco, zap, fidelidade: {}, fazerCardapio: null }).parar(); assert.match(linhas()[0].erro, /fechou durante/);
  assert.throws(() => w.mudarSituacao(id, 'qualquer'), /inválida/);
  const p = montar(t, { semPdf: true }); p.w.salvar(0, ENVIO, EU, ANTES); await p.w.passo(h); assert.equal(p.zap.saiu.length, 0); assert.match(p.w.ver().envios[0].aviso, /PDF/);
});

test('respeita o intervalo e o limite do dia, e confere o que foi digitado', async (t) => {
  const { banco, zap, w } = montar(t), h = em('2027-01-01', '18:00'); w.salvar(0, ENVIO, EU, ANTES);
  const lento = criarWhatsApp({ banco, zap, fidelidade: {}, fazerCardapio: async () => Buffer.from('x') }); t.after(lento.parar); await lento.passo(h); await lento.passo(h); assert.equal(zap.saiu.length, 1);
  for (let i = 0; i < 199; i++) banco.executar("INSERT INTO zap_mensagens (envio_id, cliente_id, situacao, criada_em) VALUES (1, 3, 'enviada', '2027-01-01 10:00:00')"); await w.passo(h); assert.equal(zap.saiu.length, 1);
  for (const [mudou, erro] of [[{ hora: '07:00' }, /horário/], [{ hora: '20:30' }, /horário/], [{ dia: '2026-12-01' }, /passaram/], [{ dia: '', semana: [] }, /dia da semana/], [{ texto: '' }, /Mensagem/]]) assert.throws(() => w.salvar(0, { ...ENVIO, ...mudou }, EU, ANTES), erro);
});

for (const [largura, altura] of [[360, 640], [1366, 700]]) test(`tela: liga, lê o código, marca, pausa e desconecta (${largura}x${altura})`, async (t) => {
  const zap = falso('desligado'); zap.ligar = () => { if (zap.e.situacao === 'desligado') zap.e = { situacao: 'codigo', codigo: 'codigo-de-teste' }; };
  const a = await abrir({ largura, altura, sistema: { whatsapp: zap, pdf: async () => Buffer.from('%PDF') } }); t.after(a.fechar); const p = a.pagina; p.setDefaultTimeout(8000);
  const foto = async (n) => { if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/zap-${n}-${largura}.png` }); };
  const { id } = (await a.admin('GET', '/clientes?busca=')).find?.((c) => c.nome === 'Cliente Exemplo') || { id: 1 }; await a.servidor.banco.executar('UPDATE clientes SET ofertas = 1 WHERE id = ?', id);
  await p.evaluate(() => { location.hash = 'ajustes/whatsapp'; }); const conectar = p.getByRole('button', { name: 'Conectar o WhatsApp' }); await conectar.waitFor(); assert.equal(await conectar.isDisabled(), true); await foto('desligado');
  await p.getByLabel('Entendi que o número pode ser bloqueado').check(); await conectar.click(); await p.getByAltText('Código para conectar o WhatsApp').waitFor(); await foto('codigo');
  zap.e = { situacao: 'conectado', numero: '5551900000001' }; zap.f.mudou(); await p.getByText('(51) 90000-0001').waitFor();
  await p.getByRole('button', { name: 'Novo envio' }).click(); const f = p.getByRole('dialog'); await f.getByLabel(/Nome do envio/).fill('Sexta do X-Burger'); await foto('novo');
  await f.getByText('Testar no meu celular').click(); await f.getByLabel('Seu WhatsApp').fill('51900000002'); await f.getByRole('button', { name: 'Enviar um teste' }).click(); await p.getByText('Teste enviado').waitFor(); assert.match(zap.saiu[0].texto, /^Oi, Cliente!/);
  await f.getByRole('group', { name: 'Repetir toda semana?' }).getByRole('button', { name: 'Sim' }).click(); await f.getByRole('button', { name: 'Seg' }).click(); await f.getByRole('button', { name: 'Marcar para 1 cliente' }).click();
  const e = p.getByRole('group', { name: 'Sexta do X-Burger' }); await e.getByText('Seg, Sex às 18:00, com o cardápio em PDF').waitFor(); await foto('lista');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await e.getByRole('button', { name: 'Pausar' }).click(); await e.getByText('Pausado').waitFor(); await e.getByRole('button', { name: 'Apagar Sexta do X-Burger' }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Apagar' }).click(); await e.waitFor({ state: 'detached' });
  await p.getByRole('button', { name: 'Desconectar' }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Desconectar' }).click(); await conectar.waitFor(); assert.deepEqual(a.erros, []);
});

test('só gestor e Admin mexem, e sem o programa instalado explica', async (t) => {
  const a = await abrir({ papel: 'atendente', movimento: false }); t.after(a.fechar);
  assert.equal((await a.pagina.request.get(a.url + '/api/whatsapp')).status(), 403);
  assert.equal((await a.admin('GET', '/whatsapp')).disponivel, false); await assert.rejects(a.admin('POST', '/whatsapp/ligar', { ciente: true }), /programa instalado/); await assert.rejects(a.admin('POST', '/whatsapp/ligar', {}), /entendeu/);
});
