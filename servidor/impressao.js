// =====================================================================
// IMPRESSÃO
// 1) Monta o papel (cozinha, conta, comprovante) como uma lista de linhas.
// 2) Guarda na fila (tabela impressoes).
// 3) Manda para a impressora do Windows. Quem imprime de verdade é o
//    Electron (electron/main.js), que passa a função "imprimir" para cá.
// =====================================================================
const net = require('node:net');
const { agora } = require('./banco');
const { reais } = require('./util');

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Transforma as linhas em HTML, no tamanho da bobina (80 ou 58 mm)
function paraHtml(linhas, largura = 80) {
  const corpo = linhas.map((l) => {
    if (l.traco) return '<hr>';
    const classe = [l.grande && 'g', l.negrito && 'n', l.centro && 'c'].filter(Boolean).join(' ');
    return l.direita !== undefined
      ? `<div class="par ${classe}"><span>${esc(l.t)}</span><span>${esc(l.direita)}</span></div>`
      : `<div class="${classe}">${esc(l.t)}</div>`;
  }).join('');
  const util = Number(largura) === 58 ? 48 : 72; // área que a impressora consegue usar
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><style>
    @page{margin:0} *{box-sizing:border-box} body{margin:0;width:${util}mm;padding:2mm 1mm 8mm;font:${util === 48 ? 12 : 14}px/1.3 Arial,sans-serif;color:#000}
    .g{font-size:1.6em;line-height:1.2} .n{font-weight:700} .c{text-align:center} hr{border:0;border-top:1px dashed #000;margin:6px 0}
    .par{display:flex;justify-content:space-between;gap:8px} .par span:last-child{white-space:nowrap} div{overflow-wrap:anywhere}
  </style><body>${corpo}</body></html>`;
}

// ---------- ESC/POS: a "língua" das impressoras térmicas ----------
// Endereço escrito como  rede:192.168.0.50  ou  rede:192.168.0.50:9100
const REDE = /^rede:(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?$/;
const ehRede = (i) => i.startsWith('rede:');

// Tabela PC860 (português): posição de cada letra acentuada a partir do byte 0x80
const PC860 = 'ÇüéâãàÁçêÊèÍÔìÃÂÉÀÈôõòÚùÌÕÜ¢£Ù₧ÓáíóúñÑªº';
const semAcentos = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '');
const bytesTexto = (t, simples) => Buffer.from([...(simples ? semAcentos(t) : t)].map((c) => {
  if (c >= ' ' && c <= '~') return c.charCodeAt(0);
  const p = PC860.indexOf(c);
  return p >= 0 ? 0x80 + p : (semAcentos(c) || '?').charCodeAt(0);
}));

// Quebra o texto em linhas que cabem no papel, sem cortar palavras
function quebrar(t, n) {
  const saida = []; let atual = '';
  for (let p of String(t).split(' ')) {
    while (p.length > n) { if (atual) { saida.push(atual); atual = ''; } saida.push(p.slice(0, n)); p = p.slice(n); }
    if (atual && (atual + ' ' + p).length > n) { saida.push(atual); atual = p; } else atual = atual ? atual + ' ' + p : p;
  }
  return [...saida, atual];
}

function paraEscPos(linhas, { largura = 80, gaveta = false, semAcento = false } = {}) {
  const colunas = Number(largura) === 58 ? 32 : 48;
  const b = [Buffer.from([0x1b, 0x40, 0x1b, 0x74, 3])]; // reinicia e escolhe a tabela PC860
  for (const l of linhas) {
    if (l.traco) { b.push(Buffer.from('-'.repeat(colunas) + '\n')); continue; }
    const cabe = l.grande ? colunas / 2 : colunas;
    b.push(Buffer.from([0x1b, 0x61, l.centro ? 1 : 0, 0x1b, 0x45, l.negrito ? 1 : 0, 0x1d, 0x21, l.grande ? 0x11 : 0]));
    let textos;
    if (l.direita !== undefined) {
      const d = String(l.direita), partes = quebrar(l.t, Math.max(4, cabe - d.length - 1)), fim = partes.pop();
      textos = [...partes, fim + ' '.repeat(Math.max(1, cabe - fim.length - d.length)) + d];
    } else textos = quebrar(l.t, cabe);
    for (const t of textos) b.push(bytesTexto(t, semAcento), Buffer.from('\n'));
  }
  b.push(Buffer.from([0x1b, 0x61, 0, 0x1b, 0x45, 0, 0x1d, 0x21, 0, 0x0a, 0x0a, 0x0a, 0x0a, 0x1d, 0x56, 0x42, 0])); // avança e corta
  if (gaveta) b.push(GAVETA);
  return Buffer.concat(b);
}
const GAVETA = Buffer.from([0x1b, 0x70, 0, 25, 250]); // pulso que abre a gaveta

function enviarRede(impressora, dados) {
  const m = REDE.exec(impressora);
  if (!m) return Promise.reject(new Error('Endereço da impressora de rede inválido.'));
  return new Promise((ok, falhou) => {
    const s = net.connect({ host: m[1], port: Number(m[2] || 9100) });
    s.setTimeout(6000, () => s.destroy(new Error('A impressora não respondeu. Confira se está ligada.')));
    s.once('error', (e) => falhou(e.code ? new Error('Não achei a impressora na rede. Confira o cabo e se está ligada.') : e));
    s.once('connect', () => s.end(dados));
    s.once('close', (comErro) => { if (!comErro) ok(); });
    s.resume();
  });
}

function criarImpressao(banco, avisar) {
  let imprimir = null; // função do Electron: (impressora, html, largura) => Promise
  let trabalhando = false;

  const tituloVenda = (v, cfg) => ({ mesa: `${cfg.palavra_mesa} ${v.mesa}`, balcao: `Balcão ${v.id}`, entrega: `Entrega ${v.id}`, retirada: `Retirada ${v.id}` })[v.tipo]
    + (v.canal ? ` (${v.canal} ${v.externo_numero})` : '');

  function enfileirar(titulo, impressora, linhas, largura = 80, gaveta = false) {
    // Sem impressora escolhida, já nasce com erro: aparece na tela para alguém ver
    const semImpressora = !impressora;
    banco.executar('INSERT INTO impressoes (titulo, impressora, largura, abrir_gaveta, conteudo, status, erro, em) VALUES (?,?,?,?,?,?,?,?)',
      titulo, impressora, Number(largura), gaveta ? 1 : 0, JSON.stringify(linhas), semImpressora ? 'erro' : 'pendente',
      semImpressora ? 'Nenhuma impressora escolhida para este setor.' : '', agora());
    setImmediate(processar);
  }

  // Imprime um por vez, na ordem
  async function processar() {
    if (trabalhando) return;
    trabalhando = true;
    try {
      let p;
      while ((p = banco.um("SELECT * FROM impressoes WHERE status = 'pendente' ORDER BY id LIMIT 1"))) {
        let status = 'impressa', erro = '';
        try {
          const linhas = JSON.parse(p.conteudo), gaveta = !!p.abrir_gaveta;
          if (ehRede(p.impressora)) { // impressora ligada no cabo de rede: falamos direto com ela
            await enviarRede(p.impressora, paraEscPos(linhas, { largura: p.largura, gaveta, semAcento: banco.config().rede_sem_acento === '1' }));
          } else {
            if (!imprimir) throw new Error('A impressão só funciona no computador principal, com o programa aberto.');
            await imprimir(p.impressora, paraHtml(linhas, p.largura), p.largura, gaveta);
          }
        } catch (e) { status = 'erro'; erro = String(e.message || e).slice(0, 200); }
        banco.executar('UPDATE impressoes SET status = ?, erro = ? WHERE id = ?', status, erro, p.id);
      }
    } catch (e) {
      if (banco.db.isOpen) console.error('Erro na fila de impressão:', e);
    } finally { trabalhando = false; avisar(); }
  }

  // Papel da cozinha: um para cada setor (Cozinha recebe comida, Bar recebe bebida)
  function pedido(envioId) {
    const cfg = banco.config();
    const envio = banco.um('SELECT e.*, f.nome AS quem FROM envios e JOIN funcionarios f ON f.id = e.funcionario_id WHERE e.id = ?', envioId);
    const venda = banco.um('SELECT v.*, COALESCE(c.nome, NULLIF(v.cliente_nome, \'\')) AS cliente FROM vendas v LEFT JOIN clientes c ON c.id = v.cliente_id WHERE v.id = ?', envio.venda_id);
    const itens = banco.todos(`SELECT i.*, s.id AS setor_id, COALESCE(s.nome, 'Cozinha') AS setor, COALESCE(s.impressora, '') AS impressora, COALESCE(s.largura, 80) AS largura
      FROM venda_itens i LEFT JOIN produtos p ON p.id = i.produto_id LEFT JOIN categorias c ON c.id = p.categoria_id
      LEFT JOIN setores s ON s.id = COALESCE(c.setor_id, (SELECT MIN(id) FROM setores WHERE ativo = 1)) WHERE i.envio_id = ? AND i.cancelado_em IS NULL ORDER BY i.id`, envioId);
    const setores = new Map();
    for (const i of itens) { if (!setores.has(i.setor_id)) setores.set(i.setor_id, []); setores.get(i.setor_id).push(i); }
    const titulo = tituloVenda(venda, cfg);
    for (const lista of setores.values()) {
      enfileirar(`${lista[0].setor}: ${titulo}`, lista[0].impressora, [
        { t: lista[0].setor.toUpperCase(), centro: true, negrito: true },
        { t: titulo.toUpperCase(), centro: true, negrito: true, grande: true },
        ...(venda.cliente ? [{ t: venda.cliente, centro: true }] : []),
        { t: `${envio.em.slice(11, 16)}  -  ${envio.quem}`, centro: true }, { traco: true },
        ...lista.flatMap((i) => [{ t: `${i.qtd}x ${i.nome}`, negrito: true, grande: true }, ...(i.detalhes ? [{ t: `>> ${i.detalhes}`, negrito: true }] : [])]),
        ...(envio.recado ? [{ traco: true }, { t: `RECADO: ${envio.recado}`, negrito: true }] : []),
      ], lista[0].largura);
    }
  }

  // Avisa o setor que um item foi cancelado
  function cancelamento(itemId) {
    const cfg = banco.config();
    const i = banco.um(`SELECT i.*, COALESCE(s.impressora, '') AS impressora, COALESCE(s.nome, 'Cozinha') AS setor, COALESCE(s.largura, 80) AS largura FROM venda_itens i
      LEFT JOIN produtos p ON p.id = i.produto_id LEFT JOIN categorias c ON c.id = p.categoria_id LEFT JOIN setores s ON s.id = COALESCE(c.setor_id, (SELECT MIN(id) FROM setores WHERE ativo = 1)) WHERE i.id = ?`, itemId);
    const titulo = tituloVenda(banco.um('SELECT * FROM vendas WHERE id = ?', i.venda_id), cfg);
    enfileirar(`CANCELADO: ${titulo}`, i.impressora, [
      { t: 'NÃO FAZER - CANCELADO', centro: true, negrito: true, grande: true }, { t: titulo, centro: true, negrito: true, grande: true },
      { traco: true }, { t: `${i.qtd}x ${i.nome}`, negrito: true, grande: true }, ...(i.detalhes ? [{ t: `>> ${i.detalhes}` }] : []),
    ], i.largura);
  }

  // Conta do cliente (antes de pagar) ou comprovante (depois de pagar)
  function linhasConta(v) {
    const cfg = banco.config();
    const linhas = [{ t: cfg.nome_restaurante, centro: true, negrito: true, grande: true },
      { t: `${tituloVenda(v, cfg)}  -  ${agora().slice(8, 10)}/${agora().slice(5, 7)}/${agora().slice(0, 4)} ${agora().slice(11, 16)}`, centro: true }, { traco: true }];
    for (const i of v.itens.filter((x) => !x.cancelado_em)) {
      linhas.push({ t: `${i.qtd}x ${i.nome}`, direita: reais(i.preco * i.qtd) });
      if (i.detalhes) linhas.push({ t: `   ${i.detalhes}` });
    }
    linhas.push({ traco: true });
    if (v.servico) linhas.push({ t: `Serviço (${v.servico_pct}%, opcional)`, direita: reais(v.servico) });
    if (v.taxa_entrega) linhas.push({ t: `Entrega (${v.bairro})`, direita: reais(v.taxa_entrega) });
    if (v.ajuste_canal) linhas.push({ t: `Taxas e descontos ${v.canal}`, direita: reais(v.ajuste_canal) });
    if (v.desconto) linhas.push({ t: 'Desconto', direita: reais(-v.desconto) });
    linhas.push({ t: 'TOTAL', direita: reais(v.total), negrito: true, grande: true });
    for (const p of v.pagamentos) linhas.push({ t: `Pago: ${p.forma}`, direita: reais(p.valor) }, ...(p.troco ? [{ t: 'Troco', direita: reais(p.troco) }] : []));
    if (v.pago_online) linhas.push({ t: `Pago no ${v.canal}`, direita: reais(v.pago_online) });
    if ((v.pagamentos.length || v.pago_online) && v.falta > 0) linhas.push({ t: 'Falta pagar', direita: reais(v.falta), negrito: true });
    if (v.tipo === 'entrega' || v.tipo === 'retirada') {
      linhas.push({ traco: true }, { t: v.cliente?.nome || '', negrito: true, grande: true }, { t: v.cliente?.telefone || '' });
      if (v.endereco) linhas.push({ t: v.endereco, negrito: true });
      if (v.falta > 0) linhas.push({ t: `Receber em: ${v.pagamento_previsto}`, negrito: true });
      if (v.falta > 0 && v.troco_para > v.falta) linhas.push({ t: `Levar troco: ${reais(v.troco_para - v.falta)} (para ${reais(v.troco_para)})`, negrito: true });
    }
    linhas.push({ traco: true }, ...(cfg.rodape_cupom ? [{ t: cfg.rodape_cupom, centro: true }] : []), { t: 'Sem valor fiscal', centro: true });
    return linhas;
  }
  function conta(v, gaveta = false) {
    const cfg = banco.config();
    enfileirar(`Conta: ${tituloVenda(v, cfg)}`, cfg.impressora_caixa, linhasConta(v), cfg.largura_papel, gaveta);
  }
  // Mesma conta, pronta para a impressora do aparelho Android (o APK envia por Bluetooth)
  const contaEscPos = (v, largura) => paraEscPos(linhasConta(v), { largura, semAcento: banco.config().rede_sem_acento === '1' });

  const teste = (impressora, largura) => enfileirar('Teste de impressão', impressora, [
    { t: 'TESTE', centro: true, negrito: true, grande: true }, { t: 'Se você está lendo isto, a impressora está funcionando.', centro: true },
    { t: 'Acentos: ção, pão, maçã, água', centro: true }], largura);

  return { pedido, cancelamento, conta, contaEscPos, teste, processar, definirImpressora: (fn) => { imprimir = fn; } };
}

module.exports = { criarImpressao, paraHtml, paraEscPos };
