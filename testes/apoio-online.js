// Abre o cardápio online para os testes: o celular do cliente (iniciar) e a tela do restaurante (rest).
// Fica separado porque três arquivos usam. Cada arquivo de teste tem 3 minutos para terminar: por isso não é um só.
const assert = require('node:assert/strict');
const { abrir } = require('./apoio');

const SEMPRE = JSON.stringify(Array.from({ length: 7 }, () => [['00:00', '00:00']]));

// Abre o restaurante e, em outro navegador limpo, o celular do cliente
async function iniciar(t, { largura = 390, altura = 760, ajustes = {} } = {}) {
  const a = await abrir({ papel: 'atendente', largura: 1366, altura: 768 }); t.after(a.fechar);
  a.servidor.integracoes.informar = async () => {};
  await a.admin('POST', '/ajustes', { online_horarios: SEMPRE, online_ligado: '1', online_whatsapp: '51900000001', ...ajustes });
  const loja = `http://localhost:${a.servidor.publico.porta()}`;
  const contexto = await a.pagina.context().browser().newContext({ viewport: { width: largura, height: altura }, locale: 'pt-BR', hasTouch: true });
  const p = await contexto.newPage(), erros = []; p.setDefaultTimeout(10000);
  p.on('pageerror', (e) => erros.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && erros.push(m.text()));
  const botao = (nome, exact = true) => p.getByRole('button', { name: nome, exact }), campo = (nome) => p.getByLabel(nome, { exact: true }), ver = (texto) => p.getByText(texto).first().waitFor();
  const foto = async (nome) => { if (!process.env.CAPTURAS) return; await p.waitForTimeout(350); await p.screenshot({ path: `${process.env.CAPTURAS}/online-${nome}-${largura}.png` }); };
  // A página nunca rola, nada passa da largura e o botão de baixo está sempre à vista
  const semSobra = async () => assert.deepEqual(await p.evaluate(() => {
    const r = document.documentElement, ruins = []; if (r.scrollHeight > innerHeight || r.scrollWidth > innerWidth) ruins.push('a página rola');
    for (const e of document.querySelectorAll('.tela, .tela-meio, .tela-topo, .tela-pe, .loja-capa, .cartao, .janela-meio')) if (e.scrollWidth > e.clientWidth + 1) ruins.push('largo demais: ' + e.className);
    for (const e of document.querySelectorAll('.tela-pe .botao, .janela-pe .botao')) { const q = e.getBoundingClientRect(); if (q.height && (q.bottom > innerHeight + 1 || q.top < 0 || q.height < 43)) ruins.push('botão cortado: ' + e.textContent); }
    const m = document.querySelector('.tela-meio'); if (m && m.clientHeight < 120) ruins.push('sobrou pouco espaço no meio: ' + m.clientHeight);
    return ruins;
  }), []);
  const colocar = async (nome) => { await p.locator('.loja-produto', { hasText: nome }).first().click(); await p.locator('.tela-pe .botao.grande').click(); await p.locator('.loja-capa').waitFor(); };
  const endereco = async () => { await campo('Seu nome').fill('Cliente Inventado'); await campo('Celular com DDD').fill('(51) 98888-0000'); await campo('Rua').fill('Rua Inventada'); await campo('Número').fill('25'); await p.locator('select[name=bairro]').selectOption({ index: 1 }); };
  await p.goto(loja); await p.locator('.loja-produto').first().waitFor();
  return { ...a, loja, contexto, p, erros, botao, campo, ver, foto, semSobra, colocar, endereco };
}

const rest = async (t, opcoes, tela) => {
  const a = await abrir(opcoes); t.after(a.fechar); a.pagina.setDefaultTimeout(10000); a.servidor.integracoes.informar = async () => {};
  a.botao = (nome, exact = true) => a.pagina.getByRole('button', { name: nome, exact }); a.campo = (nome) => a.pagina.getByLabel(nome, { exact: true }); a.ver = (texto) => a.pagina.getByText(texto).first().waitFor();
  a.foto = async (nome) => { if (!process.env.CAPTURAS) return; await a.pagina.waitForTimeout(350); await a.pagina.screenshot({ path: `${process.env.CAPTURAS}/rest-${nome}-${a.pagina.viewportSize().width}.png` }); };
  a.semSobra = async () => assert.deepEqual(await a.pagina.evaluate(() => { const r = document.documentElement, ruins = []; if (r.scrollHeight > innerHeight || r.scrollWidth > innerWidth) ruins.push('a página rola'); for (const e of document.querySelectorAll('.tela, .tela-meio, .tela-topo, .tela-pe, .cartao, .janela-meio, .entregas-lista')) if (e.scrollWidth > e.clientWidth + 1) ruins.push('largo demais: ' + e.className + ' ' + e.textContent.slice(0, 40)); return ruins; }), []);
  a.pedir = async (muda = {}) => { // um cliente pede pela página
    const u = `http://localhost:${a.servidor.publico.porta()}/api`, loja = await (await fetch(u + '/loja')).json(), x = loja.produtos.find((p) => p.nome === 'X-Burger'), b = loja.bairros[0];
    const r = await fetch(u + '/pedidos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chave: crypto.randomUUID(), tipo: 'entrega', nome: 'Cliente Inventado', telefone: '51988880000', endereco: { rua: 'Rua Inventada', numero: '25', bairro_id: b.id, complemento: '', referencia: '' }, forma_id: loja.formas[0].id, troco_para: 0, recado: '', itens: [{ produto_id: x.id, qtd: 1, opcoes: [], obs: '' }], total: x.preco + b.taxa, ...muda }) });
    const j = await r.json(); assert.equal(r.status, 200, j.erro); return { ...j, ver: async () => (await fetch(`${u}/pedidos/${j.codigo}`)).json() };
  };
  await a.pagina.evaluate((h) => { location.hash = h; }, tela); return a;
};

module.exports = { SEMPRE, iniciar, rest };
