// =====================================================================
// IMPRESSÃO
// 1) Junta os dados do pedido e monta o papel com o modelo escolhido em
//    Ajustes > Modelos de impressão (as regras do papel estão em telas/papel.js).
// 2) Guarda na fila (tabela impressoes).
// 3) Manda para a impressora do Windows. Quem imprime de verdade é o
//    Electron (electron/main.js), que passa a função "imprimir" para cá.
// =====================================================================
const net = require('node:net');
const fs = require('node:fs');
const path = require('node:path');
const QRCode = require('qrcode');
const Papel = require('../telas/papel.js');
const { agora } = require('./banco');
const { reais, exigir } = require('./util');

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// A mesma letra da prévia vai dentro do papel, porque o Windows não tem essa fonte
let fontes;
const letra = () => (fontes ??= [400, 700].map((peso) => `@font-face{font-family:Papel;font-weight:${peso};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, '..', 'telas', 'lib', `papel-${peso}.woff2`)).toString('base64')})}`).join(''));

// Transforma as linhas em HTML, no tamanho da bobina (80 ou 58 mm). É assim que sai na impressora instalada no Windows.
function paraHtml(linhas, largura = 80) {
  const area = Number(largura) === 58 ? 48 : 72; // área que a impressora consegue usar, em milímetros
  const lado = { e: 'left', c: 'center', d: 'right' };
  const corpo = Papel.diagramar(linhas, largura).map((l) => {
    if (l.desenho) return `<div style="text-align:${lado[l.pos]};padding:1mm 0"><svg width="${Papel.larguraMm(l)}mm" height="${Papel.larguraMm(l) * l.desenho.a / l.desenho.l}mm" viewBox="0 0 ${l.desenho.l} ${l.desenho.a}" shape-rendering="crispEdges"><path d="${Papel.caminho(l.desenho)}"/></svg></div>`;
    const m = Papel.medidas(l, largura), mm = (n) => `${n.toFixed(3)}mm`;
    return `<div class="l${l.negrito ? ' n' : ''}${l.fundo ? ' f' : ''}" style="height:${mm(m.alto)};text-align:${lado[l.pos]}"><span style="font-size:${mm(m.letra)};line-height:${mm(m.linha)};height:${mm(m.linha)};transform:scaleY(${m.estica})">${esc(l.x)}</span></div>`;
  }).join('');
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><style>${letra()}
    @page{margin:0} *{box-sizing:border-box} body{margin:0;width:${area}mm;padding:2mm 1mm 8mm;font-family:Papel,Consolas,monospace;color:#000;-webkit-print-color-adjust:exact}
    .l{overflow:hidden} .l span{display:block;white-space:pre;transform-origin:0 0} .n{font-weight:700} .f{background:#000;color:#fff} svg{display:inline-block;vertical-align:top}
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

// Um desenho vira pontos: 8 por milímetro. Vai com a margem já incluída, para sair no lugar certo em qualquer impressora.
function pontos(l, largura) {
  const { desenho } = l, k = Papel.vezes(l), ponto = Papel.lerBits(desenho), total = Papel.colunas(largura) * 12;
  const larg = desenho.l * k, sobra = Math.max(0, total - larg), antes = l.pos === 'c' ? Math.floor(sobra / 2) : l.pos === 'd' ? sobra : 0;
  const bytes = Math.ceil(Math.min(total, antes + larg) / 8), partes = [];
  const altura = desenho.a * k;
  for (let y0 = 0; y0 < altura; y0 += 240) { // em pedaços, porque algumas impressoras têm pouca memória
    const h = Math.min(240, altura - y0), imagem = Buffer.alloc(bytes * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < larg && antes + x < total; x++) if (ponto(Math.floor(x / k), Math.floor((y0 + y) / k))) imagem[y * bytes + ((antes + x) >> 3)] |= 128 >> ((antes + x) & 7);
    partes.push(Buffer.from([0x1d, 0x76, 0x30, 0, bytes & 255, bytes >> 8, h & 255, h >> 8]), imagem);
  }
  return Buffer.concat(partes);
}

function paraEscPos(linhas, { largura = 80, gaveta = false, semAcento = false } = {}) {
  const b = [Buffer.from([0x1b, 0x40, 0x1b, 0x74, 3])]; // reinicia e escolhe a tabela PC860
  for (const l of Papel.diagramar(linhas, largura)) {
    if (l.desenho) { b.push(Buffer.from([0x1b, 0x61, 0, 0x1d, 0x21, 0, 0x1d, 0x42, 0, 0x0a]), pontos(l, largura), Buffer.from('\n')); continue; }
    // ESC a = lugar na linha, ESC E = negrito, GS ! = tamanho, GS B = fundo preto
    b.push(Buffer.from([0x1b, 0x61, { e: 0, c: 1, d: 2 }[l.pos], 0x1b, 0x45, l.negrito ? 1 : 0, 0x1d, 0x21, ((l.l - 1) << 4) | (l.a - 1), 0x1d, 0x42, l.fundo ? 1 : 0]), bytesTexto(l.x, semAcento), Buffer.from('\n'));
  }
  b.push(Buffer.from([0x1b, 0x61, 0, 0x1b, 0x45, 0, 0x1d, 0x21, 0, 0x1d, 0x42, 0, 0x0a, 0x0a, 0x0a, 0x0a, 0x1d, 0x56, 0x42, 0])); // avança e corta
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

// enderecoCelular() devolve o endereço que os celulares usam: o da internet, se ligado, ou o da rede
function criarImpressao(banco, avisar, enderecoCelular, fidelidade, sequencia) {
  let imprimir = null; // função do Electron: (impressora, html, largura) => Promise
  let trabalhando = false;

  const tituloVenda = (v, cfg) => ({ mesa: `${cfg.palavra_mesa} ${[v.mesa, ...(v.juntas || [])].join(' + ')}`, balcao: `Balcão ${sequencia.rotulo(v)}`, entrega: `Entrega ${sequencia.rotulo(v)}`, retirada: `Retirada ${sequencia.rotulo(v)}` })[v.tipo];
  // Pedido de aplicativo: entra na sequência da loja, e o número de lá vai na linha de baixo
  const noAplicativo = (v) => v.canal && `${v.canal}: pedido ${v.externo_numero}`;

  function enfileirar(titulo, impressora, linhas, largura = 80, gaveta = false, vendaId = null) {
    // Sem impressora escolhida, já nasce com erro: aparece na tela para alguém ver
    const semImpressora = !impressora;
    banco.executar('INSERT INTO impressoes (titulo, impressora, largura, abrir_gaveta, conteudo, status, erro, em, venda_id) VALUES (?,?,?,?,?,?,?,?,?)',
      titulo, impressora, Number(largura), gaveta ? 1 : 0, JSON.stringify(linhas), semImpressora ? 'erro' : 'pendente',
      semImpressora ? 'Nenhuma impressora escolhida para este setor.' : '', agora(), vendaId);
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
            await enviarRede(p.impressora, !linhas.length ? GAVETA : paraEscPos(linhas, { largura: p.largura, gaveta, semAcento: banco.config().rede_sem_acento === '1' }));
          } else {
            if (!imprimir) throw new Error('A impressão só funciona no computador principal, com o programa aberto.');
            await imprimir(p.impressora, linhas.length ? paraHtml(linhas, p.largura) : '', p.largura, gaveta);
          }
        } catch (e) { status = 'erro'; erro = String(e.message || e).slice(0, 200); }
        banco.executar('UPDATE impressoes SET status = ?, erro = ? WHERE id = ?', status, erro, p.id);
      }
    } catch (e) {
      if (banco.db.isOpen) console.error('Erro na fila de impressão:', e);
    } finally { trabalhando = false; avisar(); }
  }

  const modelo = (tipo, cfg) => Papel.arrumar(tipo, cfg[`modelo_${tipo}`]);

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
      const dados = { setor: lista[0].setor.toUpperCase(), titulo: titulo.toUpperCase(), canal: noAplicativo(venda), hora: `${envio.em.slice(11, 16)} - ${venda.origem === 'online' ? 'Cardápio online' : envio.quem}`, cliente: venda.cliente,
        itens: lista.map(({ qtd, nome, detalhes }) => ({ qtd, nome, detalhes })), recado: envio.recado && `RECADO: ${envio.recado}` };
      enfileirar(`${lista[0].setor}: ${titulo}`, lista[0].impressora, Papel.montar(modelo('cozinha', cfg), dados), lista[0].largura, false, venda.id);
    }
  }

  // Avisa o setor que um item foi cancelado
  function cancelamento(itemId) {
    const cfg = banco.config();
    const i = banco.um(`SELECT i.*, COALESCE(s.impressora, '') AS impressora, COALESCE(s.nome, 'Cozinha') AS setor, COALESCE(s.largura, 80) AS largura FROM venda_itens i
      LEFT JOIN produtos p ON p.id = i.produto_id LEFT JOIN categorias c ON c.id = p.categoria_id LEFT JOIN setores s ON s.id = COALESCE(c.setor_id, (SELECT MIN(id) FROM setores WHERE ativo = 1)) WHERE i.id = ?`, itemId);
    const venda = banco.um('SELECT * FROM vendas WHERE id = ?', i.venda_id), titulo = tituloVenda(venda, cfg);
    enfileirar(`CANCELADO: ${titulo}`, i.impressora, [
      { t: 'NÃO FAZER - CANCELADO', centro: true, negrito: true, grande: true }, { t: titulo, centro: true, negrito: true, grande: true }, ...(venda.canal ? [{ t: noAplicativo(venda), centro: true, negrito: true }] : []),
      { traco: true }, { t: `${i.qtd}x ${i.nome}`, negrito: true, grande: true }, ...(i.detalhes ? [{ t: `>> ${i.detalhes}` }] : []),
    ], i.largura, false, venda.id);
  }

  // Endereço da venda separado em partes. Ele é guardado como "Rua, número - complemento - bairro - Ref.: ..."
  function separarEndereco(v) {
    const [lugar, ...resto] = v.endereco.split(' - Ref.: '), partes = lugar.split(' - ');
    if (v.bairro && partes.length > 1 && partes.at(-1) === v.bairro) partes.pop();
    return { endereco: partes.join(', '), ref: resto.length ? `Ref.: ${resto.join(' - Ref.: ')}` : '' };
  }
  // O que vai no código da entrega: um link que abre o programa com o pedido marcado para o motoboy levar.
  // O leitor do aplicativo usa só o número do fim, que é o id da venda: ele nunca se repete, ao contrário do número do pedido. Nada do cliente vai no código.
  function linkLevar(v) { const endereco = enderecoCelular(); return endereco ? `${endereco}/#levar-${v.id}` : `MC-PEDIDO:${v.id}`; }
  // Transforma um texto em QR Code, no formato de desenho do papel (telas/papel.js)
  function qrCode(texto, correcao) {
    const { size, data } = QRCode.create(texto, { errorCorrectionLevel: correcao }).modules;
    const passo = Math.ceil(size / 8), bits = Buffer.alloc(passo * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[y * size + x]) bits[y * passo + (x >> 3)] |= 128 >> (x & 7);
    return { l: size, a: size, bits: bits.toString('base64') };
  }
  const telefone = (n) => String(n || '').replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');

  // Conta do cliente (antes de pagar), comprovante (depois de pagar) ou papel que vai com a entrega
  function linhasConta(v) {
    const cfg = banco.config(), quando = agora(), entrega = v.tipo === 'entrega', titulo = tituloVenda(v, cfg);
    const troco = v.falta > 0 && v.troco_para > v.falta ? v.troco_para - v.falta : 0, dados = {
      logo: Papel.lerLogo(cfg.logo_papel), nome: cfg.nome_restaurante, titulo: entrega ? titulo.toUpperCase() : titulo, canal: noAplicativo(v),
      hora: `${quando.slice(8, 10)}/${quando.slice(5, 7)}/${quando.slice(0, 4)} ${quando.slice(11, 16)}`,
      itens: v.itens.filter((i) => !i.cancelado_em).map((i) => ({ qtd: i.qtd, nome: i.nome, detalhes: i.detalhes, valor: reais(i.preco * i.qtd) })),
      taxas: [v.servico && [`Serviço (${v.servico_pct}%, opcional)`, reais(v.servico)], v.taxa_entrega && [`Entrega (${v.bairro})`, reais(v.taxa_entrega)],
        v.ajuste_canal && [`Taxas e descontos ${v.canal}`, reais(v.ajuste_canal)], v.cupom?.desconto && [v.cupom.nome, reais(-v.cupom.desconto)], v.desconto && ['Desconto', reais(-v.desconto)]].filter(Boolean),
      total: [['TOTAL', reais(v.total)]],
      pago: [...v.pagamentos.map((p) => [`Pago: ${p.forma}`, reais(p.valor)]), ...(v.pago_online ? [[`Pago no ${v.canal}`, reais(v.pago_online)]] : [])],
      fidelidade: fidelidade.papel(v), rodape: cfg.rodape_cupom, fiscal: 'Sem valor fiscal',
    };
    if (entrega) {
      const { endereco, ref } = separarEndereco(v), forma = v.pagamento_previsto ? ` EM ${v.pagamento_previsto.toUpperCase()}` : '';
      Object.assign(dados, { destaque: v.destaque && [v.destaque.titulo, ...v.destaque.itens.map((i) => `${i.qtd}x ${i.nome}`)], cliente: v.cliente?.nome, fone: telefone(v.cliente?.telefone), endereco, bairro: v.bairro && (/^bairro\b/i.test(v.bairro) ? v.bairro : `Bairro ${v.bairro}`), ref,
        codigo: qrCode(linkLevar(v), 'M'),
        cobrar: v.falta > 0 ? `COBRAR ${reais(v.falta)}${forma}` : 'JÁ ESTÁ PAGO', troco: troco && `LEVAR TROCO DE ${reais(troco)}` });
    } else {
      const voltou = v.pagamentos.reduce((s, p) => s + p.troco, 0), retirada = v.tipo === 'retirada';
      Object.assign(dados, { quem: quemAtendeu(v), cliente: v.cliente && [v.cliente.nome, telefone(v.cliente.telefone)], troco: voltou && [['Troco', reais(voltou)]],
        falta: v.falta > 0 ? [...(retirada || dados.pago.length ? [['Falta pagar', reais(v.falta)]] : []), retirada && v.pagamento_previsto && `Receber em: ${v.pagamento_previsto}`, troco && `Troco: ${reais(troco)} (para ${reais(v.troco_para)})`] : [] });
    }
    return Papel.montar(modelo(entrega ? 'motoboy' : 'balcao', cfg), dados);
  }
  const quemAtendeu = (v) => { if (v.origem === 'online') return 'Pedido pelo cardápio online'; const f = banco.um('SELECT nome FROM funcionarios WHERE id = ?', v.funcionario_id); return f && `Atendente: ${f.nome}`; };
  function conta(v, gaveta = false) {
    const cfg = banco.config();
    enfileirar(`Conta: ${tituloVenda(v, cfg)}`, cfg.impressora_caixa, linhasConta(v), cfg.largura_papel, gaveta, v.id);
  }
  // Só abre a gaveta, sem papel: usado quando a nota aparece na tela antes de imprimir
  const abrirGaveta = () => { const cfg = banco.config(); enfileirar('Gaveta de dinheiro', cfg.impressora_caixa, [], cfg.largura_papel, true); };
  // A nota como ela vai sair, para mostrar na tela
  const verConta = (v) => ({ linhas: linhasConta(v), largura: Number(banco.config().largura_papel) });
  // Mesma conta, pronta para a impressora do aparelho Android (o APK envia por Bluetooth)
  const contaEscPos = (v, largura) => paraEscPos(linhasConta(v), { largura, semAcento: banco.config().rede_sem_acento === '1' });

  // Papel para deixar no balcão: o QR Code que abre o cardápio online
  const cartaz = (endereco, chamada) => { const cfg = banco.config(); enfileirar('Código do cardápio online', cfg.impressora_caixa, [
    { t: cfg.nome_restaurante, centro: true, negrito: true, grande: true }, { t: chamada || 'Peça pelo celular', centro: true, negrito: true, grande: true }, { t: ' ' },
    { desenho: qrCode(endereco, 'M'), mm: 40, pos: 'c' }, { t: endereco.replace('https://', ''), centro: true }], cfg.largura_papel); };

  const teste = (impressora, largura) => enfileirar('Teste de impressão', impressora, [
    { t: 'TESTE', centro: true, negrito: true, grande: true }, { t: 'Se você está lendo isto, a impressora está funcionando.', centro: true },
    { t: 'Acentos: ção, pão, maçã, água', centro: true }], largura);

  // Imprime um pedido inventado no modelo que está na tela, mesmo sem salvar
  function testeModelo(tipo, partes, mudancas) {
    const cfg = { ...banco.config(), ...mudancas }, setor = banco.um('SELECT impressora, largura FROM setores WHERE ativo = 1 ORDER BY id LIMIT 1');
    const onde = tipo === 'cozinha' ? setor : { impressora: cfg.impressora_caixa, largura: Number(cfg.largura_papel) };
    exigir(onde?.impressora, `Escolha a impressora ${tipo === 'cozinha' ? 'da cozinha' : 'do caixa'} em Ajustes, Impressoras.`);
    enfileirar('Teste de impressão', onde.impressora, Papel.montar(Papel.arrumar(tipo, partes), Papel.exemplo(tipo, cfg)), onde.largura);
    return onde;
  }

  return { titulo: (v) => tituloVenda(v, banco.config()), cartaz, testeModelo, pedido, cancelamento, conta, abrirGaveta, verConta, contaEscPos, teste, processar, definirImpressora: (fn) => { imprimir = fn; } };
}

module.exports = { criarImpressao, paraHtml, paraEscPos };
