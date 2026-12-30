// =====================================================================
// CARDÁPIO ONLINE: as regras do pedido que o cliente faz de casa.
// As páginas do cliente ficam em telas/publico, e quem conversa com elas é o
// servidor/publico.js. Aqui ninguém entrou com senha: nada do que chega é de
// confiança, e nada do que sai pode contar quem são os outros clientes.
// =====================================================================
const crypto = require('node:crypto');
const Formatos = require('../telas/formatos.js');
const { agora } = require('./banco');
const { Aviso, exigir, texto, inteiro, chave: validarChave, hashToken, reais, comCidade } = require('./util');
const { lerSemana, situacao, resumo } = require('./horarios');
const { criarAvisosCelular } = require('./avisos-celular');

const MINUTO = 60_000, HORA = 60 * MINUTO;
const DIA = 24 * HORA;

// Conta quantas vezes algo aconteceu num espaço de tempo. Passou do limite, avisa para esperar
function criarContador(relogio = Date.now) {
  const vezes = new Map(); // chave -> { n, ate }
  return (chave, maximo, tempo, aviso) => {
    if (vezes.size > 5000) for (const [k, v] of vezes) if (v.ate < relogio()) vezes.delete(k); // não deixa a memória crescer
    let v = vezes.get(chave);
    if (!v || v.ate < relogio()) { v = { n: 0, ate: relogio() + tempo }; vezes.set(chave, v); }
    exigir(++v.n <= maximo, aviso, 429);
  };
}

// chegou(venda) é chamado quando entra um pedido que espera alguém aceitar
function criarPedidosOnline(banco, vendas, fidelidade, taxas, chegou = () => {}, opcoesAviso, temModulo = () => true) {
  const { um, todos, executar, transacao } = banco;
  // O pedido como o cliente vê, para o aviso que vai ao celular dele
  const avisos = criarAvisosCelular(banco, (vendaId) => {
    const v = um('SELECT v.id, v.numero, v.tipo, v.status, v.entrega_status, o.codigo FROM vendas v JOIN pedidos_online o ON o.venda_id = v.id WHERE v.id = ?', vendaId);
    return v && { ...v, etapa: etapaDe(v) };
  }, opcoesAviso);
  const contar = criarContador();

  // O cliente pode escrever qualquer coisa: tira quebra de linha e caracteres invisíveis antes de conferir
  const limpo = (v, nome, max, obrigatorio = true) => texto(typeof v === 'string' ? v.replace(/\p{C}+/gu, ' ').replace(/\s+/g, ' ') : '', nome, max, obrigatorio);
  // "+55 (51) 90000-0000" vira "51900000000"
  function telefone(v) {
    const n = Formatos.limpar('telefone', v), problema = n ? Formatos.problema('telefone', n) : 'Falta o telefone com DDD';
    exigir(!problema, problema + '.'); return n;
  }
  const doTelefone = (n) => { const m = Formatos.mesmos(n); return um(`SELECT id, nome FROM clientes WHERE telefone IN (${m.map(() => '?')}) ORDER BY telefone = ? DESC, id`, ...m, n); };

  // ---------- Está recebendo pedidos agora? ----------
  function estado(cfg = banco.config(), quando = new Date()) {
    const h = situacao(lerSemana(cfg.online_horarios), quando), pausado = cfg.online_pausa > agora(quando);
    const ligado = cfg.online_ligado === '1' && cfg.usa_delivery === '1' && temModulo('cardapio');
    return { ligado, pausado, no_horario: h.aberto, aberto: ligado && h.aberto && !pausado, fecha: h.fecha || '', abre: h.abre || '', fim: h.fim };
  }
  // A pausa acaba sozinha no fim do horário de hoje. Assim ninguém esquece o cardápio parado no dia seguinte.
  function pausar(sim) {
    const { fim } = estado();
    banco.salvarConfig({ online_pausa: sim ? agora(fim || new Date(Date.now() + 12 * HORA)) : '' });
  }

  // Produto que o cliente pode ver e pedir agora. O que está em falta some da página.
  const VISIVEL = `FROM produtos p JOIN categorias c ON c.id = p.categoria_id AND c.ativo = 1 WHERE p.ativo = 1 AND p.online = 1 AND p.alcoolico = 0 AND p.disponivel = 1
    AND (p.controla_estoque = 0 OR p.estoque > 0 OR (SELECT valor FROM config WHERE chave = 'estoque_bloquear') = '0')`;
  const visivel = (id) => um(`SELECT p.id, p.nome ${VISIVEL} AND p.id = ?`, id);

  // Quem está vendendo. O Decreto 7.962/2013 pede nome, CNPJ, endereço e contato em lugar de destaque.
  // A razão social antiga de MEI termina com o CPF da pessoa: ele não vai para a página
  const empresa = (c) => ({ razao_social: c.razao_social.replace(/[\s-]*\d{3}\.?\d{3}\.?\d{3}-?\d{2}\s*$/, ''), cnpj: c.cnpj, telefone: c.loja_telefone,
    endereco: [[c.origem_rua, c.origem_numero].filter(Boolean).join(', '), c.loja_complemento, c.origem_bairro, [c.loja_cidade, c.loja_uf].filter(Boolean).join(' - '), c.loja_cep && `CEP ${Formatos.mascara('cep', c.loja_cep)}`].filter(Boolean).join(', ') });

  // ---------- Tudo o que a página do cliente mostra ----------
  function loja() {
    const c = banco.config(), e = estado(c);
    return {
      nome: c.nome_restaurante, cor: c.cor, whatsapp: c.online_whatsapp, logo: c.logo ? '/api/logo?v=' + hashToken(c.logo).slice(0, 12) : '',
      empresa: empresa(c),
      avisos: avisos.chavePublica(), // com ela o celular do cliente cria o endereço dos avisos
      aberto: e.aberto, pausado: e.ligado && e.no_horario && e.pausado, fecha: e.fecha, abre: e.ligado && !e.no_horario ? e.abre : '', horarios: resumo(lerSemana(c.online_horarios)),
      prazo: c.online_prazo, prazo_buscar: c.online_prazo_buscar, cupons: fidelidade.ligada(), buscar: c.online_buscar === '1', minimo: Number(c.online_minimo),
      bairros: todos('SELECT id, nome, taxa, cidade, por_km FROM bairros WHERE ativo = 1 ORDER BY nome COLLATE NOCASE, cidade').map(({ cidade, ...b }) => ({ ...b, nome: comCidade(b.nome, cidade) })),
      formas: todos('SELECT id, nome, tipo FROM formas_pagamento WHERE ativo = 1 ORDER BY id'),
      categorias: todos('SELECT id, nome FROM categorias WHERE ativo = 1 ORDER BY ordem, id'),
      produtos: todos(`SELECT p.id, p.categoria_id, p.nome, p.descricao, p.preco, p.foto ${VISIVEL} ORDER BY p.nome COLLATE NOCASE`),
      opcoes: todos('SELECT id, categoria_id, produto_id, nome, preco FROM opcoes WHERE ativo = 1 ORDER BY preco, id'),
    };
  }

  // ---------- Cupom e fidelidade ----------
  const codigoCupom = (c) => (typeof c === 'string' ? c.slice(0, 30) : '');
  // O telefone digitado não prova quem é. Só confiamos num celular que já recebeu um pedido com aquele telefone.
  const provado = (aparelho, clienteId) => !!(aparelho && clienteId && um("SELECT 1 FROM pedidos_online o JOIN vendas v ON v.id = o.venda_id WHERE o.aparelho_id = ? AND v.cliente_id = ? AND o.entregue_em IS NOT NULL", aparelho, clienteId));
  // Para os outros, não contamos se aquele telefone já comprou aqui ou já usou o cupom
  function semContar(fone, aparelho, fazerIsto) {
    try { return fazerIsto(); } catch (e) {
      if (e instanceof Aviso && /^Este (cupom vale só no primeiro|cliente já usou)/.test(e.message)) throw new Aviso(provado(aparelho, doTelefone(fone)?.id) ? e.message : 'Este cupom não vale para este pedido.', 400);
      throw e;
    }
  }
  // Quanto o cupom desconta, antes de enviar. O pedido confere tudo de novo.
  function verCupom(d, { aparelho = null } = {}) {
    const fone = telefone(d.telefone), itens = Array.isArray(d.itens) ? d.itens.slice(0, 40).map((i) => ({ produto_id: inteiro(i?.produto_id, 'produto', 1), preco: inteiro(i?.preco, 'preço') })) : [];
    exigir(['entrega', 'retirada'].includes(d.tipo), 'Escolha como quer receber o pedido.'); exigir(codigoCupom(d.codigo).trim(), 'Escreva o código do cupom.');
    const { codigo, nome, texto: frase, desconto } = semContar(fone, aparelho, () => fidelidade.conferir({ codigo: codigoCupom(d.codigo), cliente_id: doTelefone(fone)?.id, telefone: fone, tipo: d.tipo, subtotal: inteiro(d.subtotal, 'subtotal'), taxa: inteiro(d.taxa ?? 0, 'taxa'), itens }));
    return { codigo, nome, texto: frase, desconto };
  }
  // Quantos pedidos faltam e quais prêmios a pessoa tem. null = celular que ainda não provou de quem é
  function premios(fone, aparelho) {
    let id; try { id = doTelefone(telefone(fone))?.id; } catch { return { cliente: null }; }
    if (!fidelidade.ligada() || !provado(aparelho, id)) return { cliente: null };
    const { feitos, precisa, faltam, ganha, premios: lista } = fidelidade.doCliente(id);
    return { cliente: { feitos, precisa, faltam, ganha, premios: lista.map(({ codigo, texto: frase, vale_ate, minimo }) => ({ codigo, texto: frase, vale_ate, minimo })) } };
  }

  // Quanto custa entregar neste endereço: a taxa do bairro ou, se ele cobra por quilometragem, a da distância
  function entrega(x) {
    const bairro = um('SELECT id, nome, taxa, cidade, por_km FROM bairros WHERE id = ? AND ativo = 1', inteiro(x.bairro_id, 'bairro', 1));
    exigir(bairro, 'Escolha o bairro.');
    return { bairro, taxa: taxas.calcular({ rua: limpo(x.rua, 'Rua', 120), numero: limpo(x.numero, 'Número', 20) }, bairro).taxa };
  }

  // ---------- Fazer o pedido ----------
  // origem = { aparelho: id do celular ou null, ip }. Devolve { codigo, aparelho }
  function fazer(d, { aparelho = null, ip = '' } = {}) {
    const chave = 'web-' + validarChave(d.chave);
    exigir(chave.length <= 64, 'Pedido sem identificação. Tente de novo.');
    // A internet do cliente caiu e o celular mandou de novo: devolve o pedido que já entrou
    const ja = um('SELECT o.codigo FROM envios e JOIN pedidos_online o ON o.venda_id = e.venda_id WHERE e.chave = ?', chave);
    if (ja) return { codigo: ja.codigo, repetido: true };

    const cfg = banco.config(), e = estado(cfg);
    exigir(e.aberto, e.pausado ? 'O restaurante parou de receber pedidos por enquanto. Seu pedido continua guardado aqui.' : 'O restaurante está fechado agora. Seu pedido continua guardado aqui.', 409);
    exigir(d.tipo === 'entrega' || (d.tipo === 'retirada' && cfg.online_buscar === '1'), 'Escolha como quer receber o pedido.');
    const nome = limpo(d.nome, 'Seu nome', 80), fone = telefone(d.telefone);
    let endereco = null;
    if (d.tipo === 'entrega') {
      const x = d.endereco && typeof d.endereco === 'object' ? d.endereco : {};
      const { bairro, taxa } = entrega(x);
      endereco = { rua: limpo(x.rua, 'Rua', 120), numero: limpo(x.numero, 'Número', 20), complemento: limpo(x.complemento, 'Complemento', 80, false), referencia: limpo(x.referencia, 'Referência', 120, false),
        bairro_id: bairro.id, bairro: bairro.nome, cidade: bairro.cidade, taxa };
    }
    exigir(Array.isArray(d.itens) && d.itens.length > 0 && d.itens.length <= 40, 'Escolha pelo menos um item.');
    const itens = d.itens.map((i) => {
      exigir(i && typeof i === 'object', 'Item inválido.');
      const p = visivel(inteiro(i.produto_id, 'produto', 1));
      exigir(p, 'Um dos produtos acabou ou saiu do cardápio. Confira o seu pedido.', 409);
      return { produto_id: p.id, qtd: inteiro(i.qtd, 'quantidade', 1, 50), opcoes: i.opcoes, obs: limpo(i.obs, 'Recado do lanche', 80, false) };
    });

    // Limites contra pedido de brincadeira. Muitos celulares dividem o mesmo endereço de internet, por isso o do IP é maior.
    const cheio = 'Você já tem pedidos esperando o restaurante responder. Aguarde um pouco ou chame o restaurante.';
    const esperando = (onde, ...v) => um(`SELECT COUNT(*) AS n FROM vendas v JOIN pedidos_online o ON o.venda_id = v.id WHERE v.status = 'aberta' AND v.entrega_status = 'novo'${onde}`, ...v).n;
    if (aparelho) exigir(esperando(' AND o.aparelho_id = ?', aparelho) < 2, cheio, 429);
    exigir(esperando(' AND v.cliente_telefone = ?', fone) < 2, cheio, 429);
    exigir(esperando('') < 60, 'O restaurante está com muitos pedidos agora. Tente de novo em alguns minutos.', 429);
    const espere = 'Muitos pedidos seguidos. Espere um pouco ou chame o restaurante.';
    if (aparelho) contar('aparelho:' + aparelho, 8, HORA, espere);
    if (ip) contar('ip:' + ip, 20, HORA, espere);

    const gerente = um("SELECT id FROM funcionarios WHERE papel = 'admin' AND ativo = 1 ORDER BY id LIMIT 1");
    const codigo = crypto.randomBytes(16).toString('base64url');
    const r = semContar(fone, aparelho, () => transacao(() => {
      const v = vendas.novaVenda({ chave, tipo: d.tipo, forma_id: d.forma_id, troco_para: d.troco_para, recado: limpo(d.recado, 'Recado', 200, false), itens, cupom: codigoCupom(d.cupom) }, gerente, { nome, telefone: fone, endereco, cliente_id: doTelefone(fone)?.id });
      exigir(d.tipo !== 'entrega' || v.subtotal >= Number(cfg.online_minimo), `O pedido mínimo para entrega é ${reais(Number(cfg.online_minimo))}.`);
      // O cliente só paga o valor que ele viu. Se o preço ou a taxa mudou no meio, mostramos o novo antes.
      exigir(v.total === inteiro(d.total, 'total'), `O preço mudou. O total agora é ${reais(v.total)}. Confira e envie de novo.`, 409);
      exigir(!v.troco_para || v.troco_para >= v.total, 'O troco precisa ser para um valor maior que o total.');
      let id = aparelho, novo = '';
      if (!id) { novo = crypto.randomBytes(32).toString('base64url'); id = executar('INSERT INTO aparelhos_online (token_hash, criado_em, visto_em) VALUES (?,?,?)', hashToken(novo), agora(), agora()).id; }
      executar('INSERT INTO pedidos_online (venda_id, codigo, aparelho_id, endereco, ofertas) VALUES (?,?,?,?,?)', v.id, codigo, id, endereco ? JSON.stringify(endereco) : '', d.ofertas === true ? 1 : 0);
      return { codigo, aparelho: novo, id: v.id };
    }));
    if (cfg.online_aceitar === '1') vendas.andarEntrega(r.id, 'cozinha'); else chegou(vendas.ler(r.id));
    return { codigo: r.codigo, aparelho: r.aparelho };
  }

  // Descobre qual celular é, pelo código guardado nele
  function aparelho(token) {
    const a = token && um('SELECT id, visto_em FROM aparelhos_online WHERE token_hash = ?', hashToken(token));
    if (!a) return null;
    const hoje = agora(); if (a.visto_em.slice(0, 10) !== hoje.slice(0, 10)) executar('UPDATE aparelhos_online SET visto_em = ? WHERE id = ?', hoje, a.id);
    return a.id;
  }

  // ---------- Acompanhar ----------
  // Quem tem o endereço da página vê o pedido. Por isso ela não traz nome, telefone nem endereço.
  const achar = (codigo) => { const o = um('SELECT * FROM pedidos_online WHERE codigo = ?', codigo); exigir(o, 'Não encontramos este pedido.', 404); return o; };
  // O motoboy confirmou a entrega. No restaurante o pedido continua aberto até o caixa receber o dinheiro, mas para o cliente já acabou.
  const entregueEm = (vendaId) => um("SELECT resultado_em FROM entregas_motoboy WHERE venda_id = ? AND resultado = 'entregue'", vendaId)?.resultado_em;
  const etapaDe = (v) => (v.status === 'cancelada' ? 'cancelado' : entregueEm(v.id) ? 'entregue' : v.entrega_status);
  function acompanhar(codigo) {
    const o = achar(codigo), v = vendas.ler(o.venda_id), cfg = banco.config(), naPorta = entregueEm(v.id);
    const etapa = etapaDe(v), h = (x) => (x || '').slice(11, 16);
    return { codigo, numero: v.numero, tipo: v.tipo, etapa, motivo: etapa === 'cancelado' ? v.motivo_cancelamento : '',
      horas: { novo: h(v.aberta_em), cozinha: h(o.aceito_em), rua: h(o.saiu_em), entregue: h(naPorta || o.entregue_em) }, previsao: ['novo', 'cancelado', 'entregue'].includes(etapa) ? '' : previsao(o.aceito_em, v.tipo === 'entrega' ? cfg.online_prazo : cfg.online_prazo_buscar),
      itens: v.itens.filter((i) => !i.cancelado_em).map(({ nome, qtd, preco, detalhes }) => ({ nome, qtd, valor: preco * qtd, detalhes })),
      taxa: v.taxa_entrega, desconto: v.desconto, cupom: v.cupom && { nome: v.cupom.nome, desconto: v.cupom.desconto }, total: v.total, falta: v.falta, pagamento: v.pagamento_previsto, troco_para: v.troco_para };
  }
  // Aceito às 19:30 com prazo "40 a 60":  "20:10 e 20:30"
  function previsao(aceito, prazo) {
    if (!aceito) return '';
    const base = new Date(aceito.replace(' ', 'T'));
    return prazo.split(' a ').map((m) => agora(new Date(base.getTime() + Number(m) * MINUTO)).slice(11, 16)).join(' e ');
  }
  // O cliente só desiste sozinho enquanto o restaurante não aceitou
  function desistir(codigo) {
    const { venda_id } = achar(codigo);
    transacao(() => {
      const v = vendas.ler(venda_id);
      if (v.status === 'cancelada') return;
      exigir(v.entrega_status === 'novo', 'O restaurante já aceitou o pedido. Fale com ele para cancelar.', 409);
      avisos.esquecer(venda_id); // foi ele mesmo: não precisa de aviso
      vendas.cancelar(venda_id, 'O cliente desistiu', { id: v.funcionario_id });
    });
    return acompanhar(codigo);
  }

  // ---------- No restaurante ----------
  // O que a tela Entregas mostra a mais num pedido online
  function paraRestaurante(v) {
    if (v.origem !== 'online') return null;
    const o = um('SELECT aparelho_id, codigo FROM pedidos_online WHERE venda_id = ?', v.id), cfg = banco.config(), novo = v.entrega_status === 'novo';
    const cadastro = novo && doTelefone(v.cliente_telefone);
    const situacao = v.entrega_status === 'rua' ? 'saiu para entrega.' : v.tipo === 'retirada' ? 'está pronto. Já pode vir buscar!' : 'foi aceito e está sendo feito.';
    return { avisos: avisos.recebe(v.id), // recebe os avisos no celular? "mensagem" serve para avisar pelo WhatsApp quem não recebe
      mensagem: `Olá! Aqui é do ${cfg.nome_restaurante}. Seu pedido ${v.numero} ${situacao}${cfg.online_endereco && o ? `\nAcompanhe: ${cfg.online_endereco}/#pedido/${o.codigo}` : ''}`,
      // "primeiro": este celular ainda não teve nenhum pedido aceito
      primeiro: novo && !(o?.aparelho_id && um('SELECT 1 FROM pedidos_online WHERE aparelho_id = ? AND aceito_em IS NOT NULL', o.aparelho_id)),
      cadastro: cadastro ? cadastro.nome : '' };
  }
  function recusar(id, motivo, eu) {
    return transacao(() => {
      const v = vendas.ler(id);
      exigir(v.origem === 'online' && v.entrega_status === 'novo' && v.status === 'aberta', 'Este pedido já mudou. Confira a tela.', 409);
      return vendas.cancelar(id, texto(motivo, 'Motivo', 100), eu);
    });
  }

  // Alguém aceitou: agora sim o cliente entra no cadastro, com o endereço, e o pedido fica no nome dele
  function ligarCliente(v) {
    const o = um('SELECT endereco, ofertas FROM pedidos_online WHERE venda_id = ?', v.id);
    const id = doTelefone(v.cliente_telefone)?.id ?? executar('INSERT INTO clientes (nome, telefone, criado_em) VALUES (?,?,?)', v.cliente_nome, v.cliente_telefone, agora()).id;
    if (o.ofertas) fidelidade.querOfertas(id, true); // caixa desmarcada não tira uma autorização que já existia
    if (o.endereco) {
      const e = JSON.parse(o.endereco);
      const igual = (x) => ['rua', 'numero', 'complemento'].every((k) => x[k].toLowerCase() === e[k].toLowerCase()) && x.bairro_id === e.bairro_id;
      if (!todos('SELECT * FROM enderecos WHERE cliente_id = ? AND ativo = 1', id).some(igual)) executar('INSERT INTO enderecos (cliente_id, apelido, rua, numero, bairro_id, complemento, referencia) VALUES (?,?,?,?,?,?,?)', id, 'Pedido online', e.rua, e.numero, e.bairro_id, e.complemento, e.referencia);
    }
    executar("UPDATE vendas SET cliente_id = ?, cliente_nome = '', cliente_telefone = '' WHERE id = ?", id, v.id);
  }
  const COLUNA = { cozinha: 'aceito_em', rua: 'saiu_em', entregue: 'entregue_em' };
  vendas.ganchos.andou = (v, para) => {
    if (v.origem !== 'online') return;
    if (v.entrega_status === 'novo') ligarCliente(v);
    executar(`UPDATE pedidos_online SET ${COLUNA[para]} = ?, endereco = '' WHERE venda_id = ?`, agora(), v.id);
    avisos.mudou(v.id);
  };
  vendas.ganchos.cancelou = (v) => { if (v.origem === 'online') { executar("UPDATE pedidos_online SET endereco = '' WHERE venda_id = ?", v.id); avisos.mudou(v.id); } };
  vendas.ganchos.entregou = (v) => { if (v.origem === 'online') avisos.mudou(v.id); }; // o motoboy confirmou, com ou sem dinheiro a receber

  // ---------- Dados pessoais (LGPD) ----------
  // O cliente pediu para apagar os dados pelo celular dele. As vendas ficam, sem nome nem endereço.
  function esquecer(id) {
    return transacao(() => {
      const minhas = todos('SELECT v.id, v.status, v.cliente_id FROM vendas v JOIN pedidos_online o ON o.venda_id = v.id WHERE o.aparelho_id = ?', id);
      const abertas = minhas.filter((v) => v.status === 'aberta');
      exigir(!abertas.length || !abertas.every((v) => entregueEm(v.id)), 'O restaurante ainda está fechando a conta do seu último pedido. Tente de novo mais tarde.', 409);
      exigir(!abertas.length, 'Você tem um pedido em andamento. Apague depois que ele chegar.', 409);
      const nascido = um('SELECT criado_em FROM aparelhos_online WHERE id = ?', id).criado_em;
      const limpar = "UPDATE vendas SET cliente_id = NULL, cliente_nome = '', cliente_telefone = '', endereco = '' WHERE id = ?";
      let ficou = false;
      const fregueses = new Set(minhas.map((v) => v.cliente_id).filter(Boolean));
      for (const v of minhas) { executar(limpar, v.id); avisos.esquecer(v.id); }
      // Só apaga o cadastro que nasceu deste celular. Um cadastro mais antigo pode ser de outra pessoa:
      // o telefone digitado na página não prova quem é.
      for (const c of fregueses) {
        const cadastro = um('SELECT criado_em FROM clientes WHERE id = ?', c);
        if (cadastro.criado_em < nascido || um('SELECT 1 FROM vendas WHERE cliente_id = ?', c)) { ficou = true; continue; }
        executar('DELETE FROM enderecos WHERE cliente_id = ?', c); fidelidade.esquecer(c); executar('DELETE FROM clientes WHERE id = ?', c);
      }
      executar('DELETE FROM aparelhos_online WHERE id = ?', id);
      return { ok: true, ficou };
    });
  }
  // Uma vez por dia: pedido recusado perde os dados do cliente depois de 7 dias, e celular que sumiu há 1 ano é esquecido
  function faxina() {
    const antes = (tempo) => agora(new Date(Date.now() - tempo));
    executar("UPDATE vendas SET cliente_nome = '', cliente_telefone = '', endereco = '' WHERE origem = 'online' AND status = 'cancelada' AND cliente_id IS NULL AND cliente_nome <> '' AND encerrada_em < ?", antes(7 * DIA));
    executar('DELETE FROM aparelhos_online WHERE visto_em < ?', antes(365 * DIA));
    avisos.faxina();
  }

  const pedirAvisos = (codigo, dados) => avisos.pedirAvisos(achar(codigo).venda_id, dados);
  return { avisos, pedirAvisos, estado, pausar, loja, visivel, entrega, fazer, aparelho, acompanhar, desistir, paraRestaurante, recusar, esquecer, faxina, contar, verCupom, premios };
}

// ---------- Página reserva ----------
// Com o computador desligado, quem abre o endereço pela primeira vez vê um erro do Cloudflare. Este código, colado
// num "Worker" da conta do restaurante, mostra o horário e o WhatsApp no lugar do erro (passo a passo em docs/cardapio-online.md).
function codigoReserva({ nome, cor, whatsapp, horarios }) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const pagina = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(nome)}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:18px/1.45 system-ui,sans-serif;background:#F1F4F2;color:#16201B}main{box-sizing:border-box;width:min(100%,26rem);padding:1.5rem;text-align:center}h1{margin:0 0 .5rem}dl{background:#fff;border-radius:14px;padding:1rem;display:grid;grid-template-columns:auto auto;gap:.4rem 1rem;text-align:left}dd{margin:0;text-align:right}a{display:block;padding:1rem;border-radius:12px;background:${esc(cor)};color:#fff;font-weight:700;text-decoration:none}</style>
<main><h1>${esc(nome)}</h1><p>Não estamos recebendo pedidos pela internet agora.</p><dl>${horarios.map((h) => `<dt>${esc(h.dias)}</dt><dd>${esc(h.horas)}</dd>`).join('')}</dl>${whatsapp ? `<a href="https://wa.me/55${esc(whatsapp)}">Chamar no WhatsApp</a>` : ''}</main></html>`;
  return `// Página reserva do cardápio online. Aparece quando o computador do restaurante está desligado.
const PAGINA = ${JSON.stringify(pagina)};

export default {
  async fetch(pedido) {
    let resposta = null;
    try { resposta = await fetch(pedido); } catch { /* o computador não respondeu */ }
    const desligado = !resposta || [502, 503, 504, 520, 521, 522, 523, 524, 530].includes(resposta.status);
    const querPagina = pedido.method === 'GET' && (pedido.headers.get('accept') || '').includes('text/html');
    if (desligado && querPagina) return new Response(PAGINA, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
    return resposta || new Response('Fora do ar', { status: 503 });
  },
};
`;
}

module.exports = { criarPedidosOnline, criarContador, codigoReserva };
