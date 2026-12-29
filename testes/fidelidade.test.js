// Fidelidade e cupons, conversando com o servidor de verdade. Os clientes são inventados.
const test = require('node:test');
const assert = require('node:assert/strict');
const { criarServidor } = require('../servidor/servidor');

let n = 0;
const chave = () => `fid-${String(++n).padStart(8, '0')}`;
async function montar() {
  const papeis = [], s = criarServidor({ arquivoBanco: ':memory:', porta: 0 });
  s.impressao.definirImpressora(async (imp, html) => { papeis.push({ imp, html }); });
  const porta = await s.ouvir();
  const pessoa = () => {
    let cookie = '';
    return async (metodo, rota, corpo, esperado = 200) => {
      const r = await fetch(`http://localhost:${porta}/api${rota}`, { method: metodo, headers: { ...(metodo === 'POST' ? { 'Content-Type': 'application/json' } : {}), cookie }, body: metodo === 'POST' ? JSON.stringify(corpo || {}) : undefined });
      const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0];
      const j = await r.json(); assert.equal(r.status, esperado, `${metodo} ${rota}: ${JSON.stringify(j)}`); return j;
    };
  };
  const api = pessoa();
  const { provisorias } = await api('POST', '/instalar', { nome_restaurante: 'Teste', qtd_mesas: 12, origem_rua: 'Rua do Centro', origem_numero: '10', senha: 'panela azul 11', impressora_caixa: 'Caixa', impressora_cozinha: 'Cozinha', exemplo: true });
  const vendedor = pessoa(), p = provisorias.find((x) => x.nome === 'Vendedor');
  await vendedor('POST', '/entrar', { usuario: p.usuario, senha: p.senha }); await vendedor('POST', '/minha-senha', { senha: 'panela azul 22' });
  await api('POST', '/caixa/abrir', { valor: 0 });
  const card = await api('GET', '/cardapio'), prod = (nome) => card.produtos.find((x) => x.nome === nome), forma = (nome) => card.formas.find((x) => x.nome === nome).id;
  const [bairro] = await api('GET', '/bairros');
  const cliente = async (nome, fim) => (await api('POST', '/clientes', { nome, telefone: `519000000${fim}`, ofertas: true, endereco: { rua: 'Rua Exemplo', numero: '1', bairro_id: bairro.id } }));
  const burger = prod('X-Burger'), lata = prod('Refrigerante lata');
  const itens = (qtd = 1, p = burger) => [{ produto_id: p.id, qtd }];
  const balcao = (mais, esperado) => api('POST', '/vendas', { chave: chave(), tipo: 'balcao', itens: itens(), ...mais }, esperado);
  const pagar = (v) => api('POST', `/vendas/${v.id}/pagar`, { chave: chave(), forma_id: forma('Pix'), recebido: v.falta });
  const pedir = async (mais) => pagar(await balcao(mais)); // vende e recebe
  const ver = (q) => api('GET', '/fidelidade/ver?' + new URLSearchParams({ tipo: 'balcao', subtotal: burger.preco, ...q }));
  const espera = () => new Promise((r) => setTimeout(r, 60));
  return { s, api, vendedor, papeis, prod, forma, bairro, cliente, burger, lata, itens, balcao, pagar, pedir, ver, espera };
}
const CAMPANHA = { pedidos: 3, premio: 'reais', valor: 1000, onde: 'todos', minimo: 0, dias: 15 };

test('campanha: conta os pedidos pagos, dá o prêmio, e o prêmio entra uma vez só', async () => {
  const m = await montar(), c = await m.cliente('Cliente Um', '01'), outro = await m.cliente('Cliente Dois', '02');
  await m.vendedor('POST', '/fidelidade/campanhas', CAMPANHA, 403); // só gestor cria
  await m.api('POST', '/fidelidade/campanhas', CAMPANHA);
  await m.pedir({}); // sem cliente não conta
  await m.pedir({ cliente_id: c.id }); await m.pedir({ cliente_id: c.id });
  await m.balcao({ cliente_id: c.id }); // sem pagar não conta
  let d = await m.vendedor('GET', `/fidelidade/cliente/${c.id}`);
  assert.deepEqual([d.feitos, d.precisa, d.faltam, d.premios.length], [2, 3, 1, 0]);
  const terceira = await m.pedir({ cliente_id: c.id }); await m.espera();
  assert.match(m.papeis.at(-1).html, /GANHOU UM PRÊMIO/);
  d = await m.api('GET', `/fidelidade/cliente/${c.id}`);
  assert.deepEqual([d.feitos, d.faltam, d.premios.length, d.premios[0].texto], [0, 3, 1, 'R$ 10,00 de desconto']);
  const { codigo } = d.premios[0];

  // entra sozinho, a pessoa pode tirar, e não serve para outro cliente
  assert.equal((await m.ver({ cliente: c.id })).cupom.codigo, codigo);
  assert.equal((await m.ver({ cliente: c.id, codigo: '' })).cupom, null);
  assert.equal((await m.ver({ cliente: c.id, subtotal: 500 })).cupom, null); // não gasta R$ 10 num pedido de R$ 5
  assert.equal((await m.ver({ cliente: c.id, subtotal: 500, codigo })).cupom.desconto, 500); // só se mandar
  const alheio = (await m.ver({ cliente: outro.id, codigo })).erro;
  assert.equal(alheio, (await m.ver({ codigo: 'NAOEXISTE' })).erro); assert.equal(alheio, 'Cupom não encontrado. Confira o código.');

  let v = await m.balcao({ cliente_id: c.id, cupom: codigo });
  assert.equal(v.total, m.burger.preco - 1000); assert.equal(v.desconto, 0); assert.equal(v.cupom.desconto, 1000);
  assert.equal((await m.balcao({ cliente_id: c.id, cupom: codigo }, 400)).erro, 'Este cupom já foi usado.');
  assert.equal((await m.ver({ cliente: c.id })).cupom, null);
  // cancelar devolve o prêmio
  await m.api('POST', `/vendas/${v.id}/cancelar`, { motivo: 'Desistiu' });
  v = await m.pedir({ cliente_id: c.id, cupom: codigo }); await m.espera();
  assert.equal(v.status, 'paga'); assert.equal(v.cupom.desconto, 1000);
  assert.match(m.papeis.at(-1).html, /Prêmio fidelidade[\s\S]*-R\$ 10,00[\s\S]*Você já fez 1 de 3 pedidos[\s\S]*\[X\]\[ \]\[ \]/);
  const hoje = v.encerrada_em.slice(0, 10), r = await m.api('GET', `/relatorio?de=${hoje}&ate=${hoje}`); assert.equal(r.resumo.descontos, 1000);
  const [linha] = (await m.api('GET', '/fidelidade')).campanhas; assert.deepEqual([linha.clientes, linha.premios, linha.usados, linha.descontado], [1, 1, 1, 1000]);
  // o prêmio já foi usado: cancelar o pedido que o completou não quebra nada
  await m.api('POST', `/vendas/${terceira.id}/cancelar`, { motivo: 'Erro' });
  assert.equal((await m.api('GET', `/fidelidade/cliente/${c.id}`)).feitos, 1);
  await m.s.fechar();
});

test('cancelar o pedido que completou a campanha tira o prêmio que ninguém usou', async () => {
  const m = await montar(), c = await m.cliente('Cliente Um', '01');
  await m.api('POST', '/fidelidade/campanhas', { ...CAMPANHA, pedidos: 2, minimo: 2000 });
  await m.pedir({ cliente_id: c.id, itens: m.itens(1, m.lata) }); // abaixo do pedido mínimo
  await m.pedir({ cliente_id: c.id }); const v = await m.pedir({ cliente_id: c.id });
  const ver = () => m.api('GET', `/fidelidade/cliente/${c.id}`);
  assert.equal((await ver()).premios.length, 1);
  await m.api('POST', `/vendas/${v.id}/cancelar`, { motivo: 'Erro' });
  let d = await ver(); assert.equal(d.premios.length, 0); assert.equal(d.feitos, 1);
  await m.pedir({ cliente_id: c.id }); d = await ver(); assert.equal(d.premios.length, 1); assert.equal(d.feitos, 0);
  await m.s.fechar();
});

test('cupom: limites, validade, mínimo, onde vale e os quatro prêmios', async () => {
  const m = await montar(), c = await m.cliente('Cliente Um', '01'), c2 = await m.cliente('Cliente Dois', '02');
  const base = { codigo: 'volta 10', premio: 'pct', valor: 10, onde: 'todos', minimo: 0, vale_ate: '', limite: 0, um_por_cliente: false, primeiro_pedido: false };
  const criar = (x, e) => m.api('POST', '/fidelidade/cupons', { ...base, ...x }, e), erro = async (q) => (await m.ver(q)).erro;
  const { id } = await criar(); await criar({ codigo: 'VOLTA10' }, 409);
  await criar({ codigo: 'x' }, 400); await criar({ codigo: 'VELHO', vale_ate: '2020-01-01' }, 400); await criar({ codigo: 'ZERO', valor: 0 }, 400); await criar({ codigo: 'CEM', valor: 101 }, 400);
  assert.equal((await m.ver({ codigo: 'Vólta10' })).cupom.desconto, Math.round(m.burger.preco / 10));
  await m.api('POST', `/fidelidade/cupons/${id}/situacao`, { situacao: 'pausar' }); assert.equal(await erro({ codigo: 'VOLTA10' }), 'Este cupom está desligado.');

  await criar({ codigo: 'UNICO', limite: 1 }); await m.pedir({ cupom: 'UNICO' }); assert.equal(await erro({ codigo: 'UNICO' }), 'Este cupom já acabou.');
  await criar({ codigo: 'POUCO', minimo: 99900 }); assert.match(await erro({ codigo: 'POUCO' }), /a partir de R\$ 999,00/);
  await criar({ codigo: 'CASA', onde: 'delivery' }); assert.match(await erro({ codigo: 'CASA' }), /só no delivery/);
  await criar({ codigo: 'UMSO', um_por_cliente: true }); assert.match(await erro({ codigo: 'UMSO' }), /Escolha o cliente/);
  await m.pedir({ cliente_id: c.id, cupom: 'UMSO' }); assert.match(await erro({ codigo: 'UMSO', cliente: c.id }), /já usou/); assert.equal(await erro({ codigo: 'UMSO', cliente: c2.id }), '');
  await criar({ codigo: 'NOVO', primeiro_pedido: true }); assert.match(await erro({ codigo: 'NOVO', cliente: c.id }), /primeiro pedido/); assert.equal(await erro({ codigo: 'NOVO', cliente: c2.id }), '');
  m.s.banco.executar("INSERT INTO cupons (codigo, premio, valor, vale_ate, criado_em) VALUES ('VENCEU','pct',10,'2026-01-31','2026-01-01')"); assert.equal(await erro({ codigo: 'VENCEU' }), 'Este cupom venceu em 31/01/2026.');

  // produto grátis: uma unidade, sem os adicionais, e some se o produto sair da conta
  await criar({ codigo: 'LATA', premio: 'produto', produto_id: m.lata.id }); assert.match(await erro({ codigo: 'LATA' }), /Coloque Refrigerante lata/);
  let v = await m.balcao({ cupom: 'LATA', itens: [...m.itens(), ...m.itens(2, m.lata)] }); assert.equal(v.cupom.desconto, m.lata.preco); assert.equal(v.total, m.burger.preco + m.lata.preco);
  v = await m.api('POST', `/vendas/${v.id}/itens/${v.itens[1].id}/cancelar`, { motivo: 'Não quis' }); assert.equal(v.cupom.desconto, 0); assert.equal(v.total, m.burger.preco);

  // entrega grátis
  await criar({ codigo: 'FRETE', premio: 'entrega', onde: 'restaurante' }, 400); await criar({ codigo: 'FRETE', premio: 'entrega' });
  const entrega = { chave: chave(), tipo: 'entrega', cliente_id: c.id, endereco_id: c.enderecos[0].id, forma_id: m.forma('Dinheiro'), itens: m.itens(), cupom: 'frete' };
  v = await m.api('POST', '/vendas', entrega); assert.equal(v.taxa_entrega, m.bairro.taxa); assert.equal(v.cupom.desconto, m.bairro.taxa); assert.equal(v.total, m.burger.preco);
  assert.equal((await m.api('POST', '/vendas', entrega)).id, v.id); // Wi-Fi repetiu
  // cupom recusado não deixa venda pela metade
  const quantas = m.s.banco.um('SELECT COUNT(*) AS n FROM vendas').n; await m.balcao({ cupom: 'NADA' }, 400); assert.equal(m.s.banco.um('SELECT COUNT(*) AS n FROM vendas').n, quantas);
  await m.s.fechar();
});

test('mesa: escolher o cliente traz o prêmio, junta com o desconto à mão, e unir mesas leva os dois', async () => {
  const m = await montar(), c = await m.cliente('Cliente Um', '01');
  await m.api('POST', '/fidelidade/campanhas', { ...CAMPANHA, pedidos: 2 }); await m.pedir({ cliente_id: c.id }); await m.pedir({ cliente_id: c.id });
  const mesa = (n, i = m.itens()) => m.api('POST', `/mesas/${n}/pedido`, { chave: chave(), itens: i });
  let v = await mesa(1), b = await mesa(2);
  v = await m.vendedor('POST', `/vendas/${v.id}/cliente`, { cliente_id: c.id }); assert.equal(v.cupom.desconto, 1000); assert.equal(v.cliente.id, c.id);
  v = await m.api('POST', `/vendas/${v.id}/desconto`, { valor: 300 }); assert.equal(v.total, m.burger.preco - 1300); assert.equal(v.cupom.desconto, 1000);
  await m.api('POST', `/vendas/${b.id}/cliente`, { cliente_id: c.id }); // a segunda mesa não ganha o mesmo prêmio
  assert.equal((await m.api('GET', `/vendas/${b.id}`)).cupom, null); await m.api('POST', `/vendas/${b.id}/cliente`, { cliente_id: null });
  v = await m.api('POST', `/vendas/${v.id}/cliente`, { cupom: '' }); assert.equal(v.cupom, null); assert.equal(v.cliente.id, c.id);
  v = await m.api('POST', `/vendas/${v.id}/cliente`, {}); assert.equal(v.cupom.desconto, 1000);
  b = await m.api('POST', '/mesas/1/trocar', { para: 2 }); assert.equal(b.cupom.desconto, 1000); assert.equal(b.cliente.id, c.id); assert.equal(b.total, 2 * m.burger.preco - 1300);
  // com parte paga, tirar o cliente não muda o que já foi recebido
  await m.api('POST', `/vendas/${b.id}/cliente`, { cliente_id: null }); b = await m.api('GET', `/vendas/${b.id}`); assert.equal(b.cupom, null);
  await m.api('POST', `/vendas/${b.id}/pagar`, { chave: chave(), forma_id: m.forma('Pix'), recebido: b.falta - 500 });
  await m.api('POST', `/vendas/${b.id}/cliente`, { cliente_id: c.id }, 400);
  await m.s.fechar();
});

test('nota fiscal: o desconto do cupom entra no desconto', async () => {
  const m = await montar();
  await m.api('POST', '/fidelidade/cupons', { codigo: 'DEZ', premio: 'reais', valor: 1000, onde: 'todos' });
  const v = await m.pedir({ cupom: 'DEZ' }), { valores } = JSON.parse(m.s.banco.um('SELECT dados FROM notas_fiscais WHERE venda_id = ?', v.id).dados);
  assert.equal(valores.desconto, 1000); assert.equal(valores.outras_despesas, 0); assert.equal(valores.total, valores.produtos - 1000);
  await m.s.fechar();
});

test('quem chamar: sugere, cria uma oferta só, respeita quem não quer e esquece quem foi apagado', async () => {
  const m = await montar(), [fiel, sumiu, nao, premio] = [await m.cliente('Fiel Exemplo', '01'), await m.cliente('Sumido Exemplo', '02'), await m.cliente('Nao Exemplo', '03'), await m.cliente('Premio Exemplo', '04')];
  await m.api('POST', '/ajustes', { fid_vezes: '2', fid_dias: '30' });
  for (const c of [fiel, sumiu, nao]) { await m.pedir({ cliente_id: c.id }); await m.pedir({ cliente_id: c.id }); }
  await m.api('POST', '/fidelidade/campanhas', { ...CAMPANHA, pedidos: 2, dias: 60 }); await m.pedir({ cliente_id: premio.id }); await m.pedir({ cliente_id: premio.id });
  const atras = (id, dias) => m.s.banco.executar("UPDATE vendas SET encerrada_em = datetime('now', 'localtime', ?) WHERE cliente_id = ?", `-${dias} days`, id); atras(sumiu.id, 40); atras(premio.id, 10);
  await m.vendedor('POST', `/clientes/${nao.id}/ofertas`, { quer: false }); await m.vendedor('GET', '/fidelidade/sugestoes', null, 403);
  const lista = async () => (await m.api('GET', '/fidelidade/sugestoes')).lista;
  assert.deepEqual((await lista()).map((l) => [l.cliente_id, l.tipo]), [[premio.id, 'premio'], [sumiu.id, 'sumiu'], [fiel.id, 'fiel']]);
  // Quem não foi perguntado nunca aparece, por mais que peça
  const calado = await m.api('POST', '/clientes', { nome: 'Calado Exemplo', telefone: '51900000009' }); assert.equal(calado.ofertas, 0); for (let i = 0; i < 3; i++) await m.pedir({ cliente_id: calado.id });
  assert.equal((await lista()).length, 3); await m.api('POST', `/fidelidade/chamar/${calado.id}`, {}, 409);
  assert.match((await lista())[1].motivo, /Pediu 2 vezes e não pede há 40 dias/);
  const um = await m.api('POST', `/fidelidade/chamar/${sumiu.id}`), dois = await m.api('POST', `/fidelidade/chamar/${sumiu.id}`);
  assert.equal(um.codigo, dois.codigo); assert.match(um.link, /^https:\/\/wa\.me\/5551900000002\?text=/); assert.match(um.mensagem, /Olá, Sumido!.*R\$ 15,00 de desconto.*[\s\S]*não quiser receber/);
  assert.equal((await m.api('POST', `/fidelidade/chamar/${premio.id}`)).codigo, (await m.api('GET', `/fidelidade/cliente/${premio.id}`)).premios[0].codigo);
  await m.api('POST', `/fidelidade/agora-nao/${fiel.id}`); assert.deepEqual(await lista(), []);
  await m.api('POST', `/fidelidade/chamar/${nao.id}`, {}, 409);
  assert.equal((await m.ver({ cliente: sumiu.id })).cupom.desconto, 1500);

  const exp = await m.api('GET', `/clientes/${sumiu.id}/exportar`); assert.equal(exp.fidelidade.cupons[0].codigo, um.codigo);
  await m.pedir({ cliente_id: sumiu.id, cupom: um.codigo }); await m.api('DELETE', `/clientes/${sumiu.id}`);
  assert.equal(m.s.banco.um('SELECT COUNT(*) AS n FROM cupons WHERE cliente_id = ?', sumiu.id).n + m.s.banco.um('SELECT COUNT(*) AS n FROM fidelidade_pedidos WHERE cliente_id = ?', sumiu.id).n, 0);
  assert.equal((await m.ver({ codigo: um.codigo })).erro, 'Cupom não encontrado. Confira o código.');
  await m.s.fechar();
});
