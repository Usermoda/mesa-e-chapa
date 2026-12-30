// Painel da cozinha: todo pedido passa por ele, um botão por etapa, e o usuário que só vê essa tela
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { abrir } = require('./apoio');
const { MIGRACOES } = require('../servidor/banco');

const foto = async (a, nome) => { if (process.env.CAPTURAS) { await a.pagina.waitForTimeout(300); await a.pagina.screenshot({ path: `${process.env.CAPTURAS}/cozinha-${nome}-${a.pagina.viewportSize().width}.png` }); } };
const externo = { canal: 'iFood', id: 'x1', numero: '4821', tipo: 'entrega', cliente: 'Cliente Inventado', telefone: '', endereco: 'Rua A, 1', bairro: 'Centro', taxa: 500, total: 3300, pago_online: 3300, pagamento: 'Já pago no aplicativo', troco_para: 0, recado: 'Sem talher', itens: [{ nome: 'X-Burger', codigo: '', qtd: 1, preco: 2800, detalhes: 'Sem cebola' }] };
const preparar = async (t, opcoes) => {
  const a = await abrir({ papel: null, movimento: false, ...opcoes }); t.after(a.fechar); let k = 0;
  a.servidor.integracoes.informar = async () => {}; a.chave = () => `cozinha-${String(++k).padStart(4, '0')}`;
  const { produtos, formas } = await a.admin('GET', '/cardapio'); a.formas = formas; a.item = (nome, muda) => ({ produto_id: produtos.find((p) => p.nome === nome).id, qtd: 1, ...muda });
  a.mesa = (n, itens, muda) => a.admin('POST', `/mesas/${n}/pedido`, { chave: a.chave(), itens, ...muda });
  a.balcao = (muda) => a.admin('POST', '/vendas', { chave: a.chave(), tipo: 'balcao', itens: [a.item('X-Salada')], ...muda });
  a.painel = async () => (await a.admin('GET', '/cozinha')).map((p) => `${p.titulo}: ${p.etapa}${p.cancelado ? ' cancelado' : ''}`);
  a.cartao = async (titulo) => (await a.admin('GET', '/cozinha')).find((p) => p.titulo === titulo);
  a.andar = (id, de, para) => a.admin('POST', '/cozinha/' + id, { de, para });
  a.entrar = async (papel) => { // cria a pessoa e entra com ela, já com a senha própria
    const p = await a.admin('POST', '/usuarios', { nome: 'Pessoa ' + papel, papel }); let cookie = '';
    const x = async (metodo, rota, corpo) => { const r = await fetch(a.url + '/api' + rota, { method: metodo, headers: { ...(corpo ? { 'Content-Type': 'application/json' } : {}), cookie }, body: corpo && JSON.stringify(corpo) }); const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; return r.status; };
    await x('POST', '/entrar', { usuario: p.usuario, senha: p.senha }); await x('POST', '/minha-senha', { senha: 'panela azul 55' }); x.usuario = p.usuario; return x;
  };
  return a;
};

test('mesa, balcão, delivery e aplicativo entram no painel junto com a comanda', async (t) => {
  const a = await preparar(t);
  await a.mesa(4, [a.item('X-Burger', { obs: 'bem passado' })], { recado: 'Com pressa' }); assert.deepEqual(await a.painel(), ['Mesa 4: fazer']);
  const c = await a.cartao('Mesa 4'); assert.equal(c.itens[0].detalhes, 'bem passado'); assert.equal(c.recado, 'Com pressa');
  // Balcão: entra ao enviar para a cozinha ou ao receber, e uma vez só
  const v = await a.balcao(); assert.equal((await a.painel()).length, 1); await a.admin('POST', `/vendas/${v.id}/cozinha`, {}); assert.equal((await a.painel()).length, 2);
  await a.admin('POST', '/caixa/abrir', { valor: 0 }); await a.admin('POST', `/vendas/${v.id}/pagar`, { chave: a.chave(), forma_id: a.formas[1].id, recebido: v.falta }); assert.deepEqual(await a.painel(), ['Mesa 4: fazer', 'Balcão 1: fazer']); // pago, mas ainda por fazer
  const w = await a.balcao(); await a.admin('POST', `/vendas/${w.id}/pagar`, { chave: a.chave(), forma_id: a.formas[1].id, recebido: w.falta }); assert.ok((await a.painel()).includes('Balcão 2: fazer'));
  // Pagou só uma parte: o pedido já entra, e uma vez só
  const x = await a.balcao(), parte = (recebido) => a.admin('POST', `/vendas/${x.id}/pagar`, { chave: a.chave(), forma_id: a.formas[1].id, recebido });
  assert.ok(!(await a.painel()).includes('Balcão 3: fazer')); await parte(100); await parte(x.falta - 100); assert.equal((await a.painel()).filter((c) => c === 'Balcão 3: fazer').length, 1); await a.admin('POST', '/cozinha/limpar', { ids: [(await a.cartao('Balcão 3')).id] });
  // Aplicativo: só depois de aceito
  const e = a.servidor.vendas.receberExterno(externo); assert.equal((await a.painel()).length, 3); await a.admin('POST', `/entregas/${e.id}`, { para: 'cozinha' });
  const i = await a.cartao('Entrega 4'); assert.equal(i.canal, 'iFood: pedido 4821'); assert.equal(i.itens[0].detalhes, 'Sem cebola');
  // A mesa que pede de novo ganha outro cartão
  await a.mesa(4, [a.item('Pudim')]); assert.equal((await a.painel()).filter((x) => x === 'Mesa 4: fazer').length, 2);
  // Mudou de mesa: o cartão acompanha
  await a.admin('POST', '/mesas/4/trocar', { para: 6 }); assert.equal((await a.painel()).filter((x) => x === 'Mesa 6: fazer').length, 2);
});

test('etapas: um passo por vez, volta, toque duplo, dois aparelhos e saída para entrega', async (t) => {
  const a = await preparar(t); await a.mesa(2, [a.item('X-Burger')]); const { id } = await a.cartao('Mesa 2');
  await assert.rejects(a.andar(id, 'fazer', 'pronto'), /já mudou/); await a.andar(id, 'fazer', 'fazendo'); await a.andar(id, 'fazer', 'fazendo'); assert.deepEqual(await a.painel(), ['Mesa 2: fazendo']);
  await a.andar(id, 'fazendo', 'pronto'); await assert.rejects(a.andar(id, 'fazer', 'fazendo'), /já mudou/); await a.andar(id, 'pronto', 'fazendo'); await a.andar(id, 'fazendo', 'pronto'); await a.andar(id, 'pronto', 'levado'); assert.deepEqual(await a.painel(), []);
  await assert.rejects(a.andar(999, 'fazer', 'fazendo'), /não está no painel/); await assert.rejects(a.andar(id, 'x', 'y'), /inválida/);
  // Entregas mostra quando a cozinha terminou; quando sai, o cartão some
  const e = a.servidor.vendas.receberExterno(externo); await a.admin('POST', `/entregas/${e.id}`, { para: 'cozinha' }); const pronta = async () => (await a.admin('GET', '/entregas')).find((v) => v.id === e.id).cozinha_pronta;
  const c = (await a.admin('GET', '/cozinha'))[0]; assert.equal(await pronta(), false); await a.andar(c.id, 'fazer', 'fazendo'); await a.andar(c.id, 'fazendo', 'pronto'); assert.equal(await pronta(), true);
  await a.admin('POST', `/entregas/${e.id}`, { para: 'rua' }); assert.deepEqual(await a.painel(), []);
  // "Pronto" de mesa que ninguém tocou some depois de 30 minutos; pedido por fazer, só depois de 12 horas
  await a.mesa(3, [a.item('Pudim')]); await a.mesa(5, [a.item('Pudim')]); const m = await a.cartao('Mesa 3'); await a.andar(m.id, 'fazer', 'fazendo'); await a.andar(m.id, 'fazendo', 'pronto');
  a.servidor.banco.executar("UPDATE envios SET pronto_em = '2020-01-01 10:00:00' WHERE id = ?", m.id); assert.deepEqual(await a.painel(), ['Mesa 5: fazer']);
  a.servidor.banco.executar("UPDATE envios SET cozinha_em = '2020-01-01 10:00:00'"); assert.deepEqual(await a.painel(), []);
});

test('cancelar: o item sai riscado, e o pedido cancelado espera a cozinha ver', async (t) => {
  const a = await preparar(t); const v = await a.mesa(2, [a.item('X-Burger'), a.item('Pudim')]);
  await a.admin('POST', `/vendas/${v.id}/itens/${v.itens[1].id}/cancelar`, { motivo: 'desistiu' }); const c = await a.cartao('Mesa 2'); assert.deepEqual(c.itens.map((i) => i.cancelado), [false, true]); assert.equal(c.cancelado, false);
  await a.admin('POST', `/vendas/${v.id}/cancelar`, { motivo: 'foi embora' }); assert.deepEqual(await a.painel(), ['Mesa 2: fazer cancelado']); await a.andar(c.id, 'fazer', 'levado'); assert.deepEqual(await a.painel(), []);
  await a.mesa(3, [a.item('Pudim')]); const visto = (await a.cartao('Mesa 3')).id; await a.mesa(5, [a.item('Pudim')]); await a.admin('POST', '/cozinha/limpar', { ids: [visto] }); assert.deepEqual(await a.painel(), ['Mesa 5: fazer']);
});

test('o usuário Cozinha só alcança o painel, e o motoboy não vê o painel', async (t) => {
  const a = await preparar(t), cozinha = await a.entrar('cozinha'), motoboy = await a.entrar('motoboy');
  await a.mesa(2, [a.item('Pudim')]); const { id } = await a.cartao('Mesa 2');
  assert.equal(await cozinha('GET', '/cozinha'), 200); assert.equal(await cozinha('POST', '/cozinha/' + id, { de: 'fazer', para: 'fazendo' }), 200);
  for (const rota of ['/mesas', '/cardapio', '/vendas/abertas', '/entregas', '/clientes', '/caixa', '/motoboy', '/relatorio', '/ajustes']) assert.equal(await cozinha('GET', rota), 403, rota);
  assert.equal(await motoboy('GET', '/cozinha'), 403); assert.equal(await motoboy('POST', '/cozinha/limpar', { ids: [id] }), 403);
});

test('atualizar o banco: usuários e pedidos continuam, e o painel começa vazio', () => {
  const db = new DatabaseSync(':memory:'), i = MIGRACOES.findIndex((m) => String(m).includes('envios_no_painel')); assert.equal(i, 15, 'posição 16');
  for (const m of MIGRACOES.slice(0, i)) if (typeof m === 'string') db.exec(m); else m(db);
  db.exec(`PRAGMA foreign_keys = OFF; INSERT INTO funcionarios (id, nome, papel, pin_hash, trocar_pin, ativo, usuario) VALUES (1,'Admin','admin','x',0,1,'admin'), (2,'Antigo','garcom','y',1,0,'admin');
    INSERT INTO vendas (id, tipo, mesa, funcionario_id, aberta_em) VALUES (1,'mesa',4,1,'2026-12-29 20:00:00'); INSERT INTO envios (chave, venda_id, funcionario_id, em) VALUES ('antigo-1',1,1,'2026-12-29 20:00:00')`);
  db.exec(MIGRACOES[i]);
  assert.deepEqual(db.prepare('SELECT id, nome, papel, pin_hash, trocar_pin, ativo, usuario FROM funcionarios ORDER BY id').all().map((f) => Object.values(f)), [[1, 'Admin', 'admin', 'x', 0, 1, 'admin'], [2, 'Antigo', 'garcom', 'y', 1, 0, 'admin']]);
  assert.equal(db.prepare('SELECT cozinha FROM envios').get().cozinha, ''); assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  db.exec("INSERT INTO funcionarios (nome, papel, pin_hash, usuario) VALUES ('Cozinha','cozinha','z','cozinha')"); assert.throws(() => db.exec("INSERT INTO funcionarios (nome, papel, pin_hash, usuario) VALUES ('Outro','cozinha','z','cozinha')"), /UNIQUE/);
  assert.match(db.prepare("SELECT sql FROM sqlite_master WHERE name = 'envios'").get().sql, /REFERENCES "?funcionarios"?\(/);
});

for (const [largura, altura] of [[1366, 700], [800, 1100], [390, 760]]) test(`tela da cozinha: chega sozinho, toca e anda com um botão (${largura}x${altura})`, async (t) => {
  const a = await preparar(t, { papel: 'atendente', largura, altura }), p = a.pagina, celular = largura < 761; p.setDefaultTimeout(10000);
  await p.locator('.casca').waitFor(); await p.evaluate(() => { window.toques = 0; window.addEventListener('campainha', () => window.toques++); location.hash = 'cozinha'; }); await p.getByText('Os pedidos aparecem aqui sozinhos').waitFor(); assert.equal(await p.evaluate(() => window.toques), 0);
  await a.mesa(4, [a.item('X-Burger', { qtd: 2, obs: 'Sem cebola' }), a.item('Batata frita')], { recado: 'Trazer junto' }); await p.getByRole('article', { name: 'Mesa 4' }).waitFor(); await p.waitForFunction(() => window.toques === 1);
  await a.balcao({ cozinha: true }); const e = a.servidor.vendas.receberExterno(externo); await a.admin('POST', `/entregas/${e.id}`, { para: 'cozinha' }); await p.getByRole('article', { name: 'Entrega 2' }).waitFor();
  const v = await a.mesa(7, [a.item('À la minuta')]); await a.admin('POST', `/vendas/${v.id}/cancelar`, { motivo: 'desistiu' }); await p.getByText('Cancelado: não fazer').waitFor();
  a.servidor.banco.executar("UPDATE envios SET cozinha_em = strftime('%Y-%m-%d %H:%M:%S', cozinha_em, '-17 minutes') WHERE venda_id = 1"); a.servidor.avisar(); await p.getByText('17 min').waitFor(); await foto(a, 'fazer');
  const aba = async (nome) => { if (celular) await p.locator('.cz-abas').getByRole('button', { name: new RegExp('^' + nome) }).click(); }, cartao = (coluna, nome) => p.getByRole('region', { name: coluna, exact: true }).getByRole('article', { name: nome });
  await p.getByRole('article', { name: 'Mesa 4' }).getByRole('button', { name: 'Começar' }).click(); await aba('Fazendo'); await cartao('Fazendo', 'Mesa 4').waitFor(); await foto(a, 'fazendo');
  await cartao('Fazendo', 'Mesa 4').getByRole('button', { name: 'Voltar uma etapa' }).click(); await aba('Fazer'); await cartao('Fazer', 'Mesa 4').getByRole('button', { name: 'Começar' }).click(); await aba('Fazendo');
  await cartao('Fazendo', 'Mesa 4').getByRole('button', { name: 'Pronto' }).click(); await aba('Pronto'); await cartao('Pronto', 'Mesa 4').waitFor(); await foto(a, 'pronto');
  await cartao('Pronto', 'Mesa 4').getByRole('button', { name: 'Já levaram' }).click(); await p.getByRole('article', { name: 'Mesa 4' }).waitFor({ state: 'detached' });
  await aba('Fazer'); await cartao('Fazer', 'Mesa 7').getByRole('button', { name: 'Entendi' }).click(); await p.getByRole('article', { name: 'Mesa 7' }).waitFor({ state: 'detached' });
  assert.deepEqual(await p.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, document.querySelector('.cz').getBoundingClientRect().bottom <= innerHeight + 1]), [true, true]);
  await p.getByRole('button', { name: 'Limpar', exact: true }).click(); await p.getByRole('button', { name: 'Limpar o painel' }).click(); await p.getByText('Os pedidos aparecem aqui sozinhos').waitFor(); assert.deepEqual(a.erros, []);
});

test('entrar como Cozinha abre direto o painel, sem o menu', async (t) => {
  const a = await preparar(t, { largura: 1024, altura: 700 }), p = a.pagina, x = await a.entrar('cozinha'); await a.mesa(4, [a.item('X-Burger')]);
  assert.ok((await p.context().request.post(a.url + '/api/entrar', { data: { usuario: x.usuario, senha: 'panela azul 55' } })).ok()); await p.reload();
  await p.getByRole('article', { name: 'Mesa 4' }).waitFor(); assert.equal(await p.locator('.casca').count(), 0); await foto(a, 'usuario'); await p.getByRole('button', { name: 'Sair' }).click(); await p.getByLabel('Usuário').waitFor(); assert.deepEqual(a.erros, []);
});
