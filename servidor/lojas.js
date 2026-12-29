// =====================================================================
// LOJAS: matriz e filiais
// Cada loja tem o próprio computador principal e o próprio banco. Se a internet cair, cada uma continua vendendo.
//
//   filial ── a cada 3 minutos, manda os totais ──► matriz
//   filial ◄── a matriz responde com a versão do cardápio, e a filial busca quando muda ──
//
// É sempre a FILIAL que chama. Por isso só a matriz precisa ter endereço na internet.
// Quem vê o quê: a matriz vê todas as lojas; a filial vê só ela mesma.
// O que vai para a matriz são SOMAS (vendas do dia, produtos, estoque). Nome, telefone e endereço de cliente
// nunca saem da loja (LGPD).
// =====================================================================
const crypto = require('node:crypto');
const { Aviso, exigir, texto, inteiro, hashToken } = require('./util');
const { enderecoOnline } = require('./acesso');
const { agora } = require('./banco');

const JANELA = 62;        // quantos dias a filial manda na primeira vez e uma vez por dia
const POR_VEZ = 10;       // dias em cada envio, para o pacote não ficar grande
const INTERVALO = 3 * 60_000;
const MARCA = 'MCF1.';    // começo do código de ligação, para reconhecer que a pessoa colou a coisa certa
// O que a filial pode mudar num item que veio da matriz. O preço entra na lista se a matriz deixar
const DA_FILIAL = ['disponivel', 'online', 'controla_estoque', 'estoque_minimo', 'setor_id'];

const dia = (atras) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - atras); return agora(d).slice(0, 10); };
const nomeLimpo = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const dataCerta = (v) => { exigir(/^\d{4}-\d\d-\d\d$/.test(v || ''), 'Escolha as datas.'); return v; };

// Junta vários dias num resumo só
function somar(dias) {
  const resumo = { vendas: 0, total: 0, entregas: 0, descontos: 0 }, formas = new Map(), produtos = new Map();
  for (const d of dias) {
    for (const k of Object.keys(resumo)) resumo[k] += d[k];
    for (const [nome, total] of d.formas) formas.set(nome, (formas.get(nome) || 0) + total);
    for (const [nome, qtd, total] of d.produtos) { const p = produtos.get(nome) || [0, 0]; produtos.set(nome, [p[0] + qtd, p[1] + total]); }
  }
  return { resumo, formas: [...formas].map(([nome, total]) => ({ nome, total })).sort((a, b) => b.total - a.total),
    produtos: [...produtos].map(([nome, [qtd, total]]) => ({ nome, qtd, total })).sort((a, b) => b.qtd - a.qtd || b.total - a.total).slice(0, 20) };
}

// O endereço da matriz: https na internet, ou http dentro da rede da empresa
function enderecoMatriz(t) {
  if (/^https:/i.test(t)) return enderecoOnline(t);
  let u; try { u = new URL(t); } catch { /* cai no aviso */ }
  exigir(u && u.protocol === 'http:' && u.pathname === '/' && !u.username && /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(u.hostname), 'Este código não serve. Peça outro para a matriz.');
  return u.origin;
}

// cadastros = as conferências de cada campo (servidor.js); segredo/guardar = o cofre do Windows
// O que o aplicativo do cliente precisa saber de uma loja: onde fica o cardápio online dela e onde ela está no mapa.
// Vem de outro computador: o que não estiver certo vira null, e a loja só não aparece na lista do aplicativo.
function fichaOnline(o) {
  const grau = (v, max) => (typeof v === 'number' && Math.abs(v) <= max ? v : null);
  try { const lat = grau(o.lat, 90), lng = grau(o.lng, 180), certo = lat !== null && lng !== null; return { casa: enderecoOnline(o.casa), cidade: texto(o.cidade, 'Cidade', 80, false), lat: certo ? lat : null, lng: certo ? lng : null }; } catch { return null; }
}
function conferirRede(r) {
  if (!r || !/^[0-9a-f]{16}$/.test(r.id) || !Array.isArray(r.lojas)) return null;
  const lojas = r.lojas.slice(0, 200).map((l) => { const f = fichaOnline(l); return f && { nome: String(l.nome || '').slice(0, 60), endereco: String(l.endereco || '').slice(0, 400), ...f }; }).filter(Boolean);
  return lojas.length > 1 ? { id: r.id, marca: String(r.marca || '').slice(0, 80), lojas } : null;
}

// ondeEstamos = o lugar desta loja no mapa, ou null
function criarLojas({ banco, cadastros, segredo, guardar, enderecoDaqui, ondeEstamos = () => null, avisar, versao = '', buscar = fetch }) {
  const { um, todos, executar } = banco;
  if (!banco.config().loja_id) banco.salvarConfig({ loja_id: crypto.randomBytes(8).toString('hex') }); // identifica este computador principal

  // ---------- Os números desta loja, separados por dia ----------
  function porDia(de, ate) {
    const p = [`${de} 00:00:00`, `${ate} 23:59:59`], onde = "v.status = 'paga' AND v.encerrada_em BETWEEN ? AND ?", d = 'substr(v.encerrada_em, 1, 10) AS dia';
    const lista = todos(`SELECT ${d}, COUNT(*) AS vendas, SUM(total) AS total, SUM(taxa_entrega) AS entregas, SUM(desconto + cupom_valor) AS descontos FROM vendas v WHERE ${onde} GROUP BY dia ORDER BY dia`, ...p).map((x) => ({ ...x, formas: [], produtos: [] }));
    const doDia = new Map(lista.map((x) => [x.dia, x]));
    for (const f of todos(`SELECT ${d}, f.nome, SUM(p.valor) AS total FROM pagamentos p JOIN formas_pagamento f ON f.id = p.forma_id JOIN vendas v ON v.id = p.venda_id WHERE ${onde} AND p.estornado_em IS NULL GROUP BY dia, f.nome
      UNION ALL SELECT ${d}, 'Pago no ' || canal, SUM(pago_online) FROM vendas v WHERE ${onde} AND pago_online > 0 GROUP BY dia, canal`, ...p, ...p)) doDia.get(f.dia).formas.push([f.nome, f.total]);
    for (const i of todos(`SELECT ${d}, i.nome, SUM(i.qtd) AS qtd, SUM(i.qtd * i.preco) AS total FROM venda_itens i JOIN vendas v ON v.id = i.venda_id WHERE ${onde} AND i.cancelado_em IS NULL GROUP BY dia, i.nome`, ...p)) doDia.get(i.dia).produtos.push([i.nome, i.qtd, i.total]);
    return lista;
  }
  const enderecoEscrito = (c = banco.config()) => [[c.origem_rua, c.origem_numero].filter(Boolean).join(', '), c.origem_bairro, [c.loja_cidade, c.loja_uf].filter(Boolean).join(' - ')].filter(Boolean).join(', ');
  const cardapioOnline = (c = banco.config()) => { if (c.online_ligado !== '1' || !c.online_endereco) return null; const l = ondeEstamos(); return { casa: c.online_endereco, cidade: c.mapa_cidade ? `${c.mapa_cidade} - ${c.mapa_uf}` : '', lat: l?.lat ?? null, lng: l?.lng ?? null }; };
  // Como a loja está agora
  function situacaoDaqui() {
    const c = banco.config(), abertas = um("SELECT COUNT(*) AS n FROM vendas WHERE status = 'aberta'").n;
    return { versao, caixa_aberto: !!um('SELECT 1 FROM caixas WHERE fechado_em IS NULL'), abertas, telefone: c.loja_telefone,
      endereco: enderecoEscrito(c), online: cardapioOnline(c),
      estoque: todos('SELECT nome, estoque, estoque_minimo AS minimo FROM produtos WHERE ativo = 1 AND controla_estoque = 1 ORDER BY nome COLLATE NOCASE LIMIT 1000') };
  }

  // =================================================================
  // LADO DA MATRIZ
  // =================================================================
  const matriz = () => banco.config().tipo_loja === 'matriz';
  const loja = (id) => { const l = um('SELECT * FROM lojas WHERE id = ? AND ativo = 1', id); exigir(l, 'Loja não encontrada.', 404); return l; };
  const diasDe = (id, de, ate) => todos('SELECT dia, vendas, total, entregas, descontos, detalhe FROM loja_dias WHERE loja_id = ? AND dia BETWEEN ? AND ?', id, de, ate).map(({ detalhe, ...d }) => ({ ...d, ...JSON.parse(detalhe) }));
  const nomeDaqui = () => { const c = banco.config(); return c.nome_loja || c.nome_restaurante; };
  // Todas as lojas ligadas a esta. A primeira, de id 0, é a própria matriz
  const todas = () => [{ id: 0, nome: nomeDaqui(), visto_em: agora(), situacao: situacaoDaqui() }, ...todos('SELECT id, nome, visto_em, situacao FROM lojas WHERE ativo = 1 ORDER BY nome COLLATE NOCASE').map((l) => ({ ...l, situacao: JSON.parse(l.situacao) }))];

  // As lojas do mesmo dono que têm cardápio online. É público: o aplicativo do cliente usa para indicar a mais perto.
  // Só nome, endereço da loja e do cardápio. A matriz monta a lista, e cada filial guarda a cópia que ela manda.
  function rede() {
    const c = banco.config();
    if (c.tipo_loja === 'filial') { try { return c.matriz_endereco && c.rede ? JSON.parse(c.rede) : null; } catch { return null; } }
    if (c.tipo_loja !== 'matriz') return null;
    const daqui = cardapioOnline(c), lojas = daqui ? [{ nome: nomeDaqui(), endereco: enderecoEscrito(c), ...daqui }] : [];
    for (const l of todos('SELECT nome, situacao FROM lojas WHERE ativo = 1 ORDER BY nome COLLATE NOCASE')) { const s = JSON.parse(l.situacao); if (s.online) lojas.push({ nome: l.nome, endereco: s.endereco, ...s.online }); }
    return lojas.length > 1 ? { id: hashToken('rede' + c.loja_id).slice(0, 16), marca: c.nome_restaurante, lojas } : null;
  }

  function ver(de, ate) {
    exigir(matriz(), 'Esta loja não é a matriz.', 403); dataCerta(de); dataCerta(ate); exigir(de <= ate, 'Escolha as datas.');
    const tudo = [], lojas = todas().map(({ situacao: { estoque = [], ...s }, ...l }) => {
      const dias = l.id ? diasDe(l.id, de, ate) : porDia(de, ate); tudo.push(...dias);
      return { ...l, ...s, resumo: somar(dias).resumo, acabando: estoque.filter((p) => p.estoque <= p.minimo).length, atrasada: l.id > 0 && (!l.visto_em || l.visto_em < agora(new Date(Date.now() - 15 * 60_000))) };
    });
    return { lojas, total: somar(tudo) };
  }
  function verUma(id, de, ate) {
    exigir(matriz(), 'Esta loja não é a matriz.', 403); dataCerta(de); dataCerta(ate);
    const l = todas().find((x) => x.id === id); exigir(l, 'Loja não encontrada.', 404);
    return { id, nome: l.nome, visto_em: l.visto_em, ...l.situacao, ...somar(id ? diasDe(id, de, ate) : porDia(de, ate)) };
  }

  const dadosDaLoja = (d) => {
    const nome = texto(d.nome, 'Nome da loja', 60); return { nome, cardapio: d.cardapio ? 1 : 0, preco_proprio: d.preco_proprio ? 1 : 0 };
  };
  const nomeLivre = (nome, id = 0) => exigir(!todos('SELECT id, nome FROM lojas WHERE ativo = 1').some((l) => l.id !== id && nomeLimpo(l.nome) === nomeLimpo(nome)), 'Já existe uma loja com este nome.', 409);
  // O código que a filial cola: o endereço da matriz e uma chave sorteada. Aqui fica só o hash da chave
  function gerarCodigo() {
    const { endereco, internet } = enderecoDaqui(); exigir(endereco, 'Este computador está sem rede. Ligue o Wi-Fi ou o cabo e tente de novo.');
    const chave = crypto.randomBytes(32).toString('base64url');
    return { hash: hashToken(chave), codigo: MARCA + Buffer.from(JSON.stringify([endereco, chave])).toString('base64url'), internet };
  }
  function criar(d) {
    exigir(matriz(), 'Primeiro diga que esta loja é a matriz e salve.');
    const x = dadosDaLoja(d); nomeLivre(x.nome); const { hash, codigo, internet } = gerarCodigo();
    const { id } = executar('INSERT INTO lojas (nome, chave_hash, cardapio, preco_proprio, criada_em) VALUES (?,?,?,?,?)', x.nome, hash, x.cardapio, x.preco_proprio, agora());
    return { id, codigo, internet };
  }
  function mudar(id, d) { loja(id); const x = dadosDaLoja(d); nomeLivre(x.nome, id); executar('UPDATE lojas SET nome = ?, cardapio = ?, preco_proprio = ? WHERE id = ?', x.nome, x.cardapio, x.preco_proprio, id); return { id }; }
  // Código novo: o antigo para de valer na hora
  function novoCodigo(id) { loja(id); const { hash, codigo, internet } = gerarCodigo(); executar('UPDATE lojas SET chave_hash = ? WHERE id = ?', hash, id); return { codigo, internet }; }
  function tirar(id) { loja(id); executar('UPDATE lojas SET ativo = 0 WHERE id = ?', id); return { ok: true }; }

  // ---------- Pedidos que chegam das filiais ----------
  function quemChama(req) {
    const chave = /^Bearer ([\w-]{20,100})$/.exec(req.headers.authorization || '')?.[1];
    const l = chave && matriz() && um('SELECT * FROM lojas WHERE chave_hash = ? AND ativo = 1', hashToken(chave));
    exigir(l, 'A matriz não reconhece mais esta loja. Peça um código novo.', 401); return l;
  }
  const pares = (lista, tamanho, nome) => { exigir(Array.isArray(lista) && lista.length <= 3000, 'Dados inválidos.'); return lista.map((x) => { exigir(Array.isArray(x) && x.length === tamanho, 'Dados inválidos.'); return [texto(x[0], nome, 200), ...x.slice(1).map((v) => inteiro(v, nome, 0, 1e11))]; }); };
  function receber(req, d) {
    const l = quemChama(req); exigir(d.loja_id !== banco.config().loja_id, 'Este código é desta mesma loja. Use em outro computador principal.');
    const de = dataCerta(d.de), ate = dataCerta(d.ate), s = d.situacao || {}; exigir(Array.isArray(d.dias) && d.dias.length <= POR_VEZ, 'Dados inválidos.');
    const situacao = { versao: texto(s.versao, 'Versão', 20, false), caixa_aberto: !!s.caixa_aberto, abertas: inteiro(s.abertas, 'contas'), telefone: texto(s.telefone, 'Telefone', 20, false), endereco: texto(s.endereco, 'Endereço', 400, false), online: s.online ? fichaOnline(s.online) : null,
      estoque: (Array.isArray(s.estoque) ? s.estoque : []).slice(0, 1000).map((p) => ({ nome: texto(p.nome, 'Produto', 80), estoque: inteiro(p.estoque, 'Estoque', -1e9, 1e9), minimo: inteiro(p.minimo, 'Mínimo', 0, 1e9) })) };
    banco.transacao(() => {
      // O período inteiro é trocado: uma venda cancelada depois também some daqui
      executar('DELETE FROM loja_dias WHERE loja_id = ? AND dia BETWEEN ? AND ?', l.id, de, ate);
      for (const x of d.dias) {
        exigir(dataCerta(x.dia) >= de && x.dia <= ate, 'Dados inválidos.');
        executar('INSERT INTO loja_dias (loja_id, dia, vendas, total, entregas, descontos, detalhe) VALUES (?,?,?,?,?,?,?)', l.id, x.dia, ...['vendas', 'total', 'entregas', 'descontos'].map((k) => inteiro(x[k], k, 0, 1e11)), JSON.stringify({ formas: pares(x.formas, 2, 'Forma'), produtos: pares(x.produtos, 3, 'Produto') }));
      }
      executar('UPDATE lojas SET visto_em = ?, situacao = ? WHERE id = ?', agora(), JSON.stringify(situacao), l.id);
    });
    return { nome: l.nome, matriz: nomeDaqui(), cardapio: l.cardapio ? versaoDoCardapio(l) : '', rede: rede() };
  }

  function cardapioDaqui() {
    const campos = (t) => ['id', ...Object.keys(cadastros[t]).filter((k) => !DA_FILIAL.includes(k)), ...(t === 'produtos' ? ['foto'] : [])].join(', ');
    return { categorias: todos(`SELECT ${campos('categorias')} FROM categorias WHERE ativo = 1 ORDER BY id`),
      produtos: todos(`SELECT ${campos('produtos')} FROM produtos WHERE ativo = 1 AND categoria_id IN (SELECT id FROM categorias WHERE ativo = 1) ORDER BY id`),
      opcoes: todos(`SELECT ${campos('opcoes')} FROM opcoes WHERE ativo = 1 AND categoria_id IN (SELECT id FROM categorias WHERE ativo = 1) AND (produto_id IS NULL OR produto_id IN (SELECT id FROM produtos WHERE ativo = 1)) ORDER BY id`) };
  }
  const versaoDoCardapio = (l) => hashToken(l.preco_proprio + JSON.stringify(cardapioDaqui())).slice(0, 16);
  function entregarCardapio(req) { const l = quemChama(req); exigir(l.cardapio, 'A matriz não manda o cardápio para esta loja.', 403); return { versao: versaoDoCardapio(l), preco_proprio: l.preco_proprio, ...cardapioDaqui() }; }
  function entregarFoto(req, id) {
    exigir(quemChama(req).cardapio, 'Sem permissão.', 403);
    const f = um('SELECT f.tipo, f.imagem, p.foto FROM produto_fotos f JOIN produtos p ON p.id = f.produto_id WHERE f.produto_id = ? AND p.ativo = 1', id); exigir(f, 'Sem foto.', 404);
    return { tipo: f.tipo, foto: f.foto, imagem: Buffer.from(f.imagem).toString('base64') };
  }

  // =================================================================
  // LADO DA FILIAL
  // =================================================================
  const estado = { em: '', erro: '' }; // como foi o último envio
  let completoEm = '', trabalhando = null;
  const ligada = () => { const c = banco.config(); return c.tipo_loja === 'filial' && !!c.matriz_endereco; };

  async function pedir(caminho, corpo, { endereco, chave } = { endereco: banco.config().matriz_endereco, chave: segredo('matriz_chave') }) {
    let r, j;
    try {
      r = await buscar(endereco + caminho, { method: corpo ? 'POST' : 'GET', redirect: 'manual', signal: AbortSignal.timeout(20_000), body: corpo && JSON.stringify(corpo),
        headers: { Authorization: `Bearer ${chave}`, 'User-Agent': 'MesaEChapa', ...(corpo ? { 'Content-Type': 'application/json' } : {}) } });
      j = await r.json();
    } catch { throw new Aviso('A matriz não respondeu. Confira a internet daqui e se o computador da matriz está ligado.', 502); }
    exigir(r.ok, j?.erro || 'A matriz não aceitou.', 502); return j;
  }
  const enviar = (de, ate, acesso) => pedir('/api/filial/enviar', { loja_id: banco.config().loja_id, de, ate, dias: porDia(de, ate), situacao: situacaoDaqui() }, acesso);

  // Manda os números. Uma vez por dia vai tudo de novo; nas outras, só hoje e os 2 dias anteriores
  async function trabalhar(tudo) {
    let resposta;
    try {
      const hoje = dia(0), completo = tudo || completoEm !== hoje;
      for (let fim = 0; fim < (completo ? JANELA : 3); fim += POR_VEZ) { resposta = await enviar(dia(Math.min(fim + POR_VEZ, completo ? JANELA : 3) - 1), dia(fim)); if (!banco.db.isOpen) return; }
      if (completo) completoEm = hoje;
      const c = banco.config();
      if (c.matriz_nome !== resposta.matriz) banco.salvarConfig({ matriz_nome: String(resposta.matriz).slice(0, 80) });
      const novaRede = resposta.rede ? JSON.stringify(conferirRede(resposta.rede)) : ''; if ((c.rede || '') !== novaRede) banco.salvarConfig({ rede: novaRede });
      if (resposta.cardapio) { if (resposta.cardapio !== c.matriz_cardapio) await trazerCardapio(); } else if (c.matriz_cardapio) soltarCardapio();
      Object.assign(estado, { em: agora(), erro: '' });
    } catch (e) {
      if (!banco.db.isOpen) return;
      if (!(e instanceof Aviso)) console.error('Matriz:', e);
      estado.erro = e instanceof Aviso ? e.message : 'Algo deu errado ao falar com a matriz.';
    }
  }
  const sincronizar = (tudo = false) => { if (!ligada()) return Promise.resolve(estado); trabalhando ??= trabalhar(tudo).finally(() => { trabalhando = null; }); return trabalhando.then(() => estado); };

  // Põe o cardápio da matriz aqui. Produto com o mesmo nome é aproveitado, e o que só existe na filial fica como está
  async function trazerCardapio() {
    const novo = await pedir('/api/filial/cardapio'); if (!banco.db.isOpen) return;
    exigir(['categorias', 'produtos', 'opcoes'].every((t) => Array.isArray(novo[t]) && novo[t].length <= 5000), 'O cardápio da matriz veio incompleto.');
    const daqui = { categorias: new Map(), produtos: new Map(), opcoes: new Map() }, falta = [];
    banco.transacao(() => {
      for (const t of ['categorias', 'produtos', 'opcoes']) {
        const livres = todos(`SELECT * FROM ${t} WHERE matriz_id IS NULL AND ativo = 1`);
        for (const bruto of novo[t]) {
          const id = inteiro(bruto.id, 'item', 1), linha = Object.fromEntries(Object.entries(cadastros[t]).filter(([k]) => !DA_FILIAL.includes(k) && bruto[k] !== undefined).map(([k, conferir]) => [k, conferir(bruto[k])]));
          // Troca os números da matriz pelos daqui
          if (linha.categoria_id) linha.categoria_id = daqui.categorias.get(linha.categoria_id);
          if (linha.produto_id) linha.produto_id = daqui.produtos.get(linha.produto_id);
          if ((t !== 'categorias' && !linha.categoria_id) || (bruto.produto_id && !linha.produto_id)) continue;
          let meu = um(`SELECT * FROM ${t} WHERE matriz_id = ?`, id);
          if (!meu) { const i = livres.findIndex((x) => nomeLimpo(x.nome) === nomeLimpo(linha.nome) && (t !== 'opcoes' || (x.categoria_id === linha.categoria_id && (x.produto_id || 0) === (linha.produto_id || 0)))); if (i >= 0) [meu] = livres.splice(i, 1); }
          if (meu && novo.preco_proprio) delete linha.preco;
          const cols = [...Object.keys(linha), 'matriz_id', 'ativo'], vals = [...Object.values(linha), id, 1];
          if (meu) executar(`UPDATE ${t} SET ${cols.map((k) => k + ' = ?').join(', ')} WHERE id = ?`, ...vals, meu.id);
          daqui[t].set(id, meu ? meu.id : executar(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...vals).id);
          if (t === 'produtos' && (meu?.foto || '') !== bruto.foto) falta.push([daqui[t].get(id), id, bruto.foto]);
        }
        // Saiu do cardápio da matriz: sai daqui também. Categoria que ainda tem produto só desta loja vira uma categoria da loja
        for (const x of todos(`SELECT id, matriz_id FROM ${t} WHERE matriz_id IS NOT NULL AND ativo = 1`)) if (!daqui[t].has(x.matriz_id)) {
          const usada = t === 'categorias' && um('SELECT 1 FROM produtos WHERE categoria_id = ? AND ativo = 1 AND matriz_id IS NULL', x.id);
          executar(usada ? 'UPDATE categorias SET matriz_id = NULL WHERE id = ?' : `UPDATE ${t} SET ativo = 0 WHERE id = ?`, x.id);
        }
      }
      banco.salvarConfig({ matriz_precos: novo.preco_proprio ? '1' : '0' });
    });
    for (const [meu, dela, foto] of falta) {
      if (!foto) { banco.transacao(() => { executar("UPDATE produtos SET foto = '' WHERE id = ?", meu); executar('DELETE FROM produto_fotos WHERE produto_id = ?', meu); }); continue; }
      const f = await pedir('/api/filial/foto/' + dela); if (!banco.db.isOpen) return;
      exigir(/^image\/(jpeg|png|webp)$/.test(f.tipo) && /^[A-Za-z0-9+/]+=*$/.test(f.imagem) && f.imagem.length < 400_000 && /^[0-9a-f]{12}$/.test(f.foto), 'Uma foto da matriz veio com defeito.');
      banco.transacao(() => { executar('UPDATE produtos SET foto = ? WHERE id = ?', f.foto, meu); executar('INSERT INTO produto_fotos (produto_id, tipo, imagem) VALUES (?,?,?) ON CONFLICT(produto_id) DO UPDATE SET tipo = excluded.tipo, imagem = excluded.imagem', meu, f.tipo, Buffer.from(f.imagem, 'base64')); });
    }
    banco.salvarConfig({ matriz_cardapio: String(novo.versao).slice(0, 40) }); // só no fim: se uma foto falhar, tenta tudo de novo
    avisar('inicio');
  }
  // O cardápio volta a ser só desta loja: tudo continua aqui, e agora dá para mudar
  function soltarCardapio() {
    banco.transacao(() => { for (const t of ['categorias', 'produtos', 'opcoes']) executar(`UPDATE ${t} SET matriz_id = NULL WHERE matriz_id IS NOT NULL`); banco.salvarConfig({ matriz_cardapio: '', matriz_precos: '0' }); });
    avisar('inicio');
  }
  // Item que veio da matriz: aqui só muda o que é da loja. d = o que a tela mandou, ou null para apagar
  function conferirDono(tabela, id, d) {
    if (!['categorias', 'produtos', 'opcoes'].includes(tabela) || !id) return;
    const item = um(`SELECT * FROM ${tabela} WHERE id = ? AND ativo = 1`, id); if (!item?.matriz_id) return;
    const igual = (a, b) => String((typeof a === 'boolean' ? Number(a) : a) ?? '') === String(b ?? ''), pode = [...DA_FILIAL, ...(banco.config().matriz_precos === '1' ? ['preco'] : [])];
    exigir(d && Object.keys(cadastros[tabela]).every((k) => d[k] === undefined || pode.includes(k) || igual(d[k], item[k])),
      pode.includes('preco') ? 'Este item vem da matriz. Aqui dá para mudar o preço, o estoque e se está disponível.' : 'Este item vem da matriz. Aqui dá para mudar o estoque e se está disponível. O resto muda na matriz.', 403);
  }

  async function ligar(codigo) {
    exigir(banco.config().tipo_loja === 'filial', 'Primeiro diga que esta loja é uma filial e salve.');
    const limpo = String(codigo || '').replace(/\s/g, ''); let par;
    try { par = JSON.parse(Buffer.from(limpo.slice(MARCA.length), 'base64url').toString()); } catch { /* cai no aviso */ }
    exigir(limpo.startsWith(MARCA) && Array.isArray(par) && par.length === 2 && /^[\w-]{20,100}$/.test(par[1]), 'Este código não está completo. Copie de novo o que a matriz mandou, inteiro.');
    const acesso = { endereco: enderecoMatriz(String(par[0])), chave: par[1] }, r = await enviar(dia(2), dia(0), acesso); // se a matriz não aceitar, para aqui
    if (trabalhando) await trabalhando;
    banco.salvarConfig({ matriz_endereco: acesso.endereco, matriz_chave: guardar(acesso.chave), matriz_nome: String(r.matriz).slice(0, 80), nome_loja: String(r.nome).slice(0, 60), matriz_cardapio: '' });
    completoEm = ''; await sincronizar(true); return daFilial();
  }
  function desligar() {
    if (!banco.config().matriz_endereco) return;
    soltarCardapio(); banco.salvarConfig({ matriz_endereco: '', matriz_chave: '', matriz_nome: '', rede: '' }); Object.assign(estado, { em: '', erro: '' });
  }
  const daFilial = () => { const c = banco.config(); return { ligada: ligada(), nome: c.matriz_nome, ...estado, cardapio: !!c.matriz_cardapio, preco_proprio: c.matriz_precos === '1' }; };

  // Para a tela Ajustes > Matriz e filiais
  const situacao = () => ({ internet: enderecoDaqui().internet, matriz: daFilial(), lojas: todos('SELECT id, nome, cardapio, preco_proprio, visto_em FROM lojas WHERE ativo = 1 ORDER BY nome COLLATE NOCASE') });

  // Um erro aqui nunca pode derrubar o programa: fica anotado, e a próxima vez tenta de novo
  const deTempoEmTempo = async () => { if (!banco.db.isOpen) return; try { await sincronizar(); } catch (e) { console.error('Envio para a matriz:', e.message); } };
  const primeiro = setTimeout(deTempoEmTempo, 10_000), relogio = setInterval(deTempoEmTempo, INTERVALO); primeiro.unref(); relogio.unref();
  return { rede, ver, verUma, criar, mudar, novoCodigo, tirar, receber, entregarCardapio, entregarFoto, ligar, desligar, sincronizar, conferirDono, situacao, parar: () => { clearTimeout(primeiro); clearInterval(relogio); } };
}

module.exports = { criarLojas, somar };
