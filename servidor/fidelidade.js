// =====================================================================
// FIDELIDADE E CUPONS
//
//   CAMPANHA = "a cada 5 pedidos, o cliente ganha R$ 10,00 de desconto".
//   CUPOM    = um código que dá desconto. Tem três tipos:
//     - de todos: o dono cria e divulga (cliente_id vazio);
//     - prêmio:   nasce sozinho quando o cliente completa a campanha;
//     - oferta:   nasce quando o dono chama um cliente em "Quem chamar".
//   Prêmio e oferta têm dono (cliente_id) e valem uma vez só.
//
// Regra geral: um cupom por venda, e a conta do desconto é feita SÓ aqui.
// A tela mostra o que este arquivo respondeu, e a venda confere de novo ao gravar.
// =====================================================================
const crypto = require('node:crypto');
const { agora } = require('./banco');
const { Aviso, exigir, texto, inteiro, reais } = require('./util');

const PREMIOS = ['reais', 'pct', 'entrega', 'produto'], ONDE = ['todos', 'delivery', 'restaurante'];
const NAO_ACHEI = 'Cupom não encontrado. Confira o código.'; // o mesmo texto para cupom de outra pessoa: não contamos que ele existe
const dia = (mais = 0) => { const d = new Date(); d.setDate(d.getDate() + mais); return agora(d).slice(0, 10); };
const dataBr = (d) => d.slice(0, 10).split('-').reverse().join('/');
// "Volta 10" e "volta10" são o mesmo código
const limpar = (c) => String(c ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const lugar = (tipo) => (['entrega', 'retirada'].includes(tipo) ? 'delivery' : 'restaurante');
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

function criarFidelidade(banco, temModulo = () => true) {
  const { um, todos, executar, transacao } = banco;
  const produto = (id) => um('SELECT nome, preco FROM produtos WHERE id = ?', id);

  // "R$ 10,00 de desconto", "10% de desconto", "entrega grátis" ou "1 Refrigerante lata grátis"
  const descrever = (r) => ({ reais: () => `${reais(r.valor)} de desconto`, pct: () => `${r.valor}% de desconto`, entrega: () => 'entrega grátis',
    produto: () => `1 ${produto(r.produto_id)?.nome || 'produto'} grátis` })[r.premio]();

  // ---------- A conta do desconto, em centavos ----------
  // pedido = { subtotal, taxa, itens: [{ produto_id, preco }] }
  function calcular(regra, { subtotal, taxa = 0, itens = [] }) {
    if (subtotal < regra.minimo) return 0;
    if (regra.premio === 'reais') return Math.min(regra.valor, subtotal);
    if (regra.premio === 'pct') return Math.round(subtotal * regra.valor / 100);
    if (regra.premio === 'entrega') return taxa;
    // Produto grátis: uma unidade, sem contar os adicionais
    const precos = itens.filter((i) => i.produto_id === regra.produto_id && !i.cancelado_em).map((i) => i.preco);
    return precos.length ? Math.min(...precos, produto(regra.produto_id)?.preco ?? Infinity) : 0;
  }

  // Quantas vendas usam o cupom. Venda cancelada não conta, então o cupom volta a valer sozinho.
  const usos = (cupomId, menosVenda = 0) => um("SELECT COUNT(*) AS n FROM vendas WHERE cupom_id = ? AND status <> 'cancelada' AND id <> ?", cupomId, menosVenda).n;

  // ---------- Conferir um código ----------
  // Devolve { cupom_id, codigo, nome, texto, premio, desconto, regra } ou para com um Aviso que já pode ir para a tela.
  // venda_id = a venda que está usando, para ela não contar contra si mesma.
  // telefone = pedido do cardápio online de quem talvez ainda não tenha cadastro: os outros pedidos à espera com o mesmo número também contam
  function conferir({ codigo, cliente_id = null, telefone = '', tipo, subtotal, taxa = 0, itens = [], venda_id = 0 }) {
    const c = um("SELECT * FROM cupons WHERE codigo = ? AND situacao <> 'apagado'", limpar(codigo));
    exigir(c && (!c.cliente_id || c.cliente_id === cliente_id), NAO_ACHEI);
    exigir(c.situacao === 'ligado', 'Este cupom está desligado.');
    exigir(!c.vale_ate || c.vale_ate >= dia(), `Este cupom venceu em ${dataBr(c.vale_ate)}.`);
    exigir(!c.limite || usos(c.id, venda_id) < c.limite, c.cliente_id ? 'Este cupom já foi usado.' : 'Este cupom já acabou.');
    exigir(c.onde === 'todos' || c.onde === lugar(tipo), c.onde === 'delivery' ? 'Este cupom vale só no delivery.' : 'Este cupom vale só no restaurante.');
    exigir(c.premio !== 'entrega' || tipo === 'entrega', 'Este cupom vale só para entrega.');
    if (!c.cliente_id && (c.um_por_cliente || c.primeiro_pedido)) {
      exigir(cliente_id || telefone, 'Escolha o cliente para usar este cupom.');
      const antes = (mais, ...p) => um(`SELECT 1 FROM vendas WHERE (cliente_id = ? OR (origem = 'online' AND cliente_telefone <> '' AND cliente_telefone = ?)) AND status <> 'cancelada' AND id <> ? ${mais}`, cliente_id, telefone, venda_id, ...p);
      exigir(!c.primeiro_pedido || !antes(''), 'Este cupom vale só no primeiro pedido.');
      exigir(!c.um_por_cliente || !antes('AND cupom_id = ?', c.id), 'Este cliente já usou este cupom.');
    }
    exigir(subtotal >= c.minimo, `Este cupom vale em pedidos a partir de ${reais(c.minimo)}.`);
    const desconto = calcular(c, { subtotal, taxa, itens });
    exigir(c.premio !== 'produto' || desconto > 0, `Coloque ${produto(c.produto_id)?.nome || 'o produto'} no pedido para usar este cupom.`);
    const nome = c.campanha_id ? 'Prêmio fidelidade' : `Cupom ${c.codigo}`, frase = descrever(c);
    return { cupom_id: c.id, codigo: c.codigo, nome, texto: frase, premio: !!c.campanha_id, desconto,
      regra: { codigo: c.codigo, nome, texto: frase, campanha: !!c.campanha_id, premio: c.premio, valor: c.valor, produto_id: c.produto_id, minimo: c.minimo } };
  }

  // ---------- O cupom dentro da venda ----------
  // A regra é copiada para a venda: mudar o cupom depois não mexe em conta que já está aberta.
  // quem = { cliente_id, telefone } do pedido online, que só ganha cliente quando o restaurante aceita
  function porNaVenda(v, codigo, quem = null) {
    if (!codigo) return executar('UPDATE vendas SET cupom_id = NULL, cupom_regra = NULL, cupom_valor = 0 WHERE id = ?', v.id);
    const c = conferir({ codigo, cliente_id: v.cliente_id ?? quem?.cliente_id, telefone: quem?.telefone, tipo: v.tipo, subtotal: v.subtotal, taxa: v.taxa_entrega, itens: v.itens, venda_id: v.id });
    return executar('UPDATE vendas SET cupom_id = ?, cupom_regra = ? WHERE id = ?', c.cupom_id, JSON.stringify(c.regra), v.id);
  }
  // Para vendas.ler(): { id, codigo, nome, texto, premio, desconto } ou null
  function daVenda(v) {
    if (!v.cupom_id) return null;
    const r = JSON.parse(v.cupom_regra);
    return { id: v.cupom_id, codigo: r.codigo, nome: r.nome, texto: r.texto, premio: r.campanha,
      desconto: v.status === 'aberta' ? calcular(r, { subtotal: v.subtotal, taxa: v.taxa_entrega, itens: v.itens }) : v.cupom_valor };
  }

  // ---------- O que um cliente tem ----------
  const guardados = (clienteId) => todos(`SELECT c.* FROM cupons c WHERE c.cliente_id = ? AND c.situacao = 'ligado' AND (c.vale_ate = '' OR c.vale_ate >= ?)
    AND NOT EXISTS (SELECT 1 FROM vendas v WHERE v.cupom_id = c.id AND v.status <> 'cancelada') ORDER BY c.vale_ate = '', c.vale_ate, c.id`, clienteId, dia());
  const ligadas = () => (temModulo('fidelidade') ? todos("SELECT * FROM campanhas WHERE situacao = 'ligada' ORDER BY id") : []);
  const contados = (campanhaId, clienteId) => um('SELECT COUNT(*) AS n FROM fidelidade_pedidos WHERE campanha_id = ? AND cliente_id = ? AND cupom_id IS NULL', campanhaId, clienteId).n;

  // { feitos, precisa, faltam, ganha } da campanha mais perto do prêmio, mais a lista de prêmios guardados
  function doCliente(clienteId) {
    const campanhas = ligadas().map((c) => { const feitos = contados(c.id, clienteId); return { id: c.id, feitos, precisa: c.pedidos, faltam: Math.max(1, c.pedidos - feitos), ganha: descrever(c), onde: c.onde, minimo: c.minimo }; })
      .sort((a, b) => a.faltam - b.faltam);
    const { feitos = 0, precisa = 0, faltam = 0, ganha = '' } = campanhas[0] || {};
    return { feitos, precisa, faltam, ganha, campanhas, premios: guardados(clienteId).map((c) => ({ codigo: c.codigo, texto: descrever(c), vale_ate: c.vale_ate, minimo: c.minimo, premio: !!c.campanha_id })) };
  }

  // Para a tela do caixa e do delivery, enquanto o pedido é montado.
  // codigo ausente = escolhe sozinho o melhor prêmio; '' = a pessoa não quer usar; 'X' = tenta esse código.
  function ver({ codigo, cliente_id = null, ...pedido }) {
    const cliente = cliente_id ? doCliente(cliente_id) : null;
    const tentar = (c) => conferir({ ...pedido, codigo: c, cliente_id }), limpo = ({ regra, ...r }) => r;
    if (codigo) { try { return { cliente, cupom: limpo(tentar(codigo)), erro: '' }; } catch (e) { if (!(e instanceof Aviso)) throw e; return { cliente, cupom: null, erro: e.message }; } }
    if (codigo === '' || !cliente) return { cliente, cupom: null, erro: '' };
    const bons = [];
    for (const p of cliente.premios) {
      try {
        const c = tentar(p.codigo);
        // Prêmio de R$ 10 num pedido de R$ 6 jogaria R$ 4 fora: nesse caso só entra se a pessoa mandar usar
        if (c.desconto > 0 && !(c.regra.premio === 'reais' && c.desconto < c.regra.valor)) bons.push(limpo(c));
      } catch (e) { if (!(e instanceof Aviso)) throw e; }
    }
    return { cliente, cupom: bons.sort((a, b) => b.desconto - a.desconto)[0] || null, erro: '' };
  }

  // ---------- Contar pedidos e dar prêmios ----------
  const vale = (campanha, v) => (campanha.onde === 'todos' || campanha.onde === lugar(v.tipo)) && v.subtotal >= campanha.minimo;
  const conta = (v) => !!v.cliente_id && !v.canal && v.total > 0; // pedido de iFood e pedido de graça não contam

  // Código curto e fácil de ditar: sem 0, O, 1, I e L
  function codigoNovo(comeco) {
    const letras = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    for (;;) {
      const c = comeco + Array.from({ length: 5 }, () => letras[crypto.randomInt(letras.length)]).join('');
      if (!um('SELECT 1 FROM cupons WHERE codigo = ?', c)) return c;
    }
  }
  const criarPessoal = (comeco, clienteId, campanhaId, r, dias) => executar(`INSERT INTO cupons (codigo, premio, valor, produto_id, onde, minimo, vale_ate, limite, um_por_cliente, cliente_id, campanha_id, criado_em)
    VALUES (?,?,?,?,?,?,?,1,1,?,?,?)`, codigoNovo(comeco), r.premio, r.valor, r.produto_id ?? null, r.onde ?? 'todos', r.minimo ?? 0, dias ? dia(dias) : '', clienteId, campanhaId, agora()).id;

  // A venda foi paga
  function contar(v) {
    if (!conta(v)) return;
    for (const c of ligadas()) {
      if (!vale(c, v)) continue;
      executar('INSERT OR IGNORE INTO fidelidade_pedidos (venda_id, campanha_id, cliente_id) VALUES (?,?,?)', v.id, c.id, v.cliente_id);
      while (contados(c.id, v.cliente_id) >= c.pedidos) {
        const premio = criarPessoal('P', v.cliente_id, c.id, c, c.dias);
        executar(`UPDATE fidelidade_pedidos SET cupom_id = ? WHERE campanha_id = ? AND venda_id IN
          (SELECT venda_id FROM fidelidade_pedidos WHERE campanha_id = ? AND cliente_id = ? AND cupom_id IS NULL ORDER BY venda_id LIMIT ?)`, premio, c.id, c.id, v.cliente_id, c.pedidos);
      }
    }
  }
  // A venda paga foi cancelada: o pedido deixa de contar. O prêmio que ela completou some, a não ser que já tenha sido usado.
  function descontar(vendaId) {
    for (const l of todos('SELECT campanha_id, cupom_id FROM fidelidade_pedidos WHERE venda_id = ?', vendaId)) {
      if (l.cupom_id && usos(l.cupom_id)) continue;
      if (l.cupom_id) {
        executar("UPDATE cupons SET situacao = 'apagado' WHERE id = ?", l.cupom_id);
        executar('UPDATE fidelidade_pedidos SET cupom_id = NULL WHERE cupom_id = ?', l.cupom_id);
      }
      executar('DELETE FROM fidelidade_pedidos WHERE venda_id = ? AND campanha_id = ?', vendaId, l.campanha_id);
    }
  }

  // ---------- O que sai no papel do cliente ----------
  function papel(v) {
    if (!v.cliente_id || v.canal || v.status === 'cancelada') return [];
    if (v.status === 'paga') { // este pedido completou a campanha?
      const p = um('SELECT c.* FROM fidelidade_pedidos f JOIN cupons c ON c.id = f.cupom_id WHERE f.venda_id = ? ORDER BY c.id DESC LIMIT 1', v.id);
      if (p) return ['VOCÊ GANHOU UM PRÊMIO!', `${descrever(p)} no próximo pedido${p.vale_ate ? `, até ${dataBr(p.vale_ate)}` : ''}`];
    }
    // Pedido ainda sem pagar já aparece contado, porque o papel vai embora com o cliente
    const lista = ligadas().filter((c) => vale(c, v)).map((c) => ({ c, feitos: contados(c.id, v.cliente_id) + (v.status === 'aberta' && conta(v) ? 1 : 0) }))
      .sort((a, b) => (a.c.pedidos - a.feitos) - (b.c.pedidos - b.feitos));
    if (!lista.length || !lista[0].feitos) return [];
    const { c, feitos } = lista[0], faltam = c.pedidos - feitos;
    if (faltam <= 0) return ['VOCÊ GANHOU UM PRÊMIO!', `${descrever(c)} no próximo pedido`];
    return [`Você já fez ${feitos} de ${c.pedidos} pedidos`, ...(c.pedidos <= 10 ? ['[X]'.repeat(feitos) + '[ ]'.repeat(faltam)] : []), `${faltam === 1 ? 'Falta 1' : `Faltam ${faltam}`} para ganhar ${descrever(c)}`];
  }

  // ---------- Cadastro ----------
  // As partes que campanha e cupom têm em comum: o que ganha, onde vale e a partir de quanto
  function lerPremio(d) {
    exigir(PREMIOS.includes(d.premio), 'Escolha o que o cliente ganha.');
    exigir(ONDE.includes(d.onde), 'Escolha onde vale.');
    exigir(d.premio !== 'entrega' || d.onde !== 'restaurante', 'Entrega grátis só vale no delivery.');
    const valor = d.premio === 'reais' ? inteiro(d.valor, 'desconto', 1, 10_000_000) : d.premio === 'pct' ? inteiro(d.valor, 'porcentagem', 1, 100) : 0;
    const produto_id = d.premio === 'produto' ? inteiro(d.produto_id, 'produto', 1) : null;
    exigir(!produto_id || um('SELECT 1 FROM produtos WHERE id = ? AND ativo = 1', produto_id), 'Escolha o produto.');
    return { premio: d.premio, valor, produto_id, onde: d.premio === 'entrega' ? 'delivery' : d.onde, minimo: inteiro(d.minimo ?? 0, 'pedido mínimo') };
  }
  const existe = (tabela, id, fora) => exigir(um(`SELECT 1 FROM ${tabela} WHERE id = ? AND situacao <> ? ${tabela === 'cupons' ? 'AND cliente_id IS NULL' : ''}`, id, fora), 'Não encontrado.', 404);

  function salvarCampanha(id, d) {
    const p = lerPremio(d), pedidos = inteiro(d.pedidos, 'número de pedidos', 2, 100), dias = inteiro(d.dias ?? 0, 'validade', 0, 365);
    const valores = [pedidos, p.premio, p.valor, p.produto_id, p.onde, p.minimo, dias];
    if (id) { existe('campanhas', id, 'apagada'); executar('UPDATE campanhas SET pedidos = ?, premio = ?, valor = ?, produto_id = ?, onde = ?, minimo = ?, dias = ? WHERE id = ?', ...valores, id); return { id }; }
    return { id: executar('INSERT INTO campanhas (pedidos, premio, valor, produto_id, onde, minimo, dias, criada_em) VALUES (?,?,?,?,?,?,?,?)', ...valores, agora()).id };
  }
  function salvarCupom(id, d) {
    const p = lerPremio(d), codigo = limpar(texto(d.codigo, 'Código', 30)), vale_ate = String(d.vale_ate || '');
    exigir(codigo.length >= 3 && codigo.length <= 20, 'O código precisa ter de 3 a 20 letras ou números.');
    exigir(!vale_ate || (/^\d{4}-\d\d-\d\d$/.test(vale_ate) && !Number.isNaN(Date.parse(vale_ate))), 'Data inválida.');
    exigir(!vale_ate || vale_ate >= dia(), 'A data final já passou.');
    if (id) existe('cupons', id, 'apagado');
    exigir(!um("SELECT 1 FROM cupons WHERE codigo = ? AND situacao <> 'apagado' AND id <> ?", codigo, id || 0), 'Já existe um cupom com este código.', 409);
    const valores = [codigo, p.premio, p.valor, p.produto_id, p.onde, p.minimo, vale_ate, inteiro(d.limite ?? 0, 'limite de usos', 0, 1_000_000), d.um_por_cliente ? 1 : 0, d.primeiro_pedido ? 1 : 0];
    if (id) { executar('UPDATE cupons SET codigo = ?, premio = ?, valor = ?, produto_id = ?, onde = ?, minimo = ?, vale_ate = ?, limite = ?, um_por_cliente = ?, primeiro_pedido = ? WHERE id = ?', ...valores, id); return { id }; }
    return { id: executar('INSERT INTO cupons (codigo, premio, valor, produto_id, onde, minimo, vale_ate, limite, um_por_cliente, primeiro_pedido, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?)', ...valores, agora()).id };
  }
  // Ligar, pausar ou apagar. Apagar só esconde: as vendas antigas continuam sabendo qual cupom usaram.
  function situacao(tabela, id, nova) {
    const [ligada, pausada, apagada] = tabela === 'campanhas' ? ['ligada', 'pausada', 'apagada'] : ['ligado', 'pausado', 'apagado'];
    existe(tabela, id, apagada);
    exigir(['ligar', 'pausar', 'apagar'].includes(nova), 'Situação inválida.');
    executar(`UPDATE ${tabela} SET situacao = ? WHERE id = ?`, { ligar: ligada, pausar: pausada, apagar: apagada }[nova], id);
    return { ok: true };
  }

  // Clientes a poucos pedidos do prêmio, para a tela de campanhas
  const perto = () => ligadas().flatMap((c) => todos(`SELECT k.id AS cliente_id, k.nome, COUNT(*) AS feitos FROM fidelidade_pedidos f JOIN clientes k ON k.id = f.cliente_id
    WHERE f.campanha_id = ? AND f.cupom_id IS NULL GROUP BY k.id HAVING feitos * 2 >= ? ORDER BY feitos DESC, k.nome LIMIT 8`, c.id, c.pedidos).map((l) => ({ ...l, precisa: c.pedidos, faltam: Math.max(1, c.pedidos - l.feitos), ganha: descrever(c) })))
    .sort((a, b) => a.faltam - b.faltam).slice(0, 8);
  // Existe algo para usar? Sem nada criado, o caixa e o delivery nem mostram os botões
  const ligada = () => temModulo('fidelidade') && !!um("SELECT 1 FROM campanhas WHERE situacao = 'ligada' UNION ALL SELECT 1 FROM cupons WHERE situacao = 'ligado' AND (vale_ate = '' OR vale_ate >= ?) LIMIT 1", dia());

  const listar = () => ({ perto: perto(),
    campanhas: todos("SELECT * FROM campanhas WHERE situacao <> 'apagada' ORDER BY id DESC").map((c) => ({ ...c, texto: descrever(c),
      clientes: um('SELECT COUNT(DISTINCT cliente_id) AS n FROM fidelidade_pedidos WHERE campanha_id = ?', c.id).n,
      premios: um("SELECT COUNT(*) AS n FROM cupons WHERE campanha_id = ? AND situacao <> 'apagado'", c.id).n,
      ...um("SELECT COUNT(*) AS usados, COALESCE(SUM(v.cupom_valor),0) AS descontado FROM vendas v JOIN cupons k ON k.id = v.cupom_id WHERE k.campanha_id = ? AND v.status = 'paga'", c.id) })),
    cupons: todos("SELECT * FROM cupons WHERE cliente_id IS NULL AND campanha_id IS NULL AND situacao <> 'apagado' ORDER BY id DESC").map((c) => ({ ...c, texto: descrever(c), usos: usos(c.id), venceu: !!c.vale_ate && c.vale_ate < dia(),
      descontado: um("SELECT COALESCE(SUM(cupom_valor),0) AS n FROM vendas WHERE cupom_id = ? AND status = 'paga'", c.id).n })),
  });

  // ---------- Quem chamar ----------
  // Olha o histórico de cada cliente e diz se vale a pena mandar mensagem, e com qual motivo. O primeiro motivo que servir é o que aparece.
  function sugestao(c, cfg) {
    const vezes = Number(cfg.fid_vezes), parado = Math.round((Date.parse(dia()) - Date.parse(c.ultimo.slice(0, 10))) / 864e5);
    const oferta = (valor) => ({ valor: Number(valor) });
    const premio = guardados(c.id).find((g) => g.campanha_id);
    if (premio && parado >= 7) return { tipo: 'premio', titulo: 'Tem prêmio guardado', motivo: `Ganhou ${descrever(premio)} e ainda não usou${premio.vale_ate ? `. Vale até ${dataBr(premio.vale_ate)}` : ''}`, premio };
    if (c.pedidos >= vezes && parado >= Number(cfg.fid_dias)) return { tipo: 'sumiu', titulo: 'Sumiu', motivo: `Pediu ${c.pedidos} vezes e não pede há ${plural(parado, 'dia', 'dias')}`, oferta: oferta(cfg.fid_valor_sumido) };
    if (c.pedidos >= vezes && !c.com_desconto) return { tipo: 'fiel', titulo: 'Cliente fiel', motivo: `Pediu ${c.pedidos} vezes e nunca usou desconto`, oferta: oferta(cfg.fid_valor) };
    const perto = doCliente(c.id);
    if (perto.faltam === 1 && perto.precisa >= 3 && parado >= 7) return { tipo: 'falta1', titulo: 'Falta pouco', motivo: `Falta 1 pedido para ganhar ${perto.ganha}`, ganha: perto.ganha };
    return null;
  }
  const historico = (mais = '', ...p) => todos(`SELECT c.id, c.nome, c.telefone, COUNT(*) AS pedidos, MAX(v.encerrada_em) AS ultimo, SUM(v.desconto + v.cupom_valor > 0) AS com_desconto
    FROM clientes c JOIN vendas v ON v.cliente_id = c.id AND v.status = 'paga' AND v.canal = '' WHERE c.ofertas = 1 ${mais} GROUP BY c.id ORDER BY pedidos DESC, c.id`, ...p);
  const ORDEM = ['premio', 'sumiu', 'fiel', 'falta1'];
  // Quem já foi chamado (ou recebeu um "agora não") some da lista por 30 dias
  function sugestoes() {
    const cfg = banco.config();
    return historico("AND (c.oferta_em = '' OR c.oferta_em < ?)", dia(-30)).flatMap((c) => { const s = sugestao(c, cfg); return s ? [{ cliente_id: c.id, nome: c.nome, tipo: s.tipo, titulo: s.titulo, motivo: s.motivo, oferta: s.oferta?.valor || 0 }] : []; })
      .sort((a, b) => ORDEM.indexOf(a.tipo) - ORDEM.indexOf(b.tipo)).slice(0, 100);
  }
  // Prepara a mensagem. Quem envia é a pessoa, no WhatsApp dela: o programa não manda nada sozinho.
  // valor e dias = o desconto e a validade que a pessoa escolheu na tela, só para as ofertas
  function chamar(clienteId, d = {}) {
    return transacao(() => {
      const cfg = banco.config(), c = historico('AND c.id = ?', clienteId)[0], s = c && sugestao(c, cfg);
      exigir(s, 'Este cliente não está mais na lista. Atualize a tela.', 409);
      const nome = c.nome.split(/\s+/)[0], rest = cfg.nome_restaurante; let codigo = '', meio = '';
      if (s.premio) { codigo = s.premio.codigo; meio = `Você tem um prêmio guardado: ${descrever(s.premio)}. É só falar que quer usar no próximo pedido${s.premio.vale_ate ? `, até ${dataBr(s.premio.vale_ate)}` : ''}.`; }
      else if (s.tipo === 'falta1') meio = `Falta só 1 pedido para você ganhar ${s.ganha}.`;
      else {
        // Se já existe uma oferta guardada, usa a mesma: tocar duas vezes não cria dois descontos
        let k = guardados(c.id).find((g) => !g.campanha_id); // ainda sem uso
        const valor = inteiro(d.valor ?? s.oferta.valor, 'desconto', 1, 10_000_000), dias = inteiro(d.dias ?? Number(cfg.fid_validade), 'validade', 1, 365);
        const id = k ? k.id : criarPessoal('V', c.id, null, { premio: 'reais', valor }, dias);
        if (k) executar("UPDATE cupons SET premio = 'reais', valor = ?, produto_id = NULL, vale_ate = ? WHERE id = ?", valor, dia(dias), id);
        k = um('SELECT * FROM cupons WHERE id = ?', id);
        codigo = k.codigo;
        meio = `${s.tipo === 'sumiu' ? 'Sentimos sua falta!' : 'Obrigado por pedir sempre com a gente!'} Você ganhou ${descrever(k)} no próximo pedido. Use o código ${codigo}${k.vale_ate ? ` até ${dataBr(k.vale_ate)}` : ''}.`;
      }
      executar('UPDATE clientes SET oferta_em = ? WHERE id = ?', dia(), c.id);
      const mensagem = `Olá, ${nome}! Mensagem de ${rest}. ${meio}\n\nSe não quiser receber ofertas, é só responder NÃO.`;
      const fone = c.telefone.length <= 11 ? `55${c.telefone}` : c.telefone;
      return { mensagem, codigo, link: `https://wa.me/${fone}?text=${encodeURIComponent(mensagem)}` };
    });
  }
  const agoraNao = (clienteId) => { exigir(executar('UPDATE clientes SET oferta_em = ? WHERE id = ?', dia(), clienteId).linhas, 'Cliente não encontrado.', 404); return { ok: true }; };
  const querOfertas = (clienteId, quer) => { exigir(executar("UPDATE clientes SET ofertas_em = CASE WHEN ? = 0 THEN '' WHEN ofertas = 1 THEN ofertas_em ELSE ? END, ofertas = ? WHERE id = ?", quer ? 1 : 0, agora(), quer ? 1 : 0, clienteId).linhas, 'Cliente não encontrado.', 404); return { ok: true }; };

  // ---------- LGPD ----------
  // Tudo que guardamos da pessoa aqui, para entregar a ela
  const exportar = (clienteId) => ({ aceita_ofertas: !!um('SELECT ofertas FROM clientes WHERE id = ?', clienteId)?.ofertas, aceitou_ofertas_em: um('SELECT ofertas_em FROM clientes WHERE id = ?', clienteId)?.ofertas_em || '',
    pedidos_contados: um('SELECT COUNT(*) AS n FROM fidelidade_pedidos WHERE cliente_id = ?', clienteId).n,
    cupons: todos('SELECT * FROM cupons WHERE cliente_id = ? ORDER BY id', clienteId).map((c) => ({ codigo: c.codigo, texto: descrever(c), vale_ate: c.vale_ate, criado_em: c.criado_em })) });
  // Os cupons ficam sem dono e desligados. A venda antiga guarda só o código, que é sorteado.
  function esquecer(clienteId) {
    executar('DELETE FROM fidelidade_pedidos WHERE cliente_id = ?', clienteId);
    executar("UPDATE cupons SET cliente_id = NULL, situacao = 'apagado' WHERE cliente_id = ?", clienteId);
  }

  return { ligada, conferir, porNaVenda, daVenda, doCliente, ver, contar, descontar, papel, listar, salvarCampanha, salvarCupom, situacao, sugestoes, chamar, agoraNao, querOfertas, exportar, esquecer };
}

module.exports = { criarFidelidade };
