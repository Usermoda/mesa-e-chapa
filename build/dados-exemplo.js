// Dados inventados para as fotos do manual e para o vídeo.
// Quem usa: build/manual.js e build/video/gravar.js

// Nas fotos o relógio marca sempre umas 19h, a hora do movimento. Precisa vir antes de ligar o programa.
const falta = ((19 - new Date().getUTCHours() + 36) % 24) - 12; // quantas horas somar, de -12 a 11
process.env.TZ = `Etc/GMT${falta > 0 ? '-' : '+'}${Math.abs(falta)}`; // neste nome o sinal é ao contrário

// Dados a mais para algumas telas não ficarem vazias
const DADOS = {
  async pedidos(a, quantos) {
    const { produtos, formas } = await a.admin('GET', '/cardapio'), bairros = await a.admin('GET', '/bairros'), id = (n) => produtos.find((x) => x.nome === n).id, feitos = [];
    const nomes = [['Ana Exemplo', 'Rua das Flores', '45', 'X-Salada'], ['Bruno Exemplo', 'Rua do Campo', '210', 'Frango grelhado'], ['Carla Exemplo', 'Rua do Sol', '88', 'X-Burger']];
    for (const [i, [nome, rua, numero, item]] of nomes.slice(0, quantos).entries()) {
      const c = await a.admin('POST', '/clientes', { nome, telefone: `5190000001${i}`, endereco: { rua, numero, bairro_id: bairros[i % bairros.length].id } });
      feitos.push(await a.admin('POST', '/vendas', { chave: `video-pedido-${i}`, tipo: 'entrega', cliente_id: c.id, endereco_id: c.enderecos[0].id, forma_id: formas[1].id, itens: [{ produto_id: id(item), qtd: 1 }, { produto_id: id('Suco natural'), qtd: 1 }] }));
    }
    return { feitos, formas };
  },
  async entregas(a) { const { feitos, formas } = await DADOS.pedidos(a, 3); await a.admin('POST', `/entregas/${feitos[0].id}`, { para: 'rua' }); await a.admin('POST', `/vendas/${feitos[1].id}/pagar`, { chave: 'video-pago-1', forma_id: formas[1].id, recebido: feitos[1].falta }); for (const para of ['rua', 'entregue']) await a.admin('POST', `/entregas/${feitos[1].id}`, { para }); },
  // Um pedido em cada etapa do painel da cozinha
  async cozinha(a) {
    await DADOS.pedidos(a, 1); const lista = await a.admin('GET', '/cozinha'), andar = async (p, ...etapas) => { for (let i = 1; i < etapas.length; i++) await a.admin('POST', `/cozinha/${p.id}`, { de: etapas[i - 1], para: etapas[i] }); };
    await andar(lista[0], 'fazer', 'fazendo'); await andar(lista[3], 'fazer', 'fazendo', 'pronto');
    for (const [p, minutos] of [[lista[0], 16], [lista[1], 9], [lista[2], 6], [lista[3], 12]]) a.servidor.banco.executar("UPDATE envios SET cozinha_em = strftime('%Y-%m-%d %H:%M:%S', cozinha_em, ?) WHERE id = ?", `-${minutos} minutes`, p.id);
  },
  // O motoboy entregou e o caixa ainda não recebeu o dinheiro
  async acertar(a) {
    const { feitos } = await DADOS.pedidos(a, 2), p = await a.admin('POST', '/usuarios', { nome: 'Motoboy', papel: 'motoboy' });
    let cookie = ''; const moto = async (rota, corpo) => { const r = await fetch(a.url + '/api' + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(corpo) }); const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; if (!r.ok) throw new Error(`${rota}: ${(await r.json()).erro}`); };
    await moto('/entrar', { usuario: p.usuario, senha: p.senha }); await moto('/minha-senha', { senha: 'panela azul 44' });
    await moto('/motoboy/sair', { pedidos: [feitos[0].id] }); await moto(`/motoboy/${feitos[0].id}`, { resultado: 'entregue' });
  },
  // Pedido feito por um cliente no cardápio online, esperando alguém aceitar
  async online(a) {
    await a.admin('POST', '/ajustes', { online_ligado: '1', online_horarios: JSON.stringify(Array.from({ length: 7 }, () => [['00:00', '00:00']])) });
    const loja = `http://localhost:${a.servidor.publico.porta()}/api`, { produtos, bairros, formas } = await (await fetch(loja + '/loja')).json(), p = produtos.find((x) => x.nome === 'X-Salada'), b = bairros[0];
    const r = await fetch(loja + '/pedidos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chave: 'manual-online-1', tipo: 'entrega', nome: 'Ana Exemplo', telefone: '(51) 90000-0010', endereco: { rua: 'Rua das Flores', numero: '45', bairro_id: b.id, complemento: '', referencia: '' }, forma_id: formas[0].id, troco_para: 0, recado: '', itens: [{ produto_id: p.id, qtd: 1, opcoes: [], obs: '' }], total: p.preco + b.taxa }) });
    if (!r.ok) throw new Error((await r.json()).erro);
  },
  async cupons(a) {
    await a.admin('POST', '/fidelidade/cupons', { codigo: 'VOLTA10', premio: 'reais', valor: 1000, onde: 'todos', minimo: 4000, um_por_cliente: true });
    await a.admin('POST', '/fidelidade/cupons', { codigo: 'PRIMEIRO', premio: 'entrega', valor: 0, onde: 'delivery', minimo: 0, primeiro_pedido: true });
  },
  // Uma matriz com duas filiais que já mandaram os números de hoje
  async lojas(a) {
    await DADOS.vendas(a); await a.admin('POST', '/ajustes', { tipo_loja: 'matriz', nome_loja: 'Centro' });
    const { banco } = a.servidor, d = new Date(), z = (n) => String(n).padStart(2, '0'), dia = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`, agora = `${dia} ${z(d.getHours())}:${z(d.getMinutes())}:00`;
    for (const [nome, vendas, total, qtd] of [['Praia', 31, 142000, 24], ['Bairro Novo', 18, 86500, 13]]) {
      const { id } = await a.admin('POST', '/lojas', { nome, cardapio: true });
      banco.executar('UPDATE lojas SET visto_em = ?, situacao = ? WHERE id = ?', agora, JSON.stringify({ caixa_aberto: true, abertas: 3, estoque: [] }), id);
      banco.executar('INSERT INTO loja_dias (loja_id, dia, vendas, total, entregas, descontos, detalhe) VALUES (?,?,?,?,0,0,?)', id, dia, vendas, total, JSON.stringify({ formas: [['Pix', total]], produtos: [['X-Burger', qtd, qtd * 2500], ['Suco natural', 9, 9000]] }));
    }
  },
  async rota(a) { await DADOS.pedidos(a, 2); },
  // Compras, perdas e vendas de produtos com custo
  async custos(a) {
    const { produtos } = await a.admin('GET', '/cardapio'), id = (n) => produtos.find((x) => x.nome === n).id, lata = id('Refrigerante lata');
    for (const [nome, custo] of [['X-Burger', 1150], ['X-Bacon', 1400], ['X-Salada', 1250], ['Suco natural', 350], ['À la minuta', 1600]]) await a.admin('POST', `/estoque/${id(nome)}/custo`, { custo });
    await a.admin('POST', `/estoque/${lata}`, { chave: 'manual-compra-1', tipo: 'entrada', qtd: 48, custo: 14400 }); await a.admin('POST', `/estoque/${lata}`, { chave: 'manual-perda-1', tipo: 'perda', qtd: 2, motivo: 'Amassou' }); await DADOS.vendas(a);
  },
  async vendas(a) {
    const { produtos, formas } = await a.admin('GET', '/cardapio'), id = (n) => produtos.find((x) => x.nome === n).id;
    for (const [i, [nome, qtd, forma]] of [['X-Burger', 6, 0], ['X-Bacon', 4, 1], ['Batata frita', 5, 2], ['Suco natural', 7, 1], ['À la minuta', 3, 3], ['X-Salada', 2, 0]].entries()) {
      const v = await a.admin('POST', '/vendas', { chave: `video-venda-${i}`, tipo: 'balcao', itens: [{ produto_id: id(nome), qtd }] }); await a.admin('POST', `/vendas/${v.id}/pagar`, { chave: `video-paga-${i}`, forma_id: formas[forma].id, recebido: v.falta });
    }
  },
};
module.exports = DADOS;
