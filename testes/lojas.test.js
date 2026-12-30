// Matriz e filiais: dois programas de verdade conversando, cada um com o seu banco
const test = require('node:test');
const assert = require('node:assert/strict');
const { criarServidor } = require('../servidor/servidor');
const { lerEndereco, procurar, vizinhos } = require('../servidor/rede');

const SENHA = 'panela azul 11';
async function loja(t, dados = {}) {
  const s = criarServidor({ arquivoBanco: ':memory:', porta: 0 }); s.impressao.definirImpressora(async () => {});
  const url = `http://localhost:${await s.ouvir()}`; t.after(() => s.fechar()); let cookie = '';
  const api = async (metodo, rota, corpo, cabecas = {}) => {
    const r = await fetch(url + '/api' + rota, { method: metodo, headers: { cookie, ...(metodo === 'POST' ? { 'Content-Type': 'application/json' } : {}), ...cabecas }, body: metodo === 'POST' ? JSON.stringify(corpo || {}) : undefined });
    const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.erro), { status: r.status }); return j;
  };
  await api('POST', '/instalar', { nome_restaurante: 'Lancheria Exemplo', qtd_mesas: 5, origem_rua: 'Rua do Centro', origem_numero: '10', loja_cidade: 'Porto Exemplo', loja_uf: 'RS', senha: SENHA, exemplo: true, ...dados });
  let k = 0;
  const vender = async (nome, qtd = 1) => {
    const c = await api('GET', '/cardapio'); if (!(await api('GET', '/caixa'))) await api('POST', '/caixa/abrir', { valor: 0 });
    const v = await api('POST', '/vendas', { chave: `venda-${++k}-teste`, tipo: 'balcao', itens: [{ produto_id: c.produtos.find((p) => p.nome === nome).id, qtd }] });
    await api('POST', `/vendas/${v.id}/pagar`, { chave: `pagar-${k}-teste`, forma_id: c.formas[1].id, recebido: v.falta }); return v;
  };
  return { s, url, api, vender, banco: s.banco };
}
const hoje = () => { const d = new Date(), z = (n) => String(n).padStart(2, '0'), x = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; return `de=${x}&ate=${x}`; };
// O código que a matriz cria leva o endereço da rede. No teste, os dois programas estão neste computador
const comEndereco = (codigo, url) => { const [, chave] = JSON.parse(Buffer.from(codigo.slice(5), 'base64url')); return 'MCF1.' + Buffer.from(JSON.stringify([url, chave])).toString('base64url'); };
async function ligadas(t, opcoes = {}) {
  const m = await loja(t, { tipo_loja: 'matriz', nome_loja: 'Centro' }), f = await loja(t, { tipo_loja: 'filial', nome_loja: 'x', ...opcoes.filial });
  const criada = await m.api('POST', '/lojas', { nome: 'Praia', cardapio: true, ...opcoes.loja });
  return { m, f, criada, codigo: comEndereco(criada.codigo, m.url) };
}

test('a filial manda os totais e a matriz vê todas as lojas', async (t) => {
  const { m, f, codigo } = await ligadas(t, { loja: { cardapio: false } });
  await m.vender('X-Burger'); await f.vender('X-Burger', 2); const cancelada = await f.vender('Pudim');
  const estado = await f.api('POST', '/matriz', { codigo: codigo.slice(0, 20) + '\n ' + codigo.slice(20) }); // colado com quebra de linha
  assert.equal(estado.ligada, true); assert.equal(estado.nome, 'Centro'); assert.equal(estado.erro, ''); assert.equal(f.banco.config().nome_loja, 'Praia');

  let r = await m.api('GET', '/lojas?' + hoje());
  const preco = (await m.api('GET', '/cardapio')).produtos.find((p) => p.nome === 'X-Burger').preco;
  assert.deepEqual(r.lojas.map((l) => [l.nome, l.resumo.vendas, l.caixa_aberto]), [['Centro', 1, true], ['Praia', 2, true]]);
  assert.equal(r.total.resumo.total, r.lojas[0].resumo.total + r.lojas[1].resumo.total); assert.deepEqual(r.total.produtos[0], { nome: 'X-Burger', qtd: 3, total: preco * 3 });
  // Os números da tela Lojas são os mesmos do relatório da própria loja
  const relatorio = await f.api('GET', '/relatorio?' + hoje()); assert.deepEqual(r.lojas[1].resumo, relatorio.resumo);

  // Venda cancelada depois sai da soma no envio seguinte
  await f.api('POST', `/vendas/${cancelada.id}/cancelar`, { motivo: 'Teste' }); await f.api('POST', '/matriz/agora');
  r = await m.api('GET', '/lojas?' + hoje()); assert.equal(r.lojas[1].resumo.vendas, 1);
  const uma = await m.api('GET', `/lojas/${r.lojas[1].id}?` + hoje()); assert.equal(uma.formas[0].total, preco * 2); assert.match(uma.endereco, /Rua do Centro, 10, Porto Exemplo - RS/);

  // Quem vê: a filial não vê as outras, e o atendente da matriz também não
  await assert.rejects(f.api('GET', '/lojas?' + hoje()), /não é a matriz/);
  // O envio das filiais não conta como alguém mexendo aqui: senão a matriz nunca se atualizaria sozinha
  assert.equal((await f.api('GET', '/ajustes')).config.matriz_chave, undefined, 'a chave não sai do servidor');
});

test('nenhum dado de cliente vai para a matriz', async (t) => {
  const { m, f, codigo } = await ligadas(t); const b = (await f.api('GET', '/bairros'))[0];
  const c = await f.api('POST', '/clientes', { nome: 'Pessoa Inventada', telefone: '51900000000', endereco: { rua: 'Rua Secreta', numero: '1', bairro_id: b.id } }), cardapio = await f.api('GET', '/cardapio');
  await f.api('POST', '/vendas', { chave: 'entrega-1-teste', tipo: 'entrega', cliente_id: c.id, endereco_id: c.enderecos[0].id, forma_id: cardapio.formas[0].id, itens: [{ produto_id: cardapio.produtos[0].id, qtd: 1 }] });
  await f.api('POST', '/matriz', { codigo });
  const tudo = JSON.stringify([m.banco.todos('SELECT * FROM lojas'), m.banco.todos('SELECT * FROM loja_dias')]);
  assert.doesNotMatch(tudo, /Pessoa Inventada|51900000000|Rua Secreta/);
});

test('cardápio da matriz: chega, atualiza, trava aqui e volta a ser da loja', async (t) => {
  const { m, f, codigo } = await ligadas(t), achar = async (x, nome) => (await x.api('GET', '/ajustes')).produtos.find((p) => p.nome === nome);
  const antes = await achar(f, 'X-Burger'), soDaqui = (await f.api('POST', '/cadastro/produtos', { nome: 'Doce da Praia', preco: 900, categoria_id: antes.categoria_id })).id;
  const daMatriz = await achar(m, 'X-Burger'); await m.api('POST', `/cadastro/produtos/${daMatriz.id}`, { preco: 4321 });
  await m.api('POST', `/produtos/${daMatriz.id}/foto`, { imagem: 'data:image/png;base64,iVBORw0KGgo=' });
  await m.api('POST', '/cadastro/opcoes', { nome: 'Molho da casa', preco: 200, produto_id: daMatriz.id });
  await f.api('POST', '/matriz', { codigo });

  let aqui = await achar(f, 'X-Burger'); assert.equal(aqui.id, antes.id, 'produto de mesmo nome é aproveitado, para não perder o histórico'); assert.equal(aqui.preco, 4321); assert.match(aqui.foto, /^[0-9a-f]{12}$/);
  assert.equal(f.banco.um('SELECT COUNT(*) AS n FROM produto_fotos').n, 1);
  const nomes = (await f.api('GET', '/ajustes')).produtos.map((p) => p.nome); assert.equal(new Set(nomes).size, nomes.length, 'nada repetido'); assert.ok(nomes.includes('Doce da Praia'));
  assert.equal((await f.api('GET', '/cardapio')).opcoes.find((o) => o.nome === 'Molho da casa').produto_id, antes.id);

  // O custo é de cada loja: a filial pode pôr o dela num produto da matriz, e o da matriz não vai para lá
  await m.api('POST', `/estoque/${daMatriz.id}/custo`, { custo: 1111 }); await f.api('POST', '/matriz/agora'); assert.equal((await achar(f, 'X-Burger')).custo, null);
  await f.api('POST', `/estoque/${aqui.id}/custo`, { custo: 2222 }); await f.api('POST', '/matriz/agora'); assert.equal((await achar(f, 'X-Burger')).custo, 2222);
  // Na filial: estoque e "tem hoje" mudam; nome, preço, foto e apagar, não
  const rota = `/cadastro/produtos/${aqui.id}`;
  await f.api('POST', rota, { disponivel: false, controla_estoque: true, estoque_minimo: 5, nome: 'X-Burger' });
  await assert.rejects(f.api('POST', rota, { preco: 1 }), /vem da matriz/); await assert.rejects(f.api('POST', rota, { nome: 'Outro' }), /vem da matriz/);
  await assert.rejects(f.api('DELETE', rota), /vem da matriz/); await assert.rejects(f.api('DELETE', `/produtos/${aqui.id}/foto`), /vem da matriz/);
  await f.api('POST', `/cadastro/produtos/${soDaqui}`, { preco: 950 });

  // Mudou na matriz: chega no próximo envio, sem mexer no que é da filial
  await m.api('POST', `/cadastro/produtos/${daMatriz.id}`, { nome: 'X-Burger Especial' }); const pudim = await achar(m, 'Pudim'); await m.api('DELETE', `/cadastro/produtos/${pudim.id}`);
  await f.api('POST', '/matriz/agora'); aqui = await achar(f, 'X-Burger Especial'); assert.deepEqual([aqui.id, aqui.disponivel, aqui.estoque_minimo], [antes.id, 0, 5]);
  assert.equal(await achar(f, 'Pudim'), undefined); assert.ok(await achar(f, 'Doce da Praia'));

  // Com preço próprio, o preço da filial fica
  const { id } = m.banco.um('SELECT id FROM lojas'); await m.api('POST', `/lojas/${id}`, { nome: 'Praia', cardapio: true, preco_proprio: true }); await f.api('POST', '/matriz/agora');
  await f.api('POST', rota, { preco: 5000 }); await m.api('POST', `/cadastro/produtos/${daMatriz.id}`, { preco: 100 }); await f.api('POST', '/matriz/agora'); assert.equal((await achar(f, 'X-Burger Especial')).preco, 5000);

  // Desligou: o cardápio continua e volta a ser só da loja
  await f.api('DELETE', '/matriz'); await f.api('POST', rota, { nome: 'Meu X' }); assert.ok(await achar(f, 'Meu X')); assert.equal(f.banco.config().matriz_chave, '');
});

test('código errado, trocado, da mesma loja, e matriz fora do ar', async (t) => {
  const { m, f, criada, codigo } = await ligadas(t);
  await assert.rejects(f.api('POST', '/matriz', { codigo: codigo.slice(0, 40) }), /não está completo/);
  await assert.rejects(f.api('POST', '/matriz', { codigo: 'MCF1.' + Buffer.from(JSON.stringify(['http://exemplo.com', 'x'.repeat(43)])).toString('base64url') }), /não serve/);
  await assert.rejects(m.api('POST', '/lojas', { nome: 'praia' }), /Já existe/);
  // Sem a chave certa ninguém manda nem lê nada
  for (const chave of [{}, { Authorization: 'Bearer ' + 'x'.repeat(43) }]) await assert.rejects(m.api('GET', '/filial/cardapio', undefined, { ...chave, cookie: '' }), { status: 401 });
  // Usar na própria matriz
  const chave = JSON.parse(Buffer.from(codigo.slice(5), 'base64url'))[1];
  await assert.rejects(m.api('POST', '/filial/enviar', { loja_id: m.banco.config().loja_id }, { Authorization: 'Bearer ' + chave }), /desta mesma loja/);
  await f.api('POST', '/matriz', { codigo });
  // Código novo: o antigo para na hora, e a filial continua vendendo
  const novo = await m.api('POST', `/lojas/${criada.id}/codigo`); const parou = await f.api('POST', '/matriz/agora'); assert.match(parou.erro, /código novo/); await f.vender('X-Burger');
  await f.api('POST', '/matriz', { codigo: comEndereco(novo.codigo, m.url) }); assert.equal((await m.api('GET', '/lojas?' + hoje())).lojas[1].resumo.vendas, 1);
  // Matriz desligada
  f.banco.salvarConfig({ matriz_endereco: 'http://127.0.0.1:1' }); assert.match((await f.api('POST', '/matriz/agora')).erro, /não respondeu/); await f.vender('X-Burger');
});

test('só o Admin liga lojas, e o gestor da matriz vê todas', async (t) => {
  const m = await loja(t, { tipo_loja: 'matriz', nome_loja: 'Centro' }), entrar = async (papel) => {
    const p = await m.api('POST', '/usuarios', { nome: 'Pessoa ' + papel, papel }), r = await fetch(m.url + '/api/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: p.usuario, senha: p.senha }) });
    const c = r.headers.get('set-cookie').split(';')[0], s = await fetch(m.url + '/api/minha-senha', { method: 'POST', headers: { cookie: c, 'Content-Type': 'application/json' }, body: JSON.stringify({ senha: 'panela azul 77' }) }); return { cookie: s.headers.get('set-cookie').split(';')[0] };
  };
  const gestor = await entrar('gestor'), atendente = await entrar('atendente');
  assert.equal((await m.api('GET', '/lojas?' + hoje(), undefined, gestor)).lojas.length, 1);
  await assert.rejects(m.api('POST', '/lojas', { nome: 'Praia' }, gestor), { status: 403 }); await assert.rejects(m.api('POST', '/ajustes', { tipo_loja: 'unica' }, gestor), /Só o Admin/);
  await assert.rejects(m.api('GET', '/lojas?' + hoje(), undefined, atendente), { status: 403 });
});

test('o envio da filial não impede a matriz de se atualizar sozinha', async (t) => {
  const { m, f, codigo } = await ligadas(t); await f.api('POST', '/matriz', { codigo });
  await new Promise((ok) => setTimeout(ok, 400)); await f.api('POST', '/matriz/agora'); assert.equal(m.s.parado(0.005), true);
});

test('achar o computador principal na rede', async (t) => {
  const m = await loja(t), porta = new URL(m.url).port;
  const achados = await procurar({ porta, ips: ['127.0.0.1', '127.0.0.2'] }); assert.equal(achados[0].nome, 'Lancheria Exemplo'); assert.equal(achados[0].id, m.banco.config().loja_id);
  assert.deepEqual(await procurar({ porta: 1, ips: ['127.0.0.1'] }), []);
  // Quem pergunta pela internet não recebe o nome nem o número da loja
  const fora = await (await fetch(m.url + '/api/prova', { headers: { 'cf-ray': 'x' } })).json(); assert.deepEqual(Object.keys(fora).sort(), ['programa', 'prova']);
  const ips = vizinhos({ a: [{ family: 'IPv4', internal: false, address: '192.168.0.7' }] }); assert.equal(ips.length, 253); assert.ok(!ips.includes('192.168.0.7'));
  assert.equal(lerEndereco(' 192.168.0.10 '), 'http://192.168.0.10:8090'); assert.equal(lerEndereco('http://192.168.0.10:9000/baixar'), 'http://192.168.0.10:9000'); assert.equal(lerEndereco('pedidos.exemplo.com.br'), 'https://pedidos.exemplo.com.br');
  for (const ruim of ['', '192.168.0.300', 'http://exemplo.com']) assert.throws(() => lerEndereco(ruim), /Endereço inválido/);
});
