// =====================================================================
// INTEGRAÇÕES: iFood, 99Food e Uber Direct
// Ficam DESLIGADAS até o gerente preencher os dados em Ajustes.
//
// Como funciona o iFood e a 99Food:
//   1. a cada 30 segundos perguntamos "tem novidade?" (polling);
//   2. pedido novo -> buscamos os detalhes -> traduzimos -> gravamos;
//   3. só DEPOIS de gravar avisamos que recebemos (se faltar luz, ele volta).
//
// ATENÇÃO: isto foi testado só com um servidor de mentira. Antes de usar de
// verdade é preciso ter as credenciais e passar pela homologação de cada
// empresa, conferindo os endereços abaixo na documentação oficial.
// =====================================================================
const { agora } = require('./banco');
const { Aviso, exigir, texto } = require('./util');

const CANAIS = {
  ifood: {
    nome: 'iFood', campos: { cliente_id: 'Client ID', cliente_segredo: 'Client Secret', loja: 'Código da loja (Merchant ID)' },
    base: () => 'https://merchant-api.ifood.com.br',
    rotas: { token: '/authentication/v1.0/oauth/token', eventos: '/events/v1.0/events:polling', recebido: '/events/v1.0/events/acknowledgment', pedido: '/order/v1.0/orders/' },
    corpoToken: (c) => ({ grantType: 'client_credentials', clientId: c.cliente_id, clientSecret: c.cliente_segredo }),
  },
  '99food': { // segue o padrão aberto "Open Delivery", da Abrasel
    nome: '99Food', campos: { endereco: 'Endereço da API (a 99 informa)', cliente_id: 'Client ID', cliente_segredo: 'Client Secret', loja: 'Código da loja' },
    base: (c) => c.endereco,
    rotas: { token: '/oauth/token', eventos: '/v1/events:polling', recebido: '/v1/events/acknowledgment', pedido: '/v1/orders/' },
    corpoToken: (c) => ({ grant_type: 'client_credentials', client_id: c.cliente_id, client_secret: c.cliente_segredo }),
  },
  // A Uber não vende comida de restaurante no Brasil desde 2022. O Uber Direct só busca e entrega.
  uber: { nome: 'Uber Direct', soGuarda: true, campos: { cliente_id: 'Client ID', cliente_segredo: 'Client Secret', loja: 'Customer ID' } },
};

// Dinheiro pode vir como 12.5 (iFood) ou { value: 12.5 } (Open Delivery)
const centavos = (v) => { const n = Number(typeof v === 'object' && v ? v.value : v ?? 0); if (!Number.isFinite(n)) throw new Error('Pedido com valor inválido'); return Math.round(n * 100); };

// Traduz o pedido do aplicativo para o formato que vendas.receberExterno entende
function traduzir(canal, o) {
  exigir(o && o.id && Array.isArray(o.items) && o.items.length, 'Pedido incompleto.');
  const retirada = ['TAKEOUT', 'INDOOR'].includes(o.orderType || o.type);
  const e = o.delivery?.deliveryAddress || {};
  const itens = o.items.map((i) => {
    const qtd = Math.max(1, Math.round(Number(i.quantity) || 1));
    // totalPrice já inclui os adicionais; os centavos que sobrarem vão para "ajuste_canal"
    const total = i.totalPrice !== undefined ? centavos(i.totalPrice) : centavos(i.unitPrice) * qtd;
    return { nome: String(i.name).slice(0, 120), codigo: String(i.externalCode || ''), qtd, preco: Math.floor(total / qtd),
      detalhes: [...(i.options || []).map((x) => (x.quantity > 1 ? `${x.quantity}x ` : '') + x.name), i.observations || i.specialInstructions].filter(Boolean).join(', ').slice(0, 300) };
  });
  const taxa = o.total?.deliveryFee !== undefined ? centavos(o.total.deliveryFee)
    : (o.otherFees || []).filter((f) => f.type === 'DELIVERY_FEE').reduce((s, f) => s + centavos(f.price), 0);
  const total = centavos(o.total?.orderAmount);
  const naEntrega = (o.payments?.methods || []).filter((m) => m.type === 'OFFLINE' || m.type === 'PENDING');
  const nomes = { CASH: 'Dinheiro', CREDIT: 'Cartão de crédito', DEBIT: 'Cartão de débito', PIX: 'Pix' };
  const pendente = Math.min(total, o.payments?.pending !== undefined ? centavos(o.payments.pending) : 0);
  return {
    canal: CANAIS[canal].nome, id: String(o.id), numero: String(o.displayId || ''), tipo: retirada ? 'retirada' : 'entrega',
    cliente: String(o.customer?.name || 'Cliente').slice(0, 120), telefone: String(o.customer?.phone?.number || '').slice(0, 40),
    endereco: retirada ? '' : [[e.streetName || e.street, e.streetNumber || e.number].filter(Boolean).join(', ') || e.formattedAddress, e.complement, e.neighborhood || e.district, e.reference && `Ref.: ${e.reference}`].filter(Boolean).join(' - ').slice(0, 400),
    bairro: String(e.neighborhood || e.district || ''), cidade: !retirada && e.city && /^[A-Z]{2}$/.test(e.state) ? `${e.city} - ${e.state}`.slice(0, 80) : '', taxa, total, pago_online: total - pendente, itens,
    pagamento: pendente ? naEntrega.map((m) => nomes[m.method] || m.method).join(', ') || 'Conferir' : 'Já pago no aplicativo',
    troco_para: naEntrega.reduce((s, m) => s + centavos(m.cash?.changeFor ?? m.changeFor ?? 0), 0), recado: String(o.extraInfo || '').slice(0, 200),
  };
}

function criarIntegracoes(banco, vendas, avisar, { buscar = fetch, intervalo = 30_000, chegou = () => {} } = {}) {
  // "Cofre" cifra as senhas. O Electron coloca aqui o cofre do Windows.
  let cofre = { guardar: (t) => 'aberto:' + t, abrir: (t) => t.replace(/^aberto:/, '') };
  const tokens = new Map();
  const situacao = (canal, s) => banco.executar('UPDATE integracoes SET situacao = ?, em = ? WHERE canal = ?', s, agora(), canal);
  const credenciais = (canal) => { const l = banco.um('SELECT credenciais FROM integracoes WHERE canal = ?', canal); return l?.credenciais ? JSON.parse(cofre.abrir(l.credenciais)) : {}; };
  const ligada = (canal) => !!banco.um('SELECT 1 FROM integracoes WHERE canal = ? AND ativo = 1', canal);
  const porNome = (nome) => Object.keys(CANAIS).find((k) => CANAIS[k].nome === nome);

  // Sem internet, a mensagem precisa ser clara para quem está no balcão
  const pedir = async (url, opcoes) => {
    try { return await buscar(url, opcoes); } catch { throw new Aviso('Sem resposta do aplicativo. Confira a internet e tente de novo.', 502); }
  };
  async function chamar(canal, metodo, rota, corpo, repetir = true) {
    const c = credenciais(canal), def = CANAIS[canal], base = def.base(c).replace(/\/+$/, '');
    let t = tokens.get(canal);
    if (!t || t.vence < Date.now()) {
      const r = await pedir(base + def.rotas.token, { method: 'POST', body: new URLSearchParams(def.corpoToken(c)), signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Aviso(`Não aceitou os dados de acesso (código ${r.status}).`);
      const j = await r.json();
      t = { valor: j.accessToken || j.access_token, vence: Date.now() + (Number(j.expiresIn || j.expires_in || 3600) - 60) * 1000 };
      tokens.set(canal, t);
    }
    const r = await pedir(base + rota, { method: metodo, signal: AbortSignal.timeout(15_000), body: corpo ? JSON.stringify(corpo) : undefined,
      headers: { Authorization: `Bearer ${t.valor}`, ...(corpo ? { 'Content-Type': 'application/json' } : {}), ...(c.loja ? { 'x-polling-merchants': c.loja } : {}) } });
    if (r.status === 401 && repetir) { tokens.delete(canal); return chamar(canal, metodo, rota, corpo, false); }
    if (!r.ok) throw new Aviso(`O aplicativo respondeu com erro ${r.status}.`, 502);
    const t2 = await r.text();
    return t2 ? JSON.parse(t2) : null;
  }

  // Avisa o aplicativo que aceitamos ou que saiu para entrega
  async function informar(venda, para) {
    const canal = porNome(venda.canal);
    if (!canal) return;
    const acao = venda.entrega_status === 'novo' && para === 'cozinha' ? 'confirm' : para === 'rua' ? 'dispatch' : null;
    if (acao) await chamar(canal, 'POST', `${CANAIS[canal].rotas.pedido}${encodeURIComponent(venda.externo_id)}/${acao}`);
  }
  // O pedido já está gravado. Com "Aceitar sozinho", confirma no aplicativo e a comanda sai na cozinha.
  // Se o aplicativo não responder, o pedido fica esperando e a tela avisa, como se a opção estivesse desligada.
  async function novoPedido(canal, v) {
    if (v.entrega_status !== 'novo' || v.status !== 'aberta') return;
    if (banco.config()[`aceitar_${canal}`] === '1') {
      try { await informar(v, 'cozinha'); vendas.andarEntrega(v.id, 'cozinha'); return; } catch (e) { console.error(`${v.canal}: não aceitou sozinho.`, e.message); }
    }
    chegou(v);
  }

  // Uma rodada: busca eventos, grava e confirma o recebimento
  async function verificar(canal) {
    const def = CANAIS[canal];
    const eventos = (await chamar(canal, 'GET', def.rotas.eventos)) || [];
    const prontos = [];
    let problema = '';
    for (const ev of eventos) {
      const tipo = String(ev.fullCode || ev.eventType || ev.code || '');
      try {
        if (['PLACED', 'CREATED', 'PLC'].includes(tipo)) {
          await novoPedido(canal, vendas.receberExterno(traduzir(canal, await chamar(canal, 'GET', def.rotas.pedido + encodeURIComponent(ev.orderId)))));
        } else if (['CANCELLED', 'CAN'].includes(tipo)) vendas.canceladoNoCanal(def.nome, String(ev.orderId));
        prontos.push(ev);
      } catch (e) { problema = `Pedido não entrou: ${e.message}`; console.error(def.nome, ev.orderId, e); } // sem confirmar, ele volta na próxima
    }
    if (prontos.length) await chamar(canal, 'POST', def.rotas.recebido, prontos.map((ev) => ({ id: ev.eventId || ev.id, orderId: ev.orderId, eventType: ev.eventType })));
    situacao(canal, problema || 'Conectado');
    if (prontos.length || problema) avisar();
  }

  let ocupado = false;
  async function rodada() {
    if (ocupado) return;
    ocupado = true;
    try {
      for (const canal of Object.keys(CANAIS)) {
        if (CANAIS[canal].soGuarda || !ligada(canal)) continue;
        try { await verificar(canal); } catch (e) { if (banco.db.isOpen) situacao(canal, `Sem conexão: ${e.message}`); }
      }
    } finally { ocupado = false; }
  }
  const relogio = setInterval(rodada, intervalo); relogio.unref();

  return {
    rodada, traduzir, parar: () => clearInterval(relogio), definirCofre: (c) => { cofre = c; },
    informar,
    // A tela nunca recebe as senhas de volta, só se estão preenchidas
    listar: () => Object.entries(CANAIS).map(([canal, d]) => {
      const l = banco.um('SELECT * FROM integracoes WHERE canal = ?', canal);
      let c = {}, erro = '';
      try { c = credenciais(canal); } catch { erro = 'Preencha os dados de novo neste computador.'; }
      return { canal, nome: d.nome, so_guarda: !!d.soGuarda, ativo: !!l?.ativo, aceitar: banco.config()[`aceitar_${canal}`] === '1', situacao: erro || (l?.ativo ? l.situacao : ''), campos: Object.entries(d.campos).map(([k, nome]) => ({ chave: k, nome, preenchido: !!c[k] })) };
    }),
    salvar(canal, dados) {
      const def = CANAIS[canal]; exigir(Object.hasOwn(CANAIS, canal), 'Integração não encontrada.', 404);
      let c = {}; try { c = credenciais(canal); } catch { /* cifrado em outro computador: começa do zero */ }
      for (const k of Object.keys(def.campos)) if (dados.campos?.[k]) c[k] = texto(dados.campos[k], def.campos[k], 500);
      if (c.endereco) exigir(/^https:\/\/[^\s/]+/.test(c.endereco), 'O endereço da API precisa começar com https://');
      const ativo = dados.ativo ? 1 : 0;
      if (ativo) exigir(!def.soGuarda, 'O Uber Direct ainda não pode ser ligado nesta versão.');
      if (ativo) for (const [k, nome] of Object.entries(def.campos)) exigir(c[k], `Preencha: ${nome}.`);
      banco.executar(`INSERT INTO integracoes (canal, ativo, credenciais, situacao, em) VALUES (?,?,?,'Conectando...',?)
        ON CONFLICT(canal) DO UPDATE SET ativo = excluded.ativo, credenciais = excluded.credenciais, situacao = excluded.situacao, em = excluded.em`, canal, ativo, cofre.guardar(JSON.stringify(c)), agora());
      if (!def.soGuarda && typeof dados.aceitar === 'boolean') banco.salvarConfig({ [`aceitar_${canal}`]: dados.aceitar ? '1' : '0' });
      tokens.delete(canal);
      if (ativo) setImmediate(rodada);
    },
  };
}

module.exports = { criarIntegracoes, traduzir };
