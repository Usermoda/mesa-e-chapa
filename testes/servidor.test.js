// Testa um dia inteiro de restaurante, conversando com o servidor de verdade
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { criarServidor } = require('../servidor/servidor');
const { abrir } = require('../servidor/copia');

let nChave = 0;
const chave = () => `teste-${String(++nChave).padStart(6, '0')}`;
async function montar(opcoes = {}) {
  const papeis = [];
  const s = criarServidor({ arquivoBanco: ':memory:', porta: 0, sistema: { cofre: { guardar: (t) => Buffer.from(t).toString('base64'), abrir: (t) => Buffer.from(t, 'base64').toString() }, ...opcoes.sistema }, ...opcoes });
  s.impressao.definirImpressora(async (imp, html, largura, gaveta) => { if (imp === 'Quebrada') throw new Error('Sem papel'); papeis.push({ imp, html, largura, gaveta }); });
  const porta = await s.ouvir();
  const pessoa = () => {
    let cookie = '';
    return async (metodo, rota, corpo, esperado = 200) => {
      const r = await fetch(`http://localhost:${porta}/api${rota}`, { method: metodo, headers: { ...(metodo === 'POST' ? { 'Content-Type': 'application/json' } : {}), cookie }, body: metodo === 'POST' ? JSON.stringify(corpo || {}) : undefined });
      const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0];
      const j = await r.json(); assert.equal(r.status, esperado, `${metodo} ${rota}: ${JSON.stringify(j)}`); return j;
    };
  };
  const admin = pessoa();
  const { provisorias } = await admin('POST', '/instalar', { nome_restaurante: 'Teste', qtd_mesas: 12, origem_rua: 'Rua do Centro', origem_numero: '10', senha: 'panela azul 11', impressora_caixa: 'Caixa', impressora_cozinha: 'Cozinha', exemplo: true });
  const entrar = async (nome, senha) => {
    const x = pessoa(), p = provisorias.find((p) => p.nome === nome);
    await x('POST', '/entrar', { usuario: p.usuario, senha: p.senha });
    await x('GET', '/mesas', null, 511); // antes de criar a senha não faz nada
    await x('POST', '/minha-senha', { senha }); return x;
  };
  const vendedor = await entrar('Vendedor', 'panela azul 22'), garcom = await entrar('Garçom', 'panela azul 33');
  const card = await admin('GET', '/cardapio');
  const prod = (nome) => card.produtos.find((p) => p.nome === nome), forma = (nome) => card.formas.find((f) => f.nome === nome).id;
  const espera = () => new Promise((r) => setTimeout(r, 40));
  return { s, porta, papeis, pessoa, admin, vendedor, garcom, card, prod, forma, espera };
}

test('mesa: pedido, cozinha, conta, pagamento com troco e fechamento', async () => {
  const m = await montar();
  const semCebola = m.card.opcoes.find((o) => o.nome === 'Sem cebola').id, bacon = m.card.opcoes.find((o) => o.nome === 'Bacon extra').id;
  const c = chave();
  const pedido = { chave: c, recado: 'Capricha', itens: [{ produto_id: m.prod('X-Burger').id, qtd: 2, opcoes: [semCebola, bacon] }, { produto_id: m.prod('Refrigerante lata').id, qtd: 1 }] };
  let v = await m.garcom('POST', '/mesas/4/pedido', pedido);
  assert.equal(v.total, 2 * 3300 + 700);
  v = await m.garcom('POST', '/mesas/4/pedido', pedido); // Wi-Fi repetiu o envio
  assert.equal(v.itens.length, 2);
  await m.espera();
  assert.equal(m.papeis.length, 1); assert.equal(m.papeis[0].imp, 'Cozinha'); assert.match(m.papeis[0].html, /MESA 4[\s\S]*Sem cebola, Bacon extra[\s\S]*Capricha/);
  await m.garcom('POST', '/mesas/4/conta');
  assert.equal((await m.garcom('GET', '/mesas'))[3].quer_conta, true);
  const pagar = { chave: chave(), forma_id: m.forma('Dinheiro'), recebido: 10000 };
  await m.garcom('POST', `/vendas/${v.id}/pagar`, pagar, 403);
  await m.vendedor('POST', `/vendas/${v.id}/pagar`, pagar, 409); // caixa fechado
  await m.vendedor('POST', '/caixa/abrir', { valor: 20000 });
  await m.vendedor('POST', `/vendas/${v.id}/pagar`, { chave: chave(), forma_id: m.forma('Pix'), recebido: 9999 }, 400); // Pix não tem troco
  v = await m.vendedor('POST', `/vendas/${v.id}/pagar`, { chave: chave(), forma_id: m.forma('Pix'), recebido: 3000 });
  assert.equal(v.falta, 4300); assert.equal(v.status, 'aberta');
  v = await m.vendedor('POST', `/vendas/${v.id}/pagar`, pagar);
  v = await m.vendedor('POST', `/vendas/${v.id}/pagar`, pagar); // toque duplo
  assert.equal(v.status, 'paga'); assert.equal(v.pagamentos.length, 2); assert.equal(v.pagamentos[1].troco, 5700);
  assert.equal((await m.garcom('GET', '/mesas'))[3].venda_id, null);
  await m.vendedor('POST', '/caixa/movimento', { chave: chave(), tipo: 'retirada', valor: 5000, motivo: 'Troco' });
  assert.equal((await m.vendedor('GET', '/caixa')).na_gaveta, null); // fechamento às cegas
  const f = await m.vendedor('POST', '/caixa/fechar', { contado: 19000 });
  assert.equal(f.esperado, 20000 + 4300 - 5000);
  const nota = m.s.banco.um('SELECT * FROM notas_fiscais'); assert.equal(nota.status, 'preparada'); assert.match(nota.erro, /NCM/);
  assert.equal(JSON.parse(nota.dados).valores.total, 7300);
  await m.admin('POST', `/notas/${v.id}/emitir`, {}, 409);
  const hoje = v.encerrada_em.slice(0, 10), r = await m.admin('GET', `/relatorio?de=${hoje}&ate=${hoje}`);
  assert.equal(r.resumo.total, 7300); assert.equal(r.formas.reduce((s, x) => s + x.total, 0), 7300);
  await m.s.fechar();
});

test('juntar mesas, serviço, desconto e cancelamento', async () => {
  const m = await montar(); const item = (nome, qtd = 1) => ({ chave: chave(), itens: [{ produto_id: m.prod(nome).id, qtd }] });
  await m.admin('POST', '/ajustes', { servico_pct: '10' });
  let a = await m.garcom('POST', '/mesas/1/pedido', item('Pudim')); await m.garcom('POST', '/mesas/2/pedido', item('Água', 2));
  assert.equal(a.servico, 140);
  let v = await m.garcom('POST', '/mesas/1/trocar', { para: 2 });
  assert.equal(v.subtotal, 2400); assert.equal(v.mesa, 2); assert.equal((await m.garcom('GET', '/mesas'))[0].venda_id, null);
  v = await m.garcom('POST', '/mesas/2/trocar', { para: 7 }); assert.equal(v.mesa, 7);
  v = await m.vendedor('POST', `/vendas/${v.id}/servico`, { cobrar: false }); assert.equal(v.total, 2400);
  await m.vendedor('POST', `/vendas/${v.id}/desconto`, { valor: 1000 }, 403); // passa de 5%
  v = await m.admin('POST', `/vendas/${v.id}/desconto`, { valor: 1000 }); assert.equal(v.total, 1400);
  v = await m.vendedor('POST', `/vendas/${v.id}/itens/${v.itens.find((i) => i.nome === 'Pudim').id}/cancelar`, { motivo: 'Desistiu' });
  assert.equal(v.total, 0); await m.espera(); assert.match(m.papeis.at(-1).html, /NÃO FAZER/);
  await m.vendedor('POST', '/caixa/abrir', { valor: 0 });
  v = await m.vendedor('POST', `/vendas/${v.id}/pagar`, { chave: chave(), forma_id: m.forma('Pix'), recebido: 1 }); assert.equal(v.status, 'paga');
  await m.vendedor('POST', `/vendas/${v.id}/cancelar`, { motivo: 'x' }, 403);
  v = await m.admin('POST', `/vendas/${v.id}/cancelar`, { motivo: 'Engano' }); assert.equal(v.status, 'cancelada');
  await m.s.fechar();
});

test('delivery por bairro, balcão e dados do cliente', async () => {
  const m = await montar(); const bairro = (await m.vendedor('GET', '/bairros')).find((b) => b.nome === 'Bairro Modelo');
  const cli = await m.vendedor('POST', '/clientes', { nome: 'Cliente Exemplo', telefone: '(51) 90000-0000', endereco: { rua: 'Rua de Exemplo', numero: '100', bairro_id: bairro.id, referencia: 'Casa azul' } });
  assert.equal((await m.vendedor('GET', '/clientes?telefone=1&q=51900000000')).id, cli.id);
  const base = { chave: chave(), tipo: 'entrega', cliente_id: cli.id, endereco_id: cli.enderecos[0].id, forma_id: m.forma('Dinheiro'), troco_para: 10000, itens: [{ produto_id: m.prod('X-Burger').id, qtd: 1 }] };
  let v = await m.vendedor('POST', '/vendas', base); assert.equal(v.total, 3600); assert.equal(v.taxa_entrega, 800);
  await m.espera(); assert.equal(m.papeis.length, 2); assert.match(m.papeis[1].html, /LEVAR TROCO DE R\$ 64,00/);
  await m.vendedor('POST', `/entregas/${v.id}`, { para: 'rua' });
  await m.vendedor('POST', `/entregas/${v.id}`, { para: 'entregue' }, 409); // falta receber
  await m.vendedor('POST', '/caixa/abrir', { valor: 0 });
  v = await m.vendedor('POST', `/vendas/${v.id}/pagar`, { chave: chave(), forma_id: m.forma('Pix'), recebido: 3600 }); assert.equal(v.status, 'aberta');
  await m.admin('DELETE', `/clientes/${cli.id}`, null, 400);
  v = await m.vendedor('POST', `/entregas/${v.id}`, { para: 'entregue' }); assert.equal(v.status, 'paga');
  assert.equal((await m.admin('GET', `/clientes/${cli.id}/exportar`)).pedidos.length, 1);
  await m.admin('DELETE', `/clientes/${cli.id}`); const depois = m.s.vendas.ler(v.id); assert.equal(depois.total, 3600); assert.equal(depois.cliente, null); assert.equal(depois.endereco, '');
  const antes = m.papeis.length;
  let b = await m.vendedor('POST', '/vendas', { chave: chave(), tipo: 'balcao', itens: [{ produto_id: m.prod('Água').id, qtd: 1 }] });
  await m.espera(); assert.equal(m.papeis.length, antes); // cozinha só depois de pagar
  await m.vendedor('POST', `/vendas/${b.id}/pagar`, { chave: chave(), forma_id: m.forma('Pix'), recebido: 500, cpf_nota: '111.111.111-11' }, 400);
  b = await m.vendedor('POST', `/vendas/${b.id}/pagar`, { chave: chave(), forma_id: m.forma('Pix'), recebido: 500 }); assert.equal(b.status, 'paga');
  await m.espera(); assert.equal(m.papeis.length, antes + 2);
  await m.s.fechar();
});

test('balcão: vai para a cozinha antes de pagar, uma vez só, e avisa a cozinha se cancelar', async () => {
  const m = await montar(), itens = [{ produto_id: m.prod('Pudim').id, qtd: 1 }, { produto_id: m.prod('X-Burger').id, qtd: 1 }];
  const papeis = async () => { await m.espera(); return (await m.admin('GET', '/impressoes')).lista.map((i) => i.titulo); };
  const comandas = async () => (await papeis()).filter((t) => t.startsWith('Cozinha: Balcão')).length, cancelados = async () => (await papeis()).filter((t) => t.startsWith('CANCELADO: Balcão')).length;
  const corpo = { chave: chave(), tipo: 'balcao', itens };
  let v = await m.vendedor('POST', '/vendas', corpo); assert.equal(v.na_cozinha, false); assert.equal(await comandas(), 0);
  // Mesmo envio de novo, agora pelo botão da cozinha: é a mesma venda, e a comanda sai uma vez
  const outra = await m.vendedor('POST', '/vendas', { ...corpo, cozinha: true }); assert.equal(outra.id, v.id); assert.equal(outra.na_cozinha, true);
  await m.vendedor('POST', '/vendas', { ...corpo, cozinha: true }); await m.vendedor('POST', `/vendas/${v.id}/cozinha`, {}); assert.equal(await comandas(), 1);
  v = await m.vendedor('POST', `/vendas/${v.id}/itens/${v.itens[1].id}/cancelar`, { motivo: 'Desistiu' }); assert.equal(await cancelados(), 1);
  await m.vendedor('POST', '/caixa/abrir', { valor: 0 });
  v = await m.vendedor('POST', `/vendas/${v.id}/pagar`, { chave: chave(), forma_id: m.forma('Pix'), recebido: v.falta }); assert.equal(v.status, 'paga'); assert.equal(await comandas(), 1);
  await m.vendedor('POST', `/vendas/${v.id}/cozinha`, {}, 409);
  // Gravado sem enviar: cancelar um item não avisa a cozinha, e dá para enviar depois
  v = await m.vendedor('POST', '/vendas', { chave: chave(), tipo: 'balcao', itens }); await m.vendedor('POST', `/vendas/${v.id}/itens/${v.itens[1].id}/cancelar`, { motivo: 'Desistiu' }); assert.equal(await cancelados(), 1);
  await m.garcom('POST', `/vendas/${v.id}/cozinha`, {}, 403); v = await m.vendedor('POST', `/vendas/${v.id}/cozinha`, {}); assert.equal(v.na_cozinha, true); assert.equal(await comandas(), 2);
  await m.admin('POST', `/vendas/${v.id}/cancelar`, { motivo: 'Desistiu' }); assert.equal(await cancelados(), 2);
  const mesa = await m.garcom('POST', '/mesas/1/pedido', { chave: chave(), itens }); await m.vendedor('POST', `/vendas/${mesa.id}/cozinha`, {}, 400);
  await m.s.fechar();
});

test('conta grátis e item cancelado depois de pagar parte', async () => {
  const m = await montar(); await m.vendedor('POST', '/caixa/abrir', { valor: 0 });
  const forma_id = m.forma('Pix'), itens = [{ produto_id: m.prod('Pudim').id, qtd: 1 }];
  const cli = await m.vendedor('POST', '/clientes', { nome: 'Cliente Exemplo', telefone: '51900000000' });
  let v = await m.vendedor('POST', '/vendas', { chave: chave(), tipo: 'retirada', cliente_id: cli.id, forma_id, itens, recado: 'Sem calda' });
  assert.equal(v.recado, 'Sem calda');
  await m.admin('POST', `/vendas/${v.id}/desconto`, { valor: v.total });
  v = await m.vendedor('POST', `/vendas/${v.id}/pagar`, { chave: chave(), forma_id, recebido: 1 }); assert.equal(v.status, 'aberta', 'ainda não foi entregue');
  v = await m.vendedor('POST', `/entregas/${v.id}`, { para: 'entregue' }); assert.equal(v.status, 'paga');
  v = await m.garcom('POST', '/mesas/1/pedido', { chave: chave(), itens: [...itens, { produto_id: m.prod('Água').id, qtd: 1 }] });
  await m.vendedor('POST', `/vendas/${v.id}/pagar`, { chave: chave(), forma_id, recebido: 1400 });
  v = await m.vendedor('POST', `/vendas/${v.id}/itens/${v.itens[1].id}/cancelar`, { motivo: 'Desistiu' }); assert.equal(v.status, 'paga');
  await m.s.fechar();
});

test('permissões, senhas e ajustes', async () => {
  const m = await montar(); const x = m.pessoa();
  await x('GET', '/mesas', null, 401);
  await m.garcom('GET', '/clientes', null, 403); await m.vendedor('GET', '/ajustes', null, 403); await m.vendedor('GET', '/relatorio', null, 403);
  await x('POST', '/instalar', { nome_restaurante: 'Outro', qtd_mesas: 1, origem_rua: 'Rua do Centro', origem_numero: '10', senha: 'panela azul 99' }, 409);
  for (let i = 0; i < 5; i++) await x('POST', '/entrar', { usuario: 'admin', senha: 'errada' }, 401);
  await x('POST', '/entrar', { usuario: 'admin', senha: 'panela azul 11' }, 429);
  const novo = await m.admin('POST', '/usuarios', { nome: 'Gestora', papel: 'gestor' }); assert.match(novo.senha, /^\d{6}$/);
  const g = m.pessoa();
  await g('POST', '/entrar', { usuario: 'Gestora', senha: novo.senha }); await g('POST', '/minha-senha', { senha: novo.senha }, 400); await g('POST', '/minha-senha', { senha: 'panela azul 44' });
  const aj = await g('GET', '/ajustes'); assert.equal(aj.funcionarios, undefined); assert.equal(aj.integracoes, undefined);
  await g('POST', '/ajustes', { cnpj: '1' }, 403); await g('POST', '/usuarios', { nome: 'x', papel: 'admin' }, 403);
  await m.admin('POST', '/ajustes', { configurado: '0' }, 400); await m.admin('POST', '/ajustes', { cor: 'red;}' }, 400);
  await m.admin('DELETE', '/usuarios/1', null, 400);
  await m.admin('POST', '/cadastro/funcionarios', { nome: 'x' }, 404);
  const p = await m.admin('POST', '/cadastro/produtos', { nome: 'Pastel', categoria_id: 1, preco: 900 }); await m.admin('POST', `/cadastro/produtos/${p.id}`, { disponivel: false });
  await m.garcom('POST', '/mesas/1/pedido', { chave: chave(), itens: [{ produto_id: p.id, qtd: 1 }] }, 400);
  await m.garcom('POST', '/mesas/99/pedido', { chave: chave(), itens: [{ produto_id: 1, qtd: 1 }] }, 404);
  await m.garcom('POST', '/mesas/1/pedido', { chave: chave(), itens: [{ produto_id: 1, qtd: -1 }] }, 400);
  const r = await fetch(`http://localhost:${m.porta}/..%2fservidor%2fservidor.js`); assert.equal(r.status, 404);
  const deFora = await new Promise((ok) => http.get({ port: m.porta, path: '/api/instalar/impressoras', headers: { host: 'site-falso.com' } }, (q) => ok(q.statusCode))); assert.equal(deFora, 403);
  await m.s.fechar();
});

test('impressora com defeito guarda o papel; impressora de rede recebe ESC/POS', async () => {
  const m = await montar(); let recebido = Buffer.alloc(0);
  const falsa = net.createServer((c) => c.on('data', (d) => { recebido = Buffer.concat([recebido, d]); })); await new Promise((r) => falsa.listen(0, '127.0.0.1', r));
  const setor = (await m.admin('GET', '/ajustes')).setores[0].id;
  await m.admin('POST', `/cadastro/setores/${setor}`, { impressora: 'Quebrada' });
  await m.garcom('POST', '/mesas/3/pedido', { chave: chave(), itens: [{ produto_id: m.prod('À la minuta').id, qtd: 1 }] }); await m.espera();
  let i = await m.vendedor('GET', '/impressoes'); assert.equal(i.erros, 1); assert.equal(i.lista[0].erro, 'Sem papel');
  await m.admin('POST', `/cadastro/setores/${setor}`, { impressora: `rede:127.0.0.1:${falsa.address().port}`, largura: 58 });
  await m.vendedor('POST', `/impressoes/${i.lista[0].id}/de-novo`); await m.espera(); await m.espera();
  i = await m.vendedor('GET', '/impressoes'); assert.equal(i.erros, 0);
  assert.ok(recebido.includes(Buffer.from([0x91])), 'letra À na tabela PC860'); assert.ok(recebido.includes('la minuta')); assert.ok(recebido.includes(Buffer.from([0x1d, 0x56])));
  falsa.close(); await m.s.fechar();
});

test('iFood e 99Food com servidor de mentira', async () => {
  const chamadas = []; let eventos = []; const pedidos = {};
  const buscar = async (url, o = {}) => {
    const u = new URL(url); chamadas.push(`${o.method} ${u.pathname}`); const ok = (j, s = 200) => new Response(j === null ? null : JSON.stringify(j), { status: s });
    if (u.pathname.endsWith('/oauth/token')) return ok({ accessToken: 't', access_token: 't', expiresIn: 3600 });
    if (u.pathname.endsWith('events:polling')) return eventos.length ? ok(eventos) : ok(null, 204);
    if (u.pathname.endsWith('acknowledgment')) { const ids = JSON.parse(o.body).map((e) => e.id); eventos = eventos.filter((e) => !ids.includes(e.id || e.eventId)); return ok(null, 202); }
    if (/\/(confirm|dispatch)$/.test(u.pathname)) return ok(null, 202);
    const p = pedidos[u.pathname.split('/').pop()]; return p ? ok(p) : ok({}, 404);
  };
  const m = await montar({ sistema: { cofre: { guardar: (t) => Buffer.from(t).toString('base64'), abrir: (t) => Buffer.from(t, 'base64').toString() }, integracoes: { buscar, intervalo: 3600e3 } } });
  await m.admin('POST', '/integracoes/ifood', { ativo: true, campos: { cliente_id: 'a' } }, 400);
  await m.admin('POST', '/integracoes/ifood', { ativo: true, campos: { cliente_id: 'a', cliente_segredo: 'valor-muito-secreto', loja: 'l' } });
  await m.admin('POST', '/integracoes/uber', { ativo: true, campos: { cliente_id: 'a', cliente_segredo: 'b', loja: 'c' } }, 400);
  assert.ok(!JSON.stringify(await m.admin('GET', '/ajustes')).includes('valor-muito-secreto')); await m.espera();
  await m.admin('POST', '/cadastro/produtos/1', { codigo: 'XB' });
  pedidos.p1 = { id: 'p1', displayId: '4821', orderType: 'DELIVERY', customer: { name: 'Cliente App', phone: { number: '0800' } }, delivery: { deliveryAddress: { streetName: 'Rua A', streetNumber: '1', neighborhood: 'Centro' } },
    items: [{ name: 'X-Burger', externalCode: 'XB', quantity: 3, unitPrice: 28, totalPrice: 100, options: [{ name: 'Bacon', quantity: 1 }], observations: 'sem sal' }], total: { subTotal: 100, deliveryFee: 5, orderAmount: 105 }, payments: { prepaid: 105, pending: 0, methods: [{ type: 'ONLINE', method: 'CREDIT', value: 105 }] } };
  eventos = [{ id: 'e1', fullCode: 'PLACED', orderId: 'p1' }, { id: 'e2', fullCode: 'PLACED', orderId: 'sumiu' }];
  await m.s.integracoes.rodada(); await m.s.integracoes.rodada();
  let l = await m.vendedor('GET', '/entregas'); assert.equal(l.length, 1); let v = l[0];
  assert.equal(v.total, 10500); assert.equal(v.falta, 0); assert.equal(v.entrega_status, 'novo'); assert.equal(v.itens[0].produto_id, 1); assert.equal(eventos.length, 1, 'o pedido com erro não é confirmado');
  assert.equal(m.papeis.length, 0); await m.vendedor('POST', `/entregas/${v.id}`, { para: 'cozinha' }); await m.espera(); assert.equal(m.papeis.length, 2); for (const x of m.papeis) assert.match(JSON.stringify(x), /ENTREGA \d+(?!.*\(iFood).*iFood: pedido 4821/); assert.ok(chamadas.includes('POST /order/v1.0/orders/p1/confirm'));
  await m.vendedor('POST', `/entregas/${v.id}`, { para: 'rua' }); v = await m.vendedor('POST', `/entregas/${v.id}`, { para: 'entregue' }); assert.equal(v.status, 'paga');
  await m.admin('POST', '/integracoes/99food', { ativo: true, campos: { endereco: 'http://inseguro', cliente_id: 'a', cliente_segredo: 'b', loja: 'l' } }, 400);
  const t = m.s.integracoes.traduzir('99food', { id: 'z', type: 'TAKEOUT', displayId: '7', customer: { name: 'B' }, items: [{ name: 'Suco', quantity: 2, unitPrice: { value: 6, currency: 'BRL' }, totalPrice: { value: 12, currency: 'BRL' } }], total: { orderAmount: { value: 12, currency: 'BRL' } }, payments: { pending: { value: 12 }, prepaid: { value: 0 }, methods: [{ type: 'PENDING', method: 'CASH', changeFor: { value: 50 } }] } });
  assert.equal(t.tipo, 'retirada'); assert.equal(t.total, 1200); assert.equal(t.pago_online, 0); assert.equal(t.troco_para, 5000);
  await m.s.fechar();
});

test('custo: a entrada faz a média, a venda guarda o custo do dia e só a gerência vê', async () => {
  const m = await montar(); const id = m.prod('Pudim').id, rota = `/estoque/${id}`;
  await m.admin('POST', `/cadastro/produtos/${id}`, { controla_estoque: true });
  const mexer = (d, status) => m.admin('POST', rota, { chave: chave(), ...d }, status), produto = async () => (await m.admin('GET', '/estoque')).produtos.find((p) => p.id === id), ultimo = async () => (await m.admin('GET', '/estoque')).movimentos[0];
  await mexer({ tipo: 'entrada', qtd: 4 }); assert.equal((await produto()).custo, null); assert.equal((await ultimo()).custo, null); // sem valor: não se sabe
  await mexer({ tipo: 'entrada', qtd: 6, custo: 1800 }); assert.equal((await produto()).custo, 300); // os 4 de antes não tinham custo: vale o que chegou
  await mexer({ tipo: 'entrada', qtd: 10, custo: 4000 }); assert.equal((await produto()).custo, 350); assert.equal((await ultimo()).custo, 4000); // 10 x 3,00 + 40,00, em 20
  const repete = { chave: chave(), tipo: 'entrada', qtd: 1, custo: 9999 }; await m.admin('POST', rota, repete); const media = (await produto()).custo; await m.admin('POST', rota, repete); assert.equal((await produto()).custo, media); // o Wi-Fi repetiu
  assert.equal(media, 809.4762); // (20 x 350 + 9999) / 21
  await m.admin('POST', rota + '/custo', { custo: 350 }); await mexer({ tipo: 'entrada', qtd: 1 }); assert.equal((await produto()).custo, 350); // chegou sem valor: a média fica
  await mexer({ tipo: 'perda', qtd: 2, motivo: 'Caiu' }); assert.equal((await ultimo()).custo, 700); assert.equal((await produto()).custo, 350);
  // A venda guarda o custo do dia, e ele não muda depois. Nem o garçom nem o caixa recebem o custo
  const v = await m.garcom('POST', '/mesas/1/pedido', { chave: chave(), itens: [{ produto_id: id, qtd: 2 }] }), guardado = () => m.s.banco.um('SELECT custo FROM venda_itens WHERE id = ?', v.itens[0].id).custo;
  assert.equal(guardado(), 350); await m.admin('POST', rota + '/custo', { custo: 500 }); assert.equal(guardado(), 350);
  assert.doesNotMatch(JSON.stringify([v, await m.garcom('GET', '/cardapio'), await m.vendedor('GET', `/vendas/${v.id}`)]), /custo/);
  await m.vendedor('POST', rota + '/custo', { custo: 1 }, 403); await m.vendedor('GET', '/estoque', null, 403);
  for (const custo of [-1, 1.5, '300', undefined]) await m.admin('POST', rota + '/custo', { custo }, 400); await mexer({ tipo: 'entrada', qtd: 1, custo: -5 }, 400);
  // Estoque negativo não entra na conta, e custo zero (brinde) é diferente de não saber
  await m.admin('POST', '/ajustes', { estoque_bloquear: '0' }); await mexer({ tipo: 'contagem', qtd: 0 }); await m.garcom('POST', '/mesas/1/pedido', { chave: chave(), itens: [{ produto_id: id, qtd: 3 }] });
  await mexer({ tipo: 'entrada', qtd: 5, custo: 1000 }); assert.equal((await produto()).custo, 200);
  await mexer({ tipo: 'entrada', qtd: 2, custo: 0 }); assert.equal((await produto()).custo, 100); // tinha 2 de 2,00 e vieram 2 de graça
  // Produto sem controle de estoque também tem custo, e dá para apagar
  const lanche = m.prod('X-Burger').id; await m.admin('POST', `/estoque/${lanche}/custo`, { custo: 1100 }); const custoDe = () => m.s.banco.um('SELECT custo FROM produtos WHERE id = ?', lanche).custo;
  assert.equal(custoDe(), 1100); await m.admin('POST', `/estoque/${lanche}/custo`, { custo: null }); assert.equal(custoDe(), null); await m.admin('POST', '/estoque/99999/custo', { custo: 1 }, 404);
  assert.equal(m.s.banco.todos("SELECT detalhe FROM registro WHERE acao = 'mudou o custo' ORDER BY id").at(-1).detalhe, 'X-Burger: de R$ 11,00 para sem custo');
  await m.s.fechar();
});

test('relatório do estoque: compras, custo do que vendeu, sobra, perdas e o que está sem custo', async () => {
  const m = await montar(); const pudim = m.prod('Pudim'), burger = m.prod('X-Burger'), forma = (await m.vendedor('GET', '/cardapio')).formas[0].id;
  await m.admin('POST', '/caixa/abrir', { valor: 0 }).catch(() => {}); await m.admin('POST', `/cadastro/produtos/${pudim.id}`, { controla_estoque: true });
  const mexer = (d) => m.admin('POST', `/estoque/${pudim.id}`, { chave: chave(), ...d }), hoje = m.s.banco.um("SELECT date('now', 'localtime') AS d").d, ver = (de = hoje) => m.admin('GET', `/relatorio/estoque?de=${de}&ate=${de}`);
  const vender = async (itens, desconto = 0) => { const v = await m.vendedor('POST', '/vendas', { chave: chave(), tipo: 'balcao', itens }); if (desconto) m.s.banco.executar('UPDATE vendas SET desconto = ? WHERE id = ?', desconto, v.id); const { falta } = await m.vendedor('GET', `/vendas/${v.id}`); return m.vendedor('POST', `/vendas/${v.id}/pagar`, { chave: chave(), forma_id: forma, recebido: falta }); };
  await mexer({ tipo: 'entrada', qtd: 3 }); await vender([{ produto_id: pudim.id, qtd: 1 }]); // ainda sem custo
  await mexer({ tipo: 'entrada', qtd: 18, custo: 9000 }); await mexer({ tipo: 'perda', qtd: 2, motivo: 'Caiu' }); await mexer({ tipo: 'contagem', qtd: 17 }); // 5,00 cada; tinha 18, faltou 1
  // Um pudim e um X-Burger (sem custo) com desconto: cada um leva a sua parte. A conta cancelada e a aberta não entram
  const conta = pudim.preco + burger.preco, desconto = 420, parte = Math.round(pudim.preco - pudim.preco * desconto / conta); await vender([{ produto_id: pudim.id, qtd: 1 }, { produto_id: burger.id, qtd: 1 }], desconto);
  await m.admin('POST', '/mesas/1/pedido', { chave: chave(), itens: [{ produto_id: pudim.id, qtd: 1 }] }); const c = await vender([{ produto_id: pudim.id, qtd: 1 }]); await m.admin('POST', `/vendas/${c.id ?? c.venda.id}/cancelar`, { motivo: 'Engano' });
  const r = await ver(), linha = r.produtos.find((p) => p.nome === 'Pudim');
  assert.deepEqual(linha, { nome: 'Pudim', qtd: 1, qtd_sem: 1, vendido: parte, sem_custo: pudim.preco, custo: 500, sobra: parte - 500 });
  assert.deepEqual(r.total, { vendido: parte, custo: 500, sobra: parte - 500, sem_custo: pudim.preco + conta - desconto - parte, compras: 9000, compras_sem_valor: 1, perdas: 1500, perdas_sem_custo: 0, estoque: 15 * 500, estoque_sem_custo: 0 });
  assert.deepEqual(r.compras, [{ nome: 'Pudim', qtd: 21, valor: 9000, sem: 1 }]); assert.deepEqual(r.perdas, [{ nome: 'Pudim', qtd: 3, valor: 1500, sem: 0 }]);
  const antes = await ver('2020-01-01'); assert.deepEqual([antes.produtos, antes.compras, antes.perdas, antes.total.sobra, antes.total.estoque], [[], [], [], 0, 7500]);
  await m.vendedor('GET', `/relatorio/estoque?de=${hoje}&ate=${hoje}`, null, 403); await m.admin('GET', '/relatorio/estoque?de=x&ate=y', null, 400);
  await m.s.fechar();
});

test('estoque: baixa na venda, bloqueia, devolve e registra', async () => {
  const m = await montar(); const id = m.prod('Pudim').id;
  await m.admin('POST', `/estoque/${id}`, { chave: chave(), tipo: 'entrada', qtd: 5 }, 400); // ainda não controla
  await m.admin('POST', `/cadastro/produtos/${id}`, { controla_estoque: true, estoque_minimo: 2 });
  await m.vendedor('POST', `/estoque/${id}`, { chave: chave(), tipo: 'entrada', qtd: 5 }, 403);
  await m.admin('POST', `/estoque/${id}`, { chave: chave(), tipo: 'entrada', qtd: 5 });
  const pedir = (qtd, status) => m.garcom('POST', '/mesas/1/pedido', { chave: chave(), itens: [{ produto_id: id, qtd }] }, status);
  const repete = { chave: chave(), tipo: 'entrada', qtd: 1 }; await m.admin('POST', `/estoque/${id}`, repete); await m.admin('POST', `/estoque/${id}`, repete); await m.admin('POST', `/estoque/${id}`, { chave: chave(), tipo: 'perda', qtd: 1, motivo: 'Teste' });
  await pedir(6, 400); const v = await pedir(4);
  const saldo = async () => (await m.garcom('GET', '/cardapio')).produtos.find((p) => p.id === id).estoque;
  assert.equal(await saldo(), 1); await pedir(1); assert.equal(await saldo(), 0); await pedir(1, 400);
  await m.vendedor('POST', `/vendas/${v.id}/itens/${v.itens[0].id}/cancelar`, { motivo: 'Desistiu' }); assert.equal(await saldo(), 4);
  await m.admin('POST', `/vendas/${v.id}/cancelar`, { motivo: 'Engano' }); assert.equal(await saldo(), 5); // não devolve duas vezes
  await m.admin('POST', `/estoque/${id}`, { chave: chave(), tipo: 'perda', qtd: 1 }, 400); await m.admin('POST', `/estoque/${id}`, { chave: chave(), tipo: 'perda', qtd: 1, motivo: 'Caiu' });
  await m.admin('POST', `/estoque/${id}`, { chave: chave(), tipo: 'contagem', qtd: 2 }); const l = await m.admin('GET', '/estoque');
  assert.equal(l.produtos[0].estoque, 2); assert.equal(l.produtos[0].baixo, 1); assert.equal(l.movimentos[0].qtd, -2);
  await m.admin('POST', '/ajustes', { estoque_bloquear: '0' }); await pedir(3); assert.equal(await saldo(), -1);
  await m.s.fechar();
});

test('cópia de segurança com senha volta inteira', async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'rest-')), arq = path.join(pasta, 'restaurante.db');
  const m = await montar({ arquivoBanco: arq, sistema: { escolherPasta: async () => pasta } });
  await m.admin('POST', '/copia/destino', { senha: 'curta' }, 400);
  const c = await m.admin('POST', '/copia/destino', { senha: 'senha-da-copia' }); await m.s.fechar();
  assert.ok(!fs.readFileSync(c.fora).includes('SQLite'));
  assert.throws(() => abrir(c.fora, 'errada', arq + '.restaurar'), /senha/);
  fs.rmSync(arq); abrir(c.fora, 'senha-da-copia', arq + '.restaurar');
  const s = criarServidor({ arquivoBanco: arq, porta: 0 }); assert.equal(s.banco.config().nome_restaurante, 'Teste'); s.banco.fechar(); s.integracoes.parar();
  fs.rmSync(pasta, { recursive: true });
});
