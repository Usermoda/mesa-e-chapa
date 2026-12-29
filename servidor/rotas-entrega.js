// =====================================================================
// ENTREGADOR: o que o motoboy vê e faz
//   1. vê os pedidos esperando entrega, do mais perto ao mais longe;
//   2. sai com alguns deles: o servidor monta a rota;
//   3. na rua o celular fica sem conexão e guarda o que ele marcou (saída, chegada e entrega);
//   4. quando a conexão volta, o celular manda tudo para cá, na ordem em que aconteceu.
// Cada envio pode chegar atrasado ou repetido: nada é contado duas vezes.
// O motoboy NÃO mexe no caixa. O pedido já diz como vai ser pago; ele só avisa se
// o cliente mudou na hora. O pedido fecha quando o caixa recebe o dinheiro dele.
// =====================================================================
const { agora } = require('./banco');
const { exigir, inteiro, texto, semCidade } = require('./util');
const { ordenarRota, distancia } = require('./mapa');

function criarEntregador(banco, vendas, mapa) {
  const { um, todos, executar, transacao } = banco;

  // O endereço da venda é um texto pronto: "Rua, número - complemento - bairro - Ref.: ..."
  function separar(v) {
    const primeira = v.endereco.split(' - ')[0], virgula = primeira.lastIndexOf(',');
    return { rua: (virgula > 0 ? primeira.slice(0, virgula) : primeira).trim(), numero: virgula > 0 ? primeira.slice(virgula + 1).trim() : '', bairro: semCidade(v.bairro, v.cidade), cidade: v.cidade || principal() };
  }
  const principal = () => { const c = banco.config(); return c.mapa_cidade ? `${c.mapa_cidade} - ${c.mapa_uf}` : ''; }; // a cidade do restaurante
  const restaurante = (c = banco.config()) => (c.origem_rua ? mapa.localizar({ rua: c.origem_rua, numero: c.origem_numero, bairro: c.origem_bairro, cidade: principal() }) : null);

  // A hora em que aconteceu de verdade. O celular manda a hora do fato (em) e a hora do envio (enviado_em),
  // as duas no relógio dele: assim a conta dá certo mesmo se esse relógio estiver errado.
  const DATA = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/, ms = (t) => Date.parse(t.replace(' ', 'T'));
  function momento(dados, minimo) {
    const hora = agora(); if (!DATA.test(dados.em) || Number.isNaN(ms(dados.em))) return hora;
    let em = dados.em;
    if (DATA.test(dados.enviado_em) && ms(dados.enviado_em) >= ms(em)) em = agora(new Date(ms(hora) - (ms(dados.enviado_em) - ms(em))));
    return em > hora ? hora : em < minimo ? minimo : em;
  }

  // Só o que o motoboy precisa para entregar
  function parada(id, c, inicio) {
    const v = vendas.ler(id), e = separar(v), posicao = mapa.localizar(e);
    return { id: v.id, canal: v.canal, externo_numero: v.externo_numero, aberta_em: v.aberta_em, na_cozinha: v.entrega_status === 'cozinha',
      cliente: v.cliente?.nome || 'Cliente', telefone: v.cliente?.telefone || '', endereco: v.endereco, bairro: v.bairro,
      // Texto para o aplicativo de mapa: só o endereço, sem nome, telefone nem complemento
      busca: [[e.rua, e.numero].filter(Boolean).join(', '), e.bairro, e.cidade].filter(Boolean).join(', '),
      posicao, km: posicao && inicio ? Math.round(distancia(inicio, posicao) * 10) / 10 : null,
      itens: v.itens.filter((i) => !i.cancelado_em).map((i) => ({ qtd: i.qtd, nome: i.nome, detalhes: i.detalhes })), recado: v.recado,
      total: v.total, falta: v.falta, pagamento: v.pagamento_previsto, troco_para: v.troco_para };
  }

  function lista(eu) {
    const c = banco.config(), inicio = restaurante(c);
    const minhas = todos(`SELECT m.venda_id, m.saiu_em, m.chegou_em FROM entregas_motoboy m JOIN vendas v ON v.id = m.venda_id
      WHERE m.funcionario_id = ? AND m.resultado = '' AND v.status = 'aberta' AND v.entrega_status = 'rua' ORDER BY m.ordem, m.venda_id`, eu.id);
    // Esperando: na cozinha, ou já marcado "saiu" no caixa mas sem dizer com quem
    const esperando = todos(`SELECT v.id, m.motivo FROM vendas v LEFT JOIN entregas_motoboy m ON m.venda_id = v.id
      WHERE v.status = 'aberta' AND v.tipo = 'entrega' AND v.entrega_status IN ('cozinha','rua') AND (m.venda_id IS NULL OR m.resultado = 'voltou') ORDER BY v.id`);
    // Entregues por ele que ainda precisam ser acertadas no caixa
    const acertar = todos(`SELECT m.venda_id, COALESCE(f.nome, v.pagamento_previsto) AS forma FROM entregas_motoboy m JOIN vendas v ON v.id = m.venda_id LEFT JOIN formas_pagamento f ON f.id = m.forma_id
      WHERE m.funcionario_id = ? AND m.resultado = 'entregue' AND v.status = 'aberta' ORDER BY m.venda_id`, eu.id)
      .map((l) => ({ id: l.venda_id, forma: l.forma, valor: vendas.ler(l.venda_id).falta })).filter((l) => l.valor > 0);
    const longe = (p) => p.km ?? Infinity;
    return { tem_mapa: !!mapa.situacao().mapa, restaurante: !!inicio, inicio: inicio && { lat: inicio.lat, lng: inicio.lng }, formas: todos('SELECT id, nome, tipo FROM formas_pagamento WHERE ativo = 1 ORDER BY id'),
      minhas: minhas.map((l) => ({ ...parada(l.venda_id, c, inicio), saiu_em: l.saiu_em, chegou_em: l.chegou_em })),
      esperando: esperando.map((l) => ({ ...parada(l.id, c, inicio), voltou: l.motivo || '' })).sort((a, b) => (longe(a) === longe(b) ? a.id - b.id : longe(a) - longe(b))),
      acertar };
  }

  // Pega os pedidos e monta a rota. Devolve quais ainda estavam na cozinha, para avisar o iFood/99.
  function sair(dados, eu) {
    exigir(Array.isArray(dados.pedidos) && dados.pedidos.length > 0 && dados.pedidos.length <= 30, 'Escolha pelo menos um pedido.');
    return transacao(() => {
      const mudaram = [];
      for (const id of new Set(dados.pedidos.map((x) => inteiro(x, 'pedido', 1)))) {
        const v = vendas.ler(id), m = um('SELECT m.*, f.nome FROM entregas_motoboy m JOIN funcionarios f ON f.id = m.funcionario_id WHERE m.venda_id = ?', id);
        exigir(v.status === 'aberta' && v.tipo === 'entrega' && ['cozinha', 'rua'].includes(v.entrega_status), `O pedido ${id} não está mais esperando entrega.`, 409);
        if (m && m.resultado === '' && m.funcionario_id === eu.id) continue; // toque duplo
        exigir(!m || m.resultado === 'voltou', `O pedido ${id} já saiu com ${m?.nome}.`, 409);
        if (v.entrega_status === 'cozinha') { vendas.andarEntrega(id, 'rua'); mudaram.push(v); }
        executar(`INSERT INTO entregas_motoboy (venda_id, funcionario_id, saiu_em) VALUES (?,?,?)
          ON CONFLICT(venda_id) DO UPDATE SET funcionario_id = excluded.funcionario_id, saiu_em = excluded.saiu_em, resultado = '', resultado_em = NULL, forma_id = NULL, motivo = '', chegou_em = NULL`, id, eu.id, momento(dados, m?.resultado_em || v.aberta_em));
      }
      const rota = ordenarRota(restaurante(), lista(eu).minhas);
      rota.forEach((p, i) => executar('UPDATE entregas_motoboy SET ordem = ? WHERE venda_id = ?', i, p.id));
      return mudaram;
    });
  }

  // O que aconteceu na porta do cliente: chegou, entregue ou voltou. Pode chegar atrasado e repetido.
  // Devolve { aviso } quando o motoboy precisa saber de algo.
  function resultado(id, dados, eu) {
    return transacao(() => {
      exigir(['chegou', 'entregue', 'voltou'].includes(dados.resultado), 'Resultado inválido.');
      const m = um('SELECT * FROM entregas_motoboy WHERE venda_id = ? AND funcionario_id = ?', id, eu.id);
      exigir(m, 'Este pedido não está com você.', 409);
      if (m.resultado === dados.resultado) return {}; // o celular repetiu o envio
      const v = vendas.ler(id);
      if (v.status === 'cancelada') return { aviso: `O pedido ${id} foi cancelado enquanto você estava na rua. Fale com o caixa.` };
      if (v.entrega_status !== 'rua') return {}; // o caixa já fechou este pedido
      if (dados.resultado === 'chegou') {
        if (!m.chegou_em && !m.resultado) executar('UPDATE entregas_motoboy SET chegou_em = ? WHERE venda_id = ?', momento(dados, m.saiu_em), id);
        return {};
      }
      exigir(m.resultado === '', 'Este pedido já foi confirmado de outro jeito.', 409);
      const em = momento(dados, m.chegou_em || m.saiu_em);
      let forma = null, motivo = '';
      if (dados.resultado === 'voltou') motivo = texto(dados.motivo, 'Motivo', 100);
      else if (v.falta > 0) {
        const f = dados.forma_id === undefined ? um('SELECT id, nome FROM formas_pagamento WHERE nome = ? ORDER BY ativo DESC', v.pagamento_previsto)
          : um('SELECT id, nome FROM formas_pagamento WHERE id = ?', inteiro(dados.forma_id, 'forma de pagamento', 1));
        exigir(f || dados.forma_id === undefined, 'Forma de pagamento não encontrada.');
        forma = f?.id ?? null;
        // O cliente mudou na hora: o caixa já vê a forma nova ao receber
        if (f && f.nome !== v.pagamento_previsto) executar('UPDATE vendas SET pagamento_previsto = ? WHERE id = ?', f.nome, id);
      }
      executar('UPDATE entregas_motoboy SET resultado = ?, resultado_em = ?, forma_id = ?, motivo = ? WHERE venda_id = ?', dados.resultado, em, forma, motivo, id);
      if (dados.resultado === 'entregue' && v.falta === 0) vendas.andarEntrega(id, 'entregue');
      vendas.anotar(eu, dados.resultado === 'entregue' ? 'entregou pedido' : 'voltou com pedido', `${id}${motivo && ': ' + motivo}`);
      return {};
    });
  }

  // Para a tela Entregas do caixa: com quem está cada pedido
  const deQuem = (id) => um(`SELECT f.nome, m.saiu_em, m.chegou_em, m.resultado, m.resultado_em, p.nome AS forma, m.motivo FROM entregas_motoboy m
    JOIN funcionarios f ON f.id = m.funcionario_id LEFT JOIN formas_pagamento p ON p.id = m.forma_id WHERE m.venda_id = ?`, id) || null;

  // O motoboy já entregou e o caixa acabou de receber: o pedido fecha sozinho
  function fecharEntregue(v) {
    const entregue = v.entrega_status === 'rua' && v.falta === 0 && v.status === 'aberta' && um("SELECT 1 FROM entregas_motoboy WHERE venda_id = ? AND resultado = 'entregue'", v.id);
    return entregue ? vendas.andarEntrega(v.id, 'entregue') : v;
  }

  return { lista, sair, fecharEntregue, resultado, deQuem, restaurante, principal };
}

module.exports = { criarEntregador };
