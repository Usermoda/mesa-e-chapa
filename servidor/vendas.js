// =====================================================================
// REGRAS DE VENDA: mesa, balcão, entrega, retirada, caixa e pagamento.
// O preço SEMPRE vem do banco. A tela só diz "qual produto e quantos".
// =====================================================================
const Formatos = require('../telas/formatos.js');
const { agora } = require('./banco');
const { criarDestaque } = require('./destaque');
const { exigir, texto, inteiro, comCidade, chave: validarChave } = require('./util');

function criarVendas(banco, impressao, fiscal, estoque, fidelidade, taxas, sequencia, cozinha) {
  const { um, todos, executar, transacao } = banco;
  const anotar = (eu, acao, detalhe = '') => executar('INSERT INTO registro (em, funcionario_id, acao, detalhe) VALUES (?,?,?,?)', agora(), eu.id, acao, detalhe);
  const ligado = (chave, nome) => exigir(banco.config()[chave] === '1', `${nome} está desligado em Ajustes.`);

  // O pedido vai para a cozinha: aparece no painel e sai na impressora
  const paraCozinha = (envio) => { cozinha.entrar(envio); impressao.pedido(envio); };

  const ganchos = {}; // o cardápio online se liga aqui para saber quando um pedido anda ou é cancelado
  const destaque = criarDestaque(banco);
  const juntasDe = (id) => todos('SELECT mesa FROM mesas_juntas WHERE venda_id = ? ORDER BY mesa', id).map((j) => j.mesa);

  // ---------- Ler uma venda já com as contas feitas ----------
  function ler(id) {
    const v = um('SELECT * FROM vendas WHERE id = ?', id);
    exigir(v, 'Esta conta não existe.', 404);
    v.rotulo = sequencia.rotulo(v); // o número do pedido como aparece nas telas e no papel. v.id só serve por dentro
    v.itens = todos('SELECT id, produto_id, nome, preco, qtd, detalhes, cancelado_em, motivo, (SELECT em FROM envios WHERE id = envio_id) AS pedido_em FROM venda_itens WHERE venda_id = ? ORDER BY id', id);
    if (v.tipo === 'entrega') v.destaque = destaque(v.itens.filter((i) => !i.cancelado_em)); // o que não pode ficar para trás
    if (v.tipo === 'balcao') v.na_cozinha = !um('SELECT 1 FROM envios WHERE venda_id = ? AND na_cozinha = 0', id); // a comanda já saiu
    v.pagamentos = todos(`SELECT p.id, p.valor, p.troco, p.em, f.nome AS forma, f.tipo FROM pagamentos p JOIN formas_pagamento f ON f.id = p.forma_id
      WHERE p.venda_id = ? AND p.estornado_em IS NULL ORDER BY p.id`, id);
    v.juntas = v.mesa ? juntasDe(id) : []; // outras mesas que usam esta mesma conta
    v.recado = todos("SELECT recado FROM envios WHERE venda_id = ? AND recado <> '' ORDER BY id", id).map((e) => e.recado).join('. ');
    v.cliente = v.cliente_id ? um('SELECT id, nome, telefone FROM clientes WHERE id = ?', v.cliente_id)
      : v.cliente_nome ? { nome: v.cliente_nome, telefone: v.cliente_telefone } : null;
    v.subtotal = v.itens.reduce((s, i) => s + (i.cancelado_em ? 0 : i.preco * i.qtd), 0);
    v.servico = Math.round(v.subtotal * v.servico_pct / 100);
    const cheio = v.subtotal + v.servico + v.taxa_entrega + v.ajuste_canal;
    v.cupom = fidelidade.daVenda(v); // cupom ou prêmio: separado do desconto dado à mão
    delete v.cupom_id; delete v.cupom_regra; delete v.cupom_valor;
    if (v.cupom) v.cupom.desconto = Math.min(v.cupom.desconto, Math.max(0, cheio));
    const resta = cheio - (v.cupom?.desconto || 0);
    v.desconto = Math.min(v.desconto, Math.max(0, resta)); // desconto nunca passa do total
    v.total = Math.max(0, resta - v.desconto);
    v.pago = v.pagamentos.reduce((s, p) => s + p.valor, 0) + v.pago_online;
    v.falta = Math.max(0, v.total - v.pago);
    return v;
  }
  const aberta = (id) => { const v = ler(id); exigir(v.status === 'aberta', 'Esta conta já foi encerrada.', 409); return v; };
  // A conta aberta de uma mesa. Mesa juntada com outra usa a conta da outra
  const daMesa = (n) => um(`SELECT id FROM vendas WHERE tipo = 'mesa' AND status = 'aberta' AND (mesa = ? OR id = (SELECT venda_id FROM mesas_juntas WHERE mesa = ?))`, n, n)?.id;
  const mesaValida = (n) => { inteiro(n, 'mesa', 1, 999); exigir(n <= Number(banco.config().qtd_mesas) || daMesa(n), 'Esta mesa não existe.', 404); return n; };

  // ---------- Colocar itens numa venda ----------
  function incluirItens(vendaId, dados, eu) {
    const lista = dados.itens;
    exigir(Array.isArray(lista) && lista.length > 0 && lista.length <= 100, 'Escolha pelo menos um item.');
    const envioId = executar('INSERT INTO envios (chave, venda_id, recado, funcionario_id, em) VALUES (?,?,?,?,?)',
      validarChave(dados.chave), vendaId, texto(dados.recado, 'Recado', 200, false), eu.id, agora()).id;
    for (const it of lista) {
      const p = um('SELECT * FROM produtos WHERE id = ? AND ativo = 1', inteiro(it.produto_id, 'produto', 1));
      exigir(p, 'Um dos produtos não existe mais. Atualize o cardápio.');
      exigir(p.disponivel, `${p.nome} está em falta.`);
      let preco = p.preco;
      const detalhes = [];
      exigir(!it.opcoes || (Array.isArray(it.opcoes) && it.opcoes.length <= 30), 'Opções inválidas.');
      for (const opId of new Set(it.opcoes || [])) {
        const o = um('SELECT * FROM opcoes WHERE id = ? AND ativo = 1 AND (produto_id = ? OR (produto_id IS NULL AND categoria_id = ?))', inteiro(opId, 'opção', 1), p.id, p.categoria_id);
        exigir(o, `Uma opção de ${p.nome} não existe mais.`);
        preco += o.preco; detalhes.push(o.nome);
      }
      const obs = texto(it.obs, 'Observação', 80, false); // o que o cliente pediu e não está nas opções
      if (obs) detalhes.push(obs);
      const qtd = inteiro(it.qtd, 'quantidade', 1, 999);
      const item = executar('INSERT INTO venda_itens (venda_id, envio_id, produto_id, nome, preco, qtd, detalhes, custo) VALUES (?,?,?,?,?,?,?,?)',
        vendaId, envioId, p.id, p.nome, preco, qtd, detalhes.join(', '), p.custo).id;
      estoque.baixar(item, p.id, qtd, eu.id, true);
    }
    return envioId;
  }

  // Se o celular repetir o mesmo envio (Wi-Fi caiu), devolve o que já foi gravado
  const repetido = (dados) => um('SELECT venda_id FROM envios WHERE chave = ?', validarChave(dados.chave))?.venda_id;

  // Balcão: a comanda sai quando a pessoa manda para a cozinha ou, se ninguém mandou, no primeiro pagamento (mesmo que seja só uma parte).
  // Cada pedido fica marcado, então ela nunca sai duas vezes.
  function comandaDoBalcao(id) {
    for (const e of todos('SELECT id FROM envios WHERE venda_id = ? AND na_cozinha = 0 ORDER BY id', id)) {
      executar('UPDATE envios SET na_cozinha = 1 WHERE id = ?', e.id);
      paraCozinha(e.id);
    }
  }
  function mandarParaCozinha(id) {
    return transacao(() => {
      const v = aberta(id);
      exigir(v.tipo === 'balcao', 'Este pedido já foi para a cozinha.');
      exigir(v.itens.some((i) => !i.cancelado_em), 'Este pedido não tem nenhum item.');
      comandaDoBalcao(id);
      return ler(id);
    });
  }

  function pedirNaMesa(mesa, dados, eu) {
    ligado('usa_mesas', 'O atendimento em mesa');
    mesaValida(mesa);
    return transacao(() => {
      const ja = repetido(dados); if (ja) return ler(ja);
      const id = daMesa(mesa) ?? executar("INSERT INTO vendas (tipo, mesa, servico_pct, funcionario_id, aberta_em) VALUES ('mesa',?,?,?,?)",
        mesa, Number(banco.config().servico_pct), eu.id, agora()).id;
      executar('UPDATE vendas SET quer_conta = 0 WHERE id = ?', id);
      paraCozinha(incluirItens(id, dados, eu));
      return ler(id);
    });
  }

  // O endereço numa linha só, como fica guardado na venda
  const enderecoTexto = (e) => [`${e.rua}, ${e.numero}`, e.complemento, e.bairro, e.referencia && `Ref.: ${e.referencia}`].filter(Boolean).join(' - ');

  // Balcão, entrega ou retirada.
  // online = pedido do cardápio online: { nome, telefone, endereco }. O telefone não foi conferido, então o pedido
  // nasce como "novo", sem ligar a nenhum cadastro e sem imprimir, e espera alguém do restaurante aceitar.
  function novaVenda(dados, eu, online = null) {
    exigir(['balcao', 'entrega', 'retirada'].includes(dados.tipo), 'Tipo de venda inválido.');
    ligado(dados.tipo === 'balcao' ? 'usa_balcao' : 'usa_delivery', dados.tipo === 'balcao' ? 'A venda no balcão' : 'O delivery');
    return transacao(() => {
      const ja = repetido(dados), cozinha = dados.tipo === 'balcao' && dados.cozinha === true; // cozinha = manda já, sem esperar o pagamento
      if (ja) { const v = ler(ja); return cozinha && v.status === 'aberta' ? mandarParaCozinha(ja) : v; }
      let cliente = null, endereco = '', bairro = '', cidade = '', taxa = 0, forma = '';
      if (dados.tipo !== 'balcao') {
        if (!online) { cliente = um('SELECT * FROM clientes WHERE id = ?', inteiro(dados.cliente_id, 'cliente', 1)); exigir(cliente, 'Cliente não encontrado.'); }
        const f = um('SELECT nome FROM formas_pagamento WHERE id = ? AND ativo = 1', inteiro(dados.forma_id, 'forma de pagamento', 1));
        exigir(f, 'Escolha como vai pagar.');
        forma = f.nome;
      } else if (dados.cliente_id) { // no balcão o cliente é opcional: serve para a fidelidade
        cliente = um('SELECT id FROM clientes WHERE id = ?', inteiro(dados.cliente_id, 'cliente', 1));
        exigir(cliente, 'Cliente não encontrado.');
      }
      if (dados.tipo === 'entrega') {
        const e = online ? online.endereco : um(`SELECT e.*, b.nome AS bairro, b.cidade, b.taxa, b.por_km FROM enderecos e JOIN bairros b ON b.id = e.bairro_id
          WHERE e.id = ? AND e.cliente_id = ? AND e.ativo = 1`, inteiro(dados.endereco_id, 'endereço', 1), cliente.id);
        exigir(e, 'Escolha o endereço da entrega.');
        bairro = comCidade(e.bairro, e.cidade); cidade = e.cidade;
        taxa = online ? e.taxa : taxas.calcular(e, { ...e, nome: e.bairro }).taxa;
        endereco = enderecoTexto({ ...e, bairro });
      }
      const id = executar(`INSERT INTO vendas (chave, tipo, cliente_id, endereco, bairro, cidade, taxa_entrega, entrega_status, pagamento_previsto, troco_para, funcionario_id, aberta_em, origem, cliente_nome, cliente_telefone, numero)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, dados.chave, dados.tipo, cliente?.id ?? null, endereco, bairro, cidade, taxa,
        dados.tipo === 'balcao' ? null : online ? 'novo' : 'cozinha', forma, inteiro(dados.troco_para ?? 0, 'troco'), eu.id, agora(), online ? 'online' : '', online?.nome ?? '', online?.telefone ?? '', sequencia.proximo()).id;
      const envio = incluirItens(id, dados, eu);
      if (dados.cupom) fidelidade.porNaVenda(ler(id), dados.cupom, online);
      if (dados.tipo !== 'balcao' && !online) { paraCozinha(envio); if (!dados.ver_nota) impressao.conta(ler(id)); }
      if (cozinha) comandaDoBalcao(id);
      return ler(id);
    });
  }

  // ---------- Pagamento ----------
  function pagar(id, dados, eu) {
    return transacao(() => {
      const ja = um('SELECT venda_id FROM pagamentos WHERE chave = ?', validarChave(dados.chave));
      if (ja) { exigir(ja.venda_id === id, 'Pagamento repetido.'); return ler(id); }
      const v = aberta(id);
      const caixa = um('SELECT id FROM caixas WHERE fechado_em IS NULL');
      exigir(caixa, 'Abra o caixa antes de receber.', 409);
      const forma = um('SELECT * FROM formas_pagamento WHERE id = ? AND ativo = 1', inteiro(dados.forma_id, 'forma de pagamento', 1));
      exigir(forma, 'Escolha como vai pagar.');
      if (v.total === 0 && v.itens.some((i) => !i.cancelado_em)) return tentarEncerrar(id); // conta com 100% de desconto
      exigir(v.falta > 0, 'Não há nada para receber nesta conta.');
      const recebido = inteiro(dados.recebido, 'valor recebido', 1);
      // Só dinheiro tem troco. Cartão e Pix não podem passar do que falta.
      exigir(forma.tipo === 'dinheiro' || recebido <= v.falta, 'O valor é maior do que falta pagar.');
      if (dados.cpf_nota) executar('UPDATE vendas SET cpf_nota = ? WHERE id = ?', cpf(dados.cpf_nota), id);
      const valor = Math.min(recebido, v.falta);
      executar('INSERT INTO pagamentos (chave, venda_id, caixa_id, forma_id, valor, troco, funcionario_id, em) VALUES (?,?,?,?,?,?,?,?)',
        dados.chave, id, caixa.id, forma.id, valor, recebido - valor, eu.id, agora());
      if (v.tipo === 'balcao') comandaDoBalcao(id);
      return tentarEncerrar(id, !!dados.ver_nota);
    });
  }

  // Encerra quando tudo está pago. Entrega só encerra depois de entregue.
  // naTela = quem recebeu vai ver a nota antes e mandar imprimir (Ajustes > Caixa)
  function tentarEncerrar(id, naTela = false) {
    const v = ler(id);
    if (v.falta > 0 || (v.entrega_status && v.entrega_status !== 'entregue')) return v;
    return encerrar(id, naTela);
  }
  function encerrar(id, naTela) {
    const v = ler(id);
    executar("UPDATE vendas SET status = 'paga', total = ?, desconto = ?, cupom_valor = ?, encerrada_em = ? WHERE id = ?", v.total, v.desconto, v.cupom?.desconto || 0, agora(), id);
    fidelidade.contar(v);
    if (v.tipo === 'balcao') comandaDoBalcao(id);
    fiscal.preparar(id);
    const pronta = ler(id), c = banco.config();
    const emDinheiro = pronta.pagamentos.some((p) => p.tipo === 'dinheiro');
    const gaveta = c.abrir_gaveta === '1' && emDinheiro;
    // Com a nota na tela, a gaveta abre já, porque o troco não pode esperar
    if (c.comprovante_auto === '1' && !v.entrega_status) { if (!naTela) impressao.conta(pronta, gaveta); else if (gaveta) impressao.abrirGaveta(); }
    return pronta;
  }

  // CPF para a nota: confere os dois números finais
  function cpf(v) {
    const n = Formatos.limpar('cpf', v); exigir(n && !Formatos.problema('cpf', n), 'CPF inválido.');
    return n;
  }

  // ---------- Mudanças na conta ----------
  function cancelarItem(vendaId, itemId, motivo, eu) {
    return transacao(() => {
      const v = aberta(vendaId);
      exigir(!v.canal, `Este pedido é do ${v.canal}. Cancele por lá.`);
      const i = v.itens.find((x) => x.id === itemId);
      exigir(i && !i.cancelado_em, 'Este item já foi cancelado.');
      executar('UPDATE venda_itens SET cancelado_em = ?, cancelado_por = ?, motivo = ? WHERE id = ?', agora(), eu.id, texto(motivo, 'Motivo'), itemId);
      estoque.devolver(itemId, eu.id);
      const depois = ler(vendaId);
      exigir(depois.pago <= depois.total, 'O cliente já pagou parte desta conta. Não dá para tirar este item.');
      anotar(eu, 'cancelou item', `${i.qtd}x ${i.nome} (conta ${vendaId}): ${motivo}`);
      if (v.tipo !== 'balcao' || v.na_cozinha) impressao.cancelamento(itemId);
      // Mesa sem nenhum item volta a ficar livre
      if (v.tipo === 'mesa' && !depois.itens.some((x) => !x.cancelado_em)) executar("UPDATE vendas SET status = 'cancelada', encerrada_em = ?, motivo_cancelamento = 'Todos os itens cancelados' WHERE id = ?", agora(), vendaId);
      else if (v.pagamentos.length) return tentarEncerrar(vendaId); // o que sobrou já estava pago
      return ler(vendaId);
    });
  }

  function desconto(id, valor, eu) {
    return transacao(() => {
      const v = aberta(id);
      inteiro(valor, 'desconto');
      exigir(valor <= v.total + v.desconto - v.pago, 'O desconto é maior do que falta pagar.');
      executar('UPDATE vendas SET desconto = ? WHERE id = ?', valor, id);
      // Atendente só dá desconto até o limite escolhido nos ajustes
      const limite = Number(banco.config().desconto_max);
      exigir(eu.papel !== 'atendente' || valor * 100 <= v.subtotal * limite, `Você pode dar até ${limite}% de desconto. Para mais, chame o gestor.`, 403);
      anotar(eu, 'desconto', `conta ${id}: ${valor} centavos`);
      return v.pagamentos.length ? tentarEncerrar(id) : ler(id);
    });
  }

  // Diz de quem é a conta e qual cupom usar. Sem "cupom", entra sozinho o melhor prêmio do cliente; vazio tira o cupom.
  function clienteECupom(id, dados) {
    return transacao(() => {
      const v = aberta(id);
      exigir(!v.canal && !v.entrega_status, 'Este pedido já foi enviado. O cupom não muda mais.');
      if (dados.cliente_id !== undefined) {
        exigir(dados.cliente_id === null || um('SELECT 1 FROM clientes WHERE id = ?', inteiro(dados.cliente_id, 'cliente', 1)), 'Cliente não encontrado.');
        if (dados.cliente_id !== v.cliente_id) fidelidade.porNaVenda(v, ''); // o cupom podia ser do outro cliente
        executar('UPDATE vendas SET cliente_id = ? WHERE id = ?', dados.cliente_id, id);
      }
      const d = ler(id);
      const codigo = dados.cupom ?? fidelidade.ver({ cliente_id: d.cliente_id, tipo: d.tipo, subtotal: d.subtotal, itens: d.itens, venda_id: id }).cupom?.codigo;
      if (codigo !== undefined) fidelidade.porNaVenda(d, codigo);
      const depois = ler(id);
      exigir(depois.pago <= depois.total, 'O cliente já pagou parte desta conta. Não dá para mudar o cupom.');
      return v.pagamentos.length ? tentarEncerrar(id) : depois;
    });
  }

  function servico(id, cobrar) {
    return transacao(() => {
      const v = aberta(id);
      exigir(v.tipo === 'mesa', 'Só contas de mesa têm serviço.');
      executar('UPDATE vendas SET servico_pct = ? WHERE id = ?', cobrar ? Number(banco.config().servico_pct) : 0, id);
      const d = ler(id);
      exigir(d.pago <= d.total, 'O cliente já pagou o serviço.');
      return v.pagamentos.length ? tentarEncerrar(id) : d;
    });
  }

  // Leva a conta para outra mesa. Se a outra já tem conta, junta as duas.
  function trocarMesa(de, para) {
    mesaValida(de); mesaValida(para);
    exigir(de !== para, 'Escolha outra mesa.');
    return transacao(() => {
      const origem = daMesa(de), destino = daMesa(para);
      exigir(origem, 'Esta mesa não tem conta aberta.');
      if (!destino) { executar('UPDATE vendas SET mesa = ? WHERE id = ?', para, origem); return ler(origem); }
      exigir(origem !== destino, 'Estas mesas já estão juntas.');
      unir(origem, destino);
      return ler(destino);
    });
  }

  // Passa tudo de uma conta para a outra. A conta de origem deixa de existir
  function unir(origem, destino) {
    const a = ler(origem), b = ler(destino);
    for (const t of ['envios', 'venda_itens', 'pagamentos']) executar(`UPDATE ${t} SET venda_id = ? WHERE venda_id = ?`, destino, origem);
    executar('UPDATE vendas SET desconto = ?, quer_conta = 0 WHERE id = ?', a.desconto + b.desconto, destino);
    executar("UPDATE vendas SET status = 'cancelada', encerrada_em = ?, motivo_cancelamento = ? WHERE id = ?", agora(), `Conta juntada na mesa ${b.mesa}`, origem);
    // Cliente e cupom vão junto, se a outra conta ainda não tem os dela
    if (a.cliente_id && !b.cliente_id && !b.cupom) executar('UPDATE vendas SET (cliente_id, cupom_id, cupom_regra) = (SELECT cliente_id, cupom_id, cupom_regra FROM vendas WHERE id = ?) WHERE id = ?', origem, destino);
    else if (a.cupom && !b.cupom && a.cliente_id === b.cliente_id) executar('UPDATE vendas SET (cupom_id, cupom_regra) = (SELECT cupom_id, cupom_regra FROM vendas WHERE id = ?) WHERE id = ?', origem, destino);
    executar('UPDATE mesas_juntas SET venda_id = ? WHERE venda_id = ?', destino, origem);
  }

  // Junta outras mesas nesta, livres ou ocupadas. Fica uma conta só, e pedir em qualquer uma delas cai nessa conta.
  function juntarMesas(n, outras) {
    mesaValida(n);
    exigir(Array.isArray(outras) && outras.length > 0 && outras.length <= 50, 'Escolha as mesas para juntar.');
    return transacao(() => {
      const id = daMesa(n); exigir(id, 'Faça o primeiro pedido antes de juntar mesas.');
      for (const outra of new Set(outras)) {
        mesaValida(outra);
        const dela = daMesa(outra);
        exigir(outra !== ler(id).mesa, 'Escolha outra mesa.');
        if (dela === id) continue; // já está nesta conta
        if (dela) { const mesaDela = ler(dela).mesa; unir(dela, id); if (mesaDela !== outra) marcarJunta(mesaDela, id); }
        marcarJunta(outra, id);
      }
      executar('UPDATE vendas SET quer_conta = 0 WHERE id = ?', id);
      return ler(id);
    });
  }
  const marcarJunta = (mesa, id) => executar('INSERT INTO mesas_juntas (mesa, venda_id) VALUES (?,?) ON CONFLICT(mesa) DO UPDATE SET venda_id = excluded.venda_id', mesa, id);

  // A mesa volta a ficar livre. A conta continua inteira na mesa principal
  function separarMesa(n) {
    const id = daMesa(n);
    exigir(id && executar('DELETE FROM mesas_juntas WHERE mesa = ? AND venda_id = ?', n, id).linhas, 'Esta mesa não está junta com outra.');
    return ler(id);
  }

  // Cancela a venda inteira. Se já foi paga, devolve o dinheiro (só com o mesmo caixa aberto).
  function cancelar(id, motivo, eu) {
    return transacao(() => {
      const v = ler(id);
      exigir(v.status !== 'cancelada', 'Esta venda já foi cancelada.');
      exigir(!v.canal, `Este pedido é do ${v.canal}. Cancele por lá.`);
      const nota = um('SELECT status FROM notas_fiscais WHERE venda_id = ?', id);
      exigir(!nota || !['enviando', 'autorizada'].includes(nota.status), 'Esta venda tem nota fiscal. Cancele a nota primeiro.');
      const fechado = um(`SELECT 1 FROM pagamentos p JOIN caixas c ON c.id = p.caixa_id WHERE p.venda_id = ? AND p.estornado_em IS NULL AND c.fechado_em IS NOT NULL`, id);
      exigir(!fechado, 'O caixa desta venda já foi fechado. Não dá mais para cancelar.');
      executar('UPDATE pagamentos SET estornado_em = ? WHERE venda_id = ? AND estornado_em IS NULL', agora(), id);
      executar("UPDATE vendas SET status = 'cancelada', encerrada_em = ?, motivo_cancelamento = ? WHERE id = ?", agora(), texto(motivo, 'Motivo'), id);
      if (v.status === 'paga') fidelidade.descontar(id);
      executar("DELETE FROM notas_fiscais WHERE venda_id = ? AND status IN ('preparada','rejeitada')", id);
      for (const i of v.itens) if (!i.cancelado_em) estoque.devolver(i.id, eu.id);
      anotar(eu, 'cancelou venda', `${id}: ${motivo}`);
      ganchos.cancelou?.(v);
      if (v.status === 'aberta' && (v.tipo !== 'balcao' || v.na_cozinha) && v.entrega_status !== 'novo') for (const i of v.itens.filter((x) => !x.cancelado_em)) impressao.cancelamento(i.id);
      return ler(id);
    });
  }

  // ---------- Entregas ----------
  const PASSOS = { novo: 'cozinha', cozinha: 'rua', rua: 'entregue' };
  function andarEntrega(id, para) {
    return transacao(() => {
      const v = aberta(id);
      exigir(v.entrega_status, 'Esta venda não é de entrega.');
      if (v.entrega_status === para) return v; // toque duplo
      const certo = v.tipo === 'retirada' && v.entrega_status === 'cozinha' ? 'entregue' : PASSOS[v.entrega_status];
      exigir(para === certo, 'Este pedido já mudou. Confira a tela.', 409);
      exigir(para !== 'entregue' || v.falta === 0, 'Receba o pagamento primeiro.', 409);
      executar('UPDATE vendas SET entrega_status = ? WHERE id = ?', para, id);
      ganchos.andou?.(v, para);
      if (v.entrega_status === 'novo') { // pedido de aplicativo ou do cardápio online que acabou de ser aceito
        for (const e of todos('SELECT id FROM envios WHERE venda_id = ?', id)) paraCozinha(e.id);
        impressao.conta(ler(id));
      }
      return tentarEncerrar(id);
    });
  }

  // Recebe um pedido de aplicativo, já traduzido para o nosso formato (ver integracoes.js)
  function receberExterno(p) {
    return transacao(() => {
      const ja = um('SELECT id FROM vendas WHERE canal = ? AND externo_id = ?', p.canal, p.id);
      if (ja) return ler(ja.id);
      const gerente = um("SELECT id FROM funcionarios WHERE papel = 'admin' AND ativo = 1 ORDER BY id LIMIT 1");
      const cfg = banco.config(), limpo = (x) => x.normalize('NFD').replace(/[^a-z-]/gi, '').toLowerCase();
      const itens = p.itens.reduce((s, i) => s + i.preco * i.qtd, 0);
      const id = executar(`INSERT INTO vendas (tipo, canal, externo_id, externo_numero, cliente_nome, cliente_telefone, endereco, bairro, cidade, taxa_entrega,
        ajuste_canal, pago_online, entrega_status, pagamento_previsto, troco_para, funcionario_id, aberta_em, numero) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'novo',?,?,?,?,?)`,
        p.tipo, p.canal, p.id, p.numero, p.cliente, p.telefone, p.endereco, p.bairro, p.cidade && limpo(p.cidade) !== limpo(`${cfg.mapa_cidade} - ${cfg.mapa_uf}`) ? p.cidade : '', p.taxa,
        p.total - itens - p.taxa, p.pago_online, p.pagamento, p.troco_para, gerente.id, agora(), sequencia.proximo()).id;
      const envio = executar('INSERT INTO envios (chave, venda_id, recado, funcionario_id, em) VALUES (?,?,?,?,?)', `${p.canal}-${p.id}`, id, p.recado, gerente.id, agora()).id;
      for (const i of p.itens) {
        const produto = i.codigo ? um('SELECT id, custo FROM produtos WHERE codigo = ? AND ativo = 1', i.codigo) : null;
        const item = executar('INSERT INTO venda_itens (venda_id, envio_id, produto_id, nome, preco, qtd, detalhes, custo) VALUES (?,?,?,?,?,?,?,?)', id, envio, produto?.id ?? null, i.nome, i.preco, i.qtd, i.detalhes, produto?.custo ?? null).id;
        estoque.baixar(item, produto?.id, i.qtd, gerente.id, false); // o aplicativo já vendeu: não dá para recusar aqui
      }
      return ler(id);
    });
  }
  function canceladoNoCanal(canal, externoId) {
    transacao(() => {
      const l = um("SELECT id FROM vendas WHERE canal = ? AND externo_id = ? AND status = 'aberta'", canal, externoId);
      if (!l) return;
      const v = ler(l.id);
      executar("UPDATE vendas SET status = 'cancelada', encerrada_em = ?, motivo_cancelamento = ? WHERE id = ?", agora(), `Cancelado no ${canal}`, v.id);
      executar('UPDATE pagamentos SET estornado_em = ? WHERE venda_id = ? AND estornado_em IS NULL', agora(), v.id);
      for (const i of v.itens) estoque.devolver(i.id, null);
      if (v.entrega_status === 'cozinha') for (const i of v.itens) impressao.cancelamento(i.id);
    });
  }

  // ---------- Caixa ----------
  function resumoCaixa(id) {
    const c = um(`SELECT c.*, f.nome AS quem_abriu FROM caixas c JOIN funcionarios f ON f.id = c.aberto_por WHERE c.id = ?`, id);
    c.formas = todos(`SELECT f.nome, f.tipo, SUM(p.valor) AS total FROM pagamentos p JOIN formas_pagamento f ON f.id = p.forma_id
      WHERE p.caixa_id = ? AND p.estornado_em IS NULL GROUP BY f.id ORDER BY f.id`, id);
    c.movimentos = todos('SELECT tipo, valor, motivo, em FROM caixa_movimentos WHERE caixa_id = ? ORDER BY id', id);
    const soma = (l, filtro) => l.filter(filtro).reduce((s, x) => s + (x.total ?? x.valor), 0);
    c.dinheiro = soma(c.formas, (f) => f.tipo === 'dinheiro');
    c.retiradas = soma(c.movimentos, (m) => m.tipo === 'retirada');
    c.reforcos = soma(c.movimentos, (m) => m.tipo === 'reforco');
    c.recebido = soma(c.formas, () => true);
    c.na_gaveta = c.valor_inicial + c.dinheiro + c.reforcos - c.retiradas;
    return c;
  }
  const caixaAberto = () => { const c = um('SELECT id FROM caixas WHERE fechado_em IS NULL'); return c ? resumoCaixa(c.id) : null; };
  function abrirCaixa(valor, eu) {
    return transacao(() => {
      exigir(!caixaAberto(), 'O caixa já está aberto.', 409);
      executar('INSERT INTO caixas (aberto_em, aberto_por, valor_inicial) VALUES (?,?,?)', agora(), eu.id, inteiro(valor, 'valor inicial'));
      return caixaAberto();
    });
  }
  function movimentar(dados, eu) {
    return transacao(() => {
      if (um('SELECT 1 FROM caixa_movimentos WHERE chave = ?', validarChave(dados.chave))) return caixaAberto(); // o Wi-Fi repetiu o envio
      const c = caixaAberto(); exigir(c, 'O caixa está fechado.', 409);
      exigir(['retirada', 'reforco'].includes(dados.tipo), 'Tipo inválido.');
      inteiro(dados.valor, 'valor', 1);
      exigir(dados.tipo === 'reforco' || dados.valor <= c.na_gaveta, 'Não há tanto dinheiro na gaveta.');
      executar('INSERT INTO caixa_movimentos (caixa_id, tipo, valor, motivo, funcionario_id, em, chave) VALUES (?,?,?,?,?,?,?)', c.id, dados.tipo, dados.valor, texto(dados.motivo, 'Motivo'), eu.id, agora(), dados.chave);
      return caixaAberto();
    });
  }
  function fecharCaixa(contado, eu) {
    return transacao(() => {
      const c = caixaAberto(); exigir(c, 'O caixa já está fechado.', 409);
      executar('UPDATE caixas SET fechado_em = ?, fechado_por = ?, esperado = ?, contado = ? WHERE id = ?', agora(), eu.id, c.na_gaveta, inteiro(contado, 'valor contado'), c.id);
      return resumoCaixa(c.id);
    });
  }

  // ---------- Listas para as telas ----------
  const mesas = () => {
    const abertas = new Map(todos("SELECT id, mesa FROM vendas WHERE status = 'aberta' AND tipo = 'mesa'").map((v) => [v.mesa, ler(v.id)]));
    const juntas = new Map([...abertas.values()].flatMap((v) => v.juntas.map((m) => [m, v])));
    const maior = Math.max(Number(banco.config().qtd_mesas), ...abertas.keys(), ...juntas.keys());
    // junta_com = a mesa que tem a conta, quando esta está encostada em outra
    return Array.from({ length: maior }, (_, i) => { const n = i + 1, v = abertas.get(n) || juntas.get(n);
      return { mesa: n, venda_id: v?.id ?? null, total: v?.falta ?? 0, quer_conta: !!v?.quer_conta, junta_com: v && v.mesa !== n ? v.mesa : null, juntas: v?.mesa === n ? v.juntas : [] }; });
  };
  const abertas = () => todos("SELECT id FROM vendas WHERE status = 'aberta' AND entrega_status IS NULL ORDER BY quer_conta DESC, mesa, id").map((v) => ler(v.id));
  const entregas = () => todos(`SELECT id FROM vendas WHERE entrega_status IS NOT NULL AND (status = 'aberta' OR (status = 'paga' AND encerrada_em >= ?)) ORDER BY id DESC`,
    agora(new Date(Date.now() - 12 * 3600e3))).map((v) => ler(v.id));

  function relatorio(de, ate) {
    exigir(/^\d{4}-\d\d-\d\d$/.test(de) && /^\d{4}-\d\d-\d\d$/.test(ate) && de <= ate, 'Escolha as datas.');
    const p = [`${de} 00:00:00`, `${ate} 23:59:59`];
    const onde = "v.status = 'paga' AND v.encerrada_em BETWEEN ? AND ?";
    return {
      resumo: um(`SELECT COUNT(*) AS vendas, COALESCE(SUM(total),0) AS total, COALESCE(SUM(taxa_entrega),0) AS entregas, COALESCE(SUM(desconto + cupom_valor),0) AS descontos FROM vendas v WHERE ${onde}`, ...p),
      tipos: todos(`SELECT CASE WHEN canal <> '' THEN canal WHEN origem = 'online' THEN 'Cardápio online' ELSE tipo END AS nome, COUNT(*) AS vendas, SUM(total) AS total FROM vendas v WHERE ${onde} GROUP BY 1 ORDER BY total DESC`, ...p),
      formas: todos(`SELECT f.nome, SUM(p.valor) AS total FROM pagamentos p JOIN formas_pagamento f ON f.id = p.forma_id JOIN vendas v ON v.id = p.venda_id WHERE ${onde} AND p.estornado_em IS NULL GROUP BY f.id
        UNION ALL SELECT 'Pago no ' || canal, SUM(pago_online) FROM vendas v WHERE ${onde} AND pago_online > 0 GROUP BY canal`, ...p, ...p),
      produtos: todos(`SELECT i.nome, SUM(i.qtd) AS qtd, SUM(i.qtd * i.preco) AS total FROM venda_itens i JOIN vendas v ON v.id = i.venda_id WHERE ${onde} AND i.cancelado_em IS NULL GROUP BY i.nome ORDER BY qtd DESC, total DESC LIMIT 20`, ...p),
      ultimas: todos(`SELECT v.id, v.numero, v.tipo, v.mesa, v.canal, v.externo_numero, v.total, v.status, v.encerrada_em FROM vendas v WHERE v.status IN ('paga','cancelada') AND v.encerrada_em BETWEEN ? AND ? ORDER BY v.id DESC LIMIT 100`, ...p),
      caixas: todos('SELECT id, aberto_em, fechado_em, esperado, contado FROM caixas WHERE fechado_em BETWEEN ? AND ? ORDER BY id DESC', ...p),
    };
  }

  return { ganchos, enderecoTexto, ler, daMesa, mesaValida, pedirNaMesa, novaVenda, mandarParaCozinha, pagar, cancelarItem, desconto, clienteECupom, servico, trocarMesa, juntarMesas, separarMesa, cancelar, andarEntrega, receberExterno, canceladoNoCanal,
    caixaAberto, abrirCaixa, movimentar, fecharCaixa, mesas, abertas, entregas, relatorio, anotar,
    querConta: (mesa) => { const id = daMesa(mesaValida(mesa)); exigir(id, 'Esta mesa não tem conta aberta.'); executar('UPDATE vendas SET quer_conta = 1 WHERE id = ?', id); return ler(id); } };
}

module.exports = { criarVendas };
