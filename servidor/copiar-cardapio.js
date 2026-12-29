// =====================================================================
// COPIAR O CARDÁPIO: traz produtos do iFood, da 99Food ou de uma planilha.
//
// São dois passos, para ninguém levar susto:
//   1. ler(...)    busca o cardápio e mostra o que veio. NÃO grava nada;
//   2. copiar(...) grava só o que a pessoa deixou marcado.
// Nada é apagado, e nada é mudado lá no aplicativo: aqui só se lê.
//
// Cada origem tem um "tradutor" que devolve sempre o mesmo formato:
//   { categorias: [{ nome, produtos: [{ nome, descricao, preco, codigo, disponivel, foto, opcoes: [{ nome, preco }], avisos: [] }] }],
//     fora: [{ nome, motivo }] }          (preços em centavos)
//
// Os endereços vieram da documentação oficial, lida em 29/12/2026 (docs/integracoes.md).
// Foi testado só com um servidor de mentira: falta a credencial de cada empresa.
// =====================================================================
const crypto = require('node:crypto');
const { agora } = require('./banco');
const { Aviso, exigir, inteiro } = require('./util');
const { pareceBebida } = require('./destaque');

const limpo = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); // para comparar nomes
const umaLinha = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
const cortar = (t, max) => { const x = umaLinha(t); return x.length <= max ? x : x.slice(0, max - 1).trimEnd() + '…'; };
const TETO = 10_000_000; // R$ 100.000,00, o mesmo limite do cadastro
const valido = (c) => Number.isSafeInteger(c) && c >= 0 && c <= TETO;
const lista = (x) => (Array.isArray(x) ? x : []);

// ---------- iFood (Catalog API v2.0) ----------
// O iFood manda tudo separado: itens, produtos (nome e foto), grupos e opções. Aqui juntamos pelos códigos.
const reaisIfood = (p) => (typeof p?.value === 'number' ? Math.round(p.value * 100) : null);
// O mesmo item pode ter outro preço em outro canal. Vale o da entrega, que é o DEFAULT
const daEntrega = (x) => { const m = lista(x.contextModifiers).find((c) => c.catalogContext === 'DEFAULT') || {}; return { ...x, status: m.status || x.status, price: m.price || x.price, externalCode: m.externalCode || x.externalCode }; };
// A foto vem só com o fim do endereço. O começo não está na documentação: se mudar, os produtos vêm sem foto
const fotoIfood = (c) => (!c ? '' : /^https:\/\//.test(c) ? c : `https://static-images.ifood.com.br/image/upload/t_medium/pratos/${String(c).replace(/^\/+/, '')}`);

function traduzirIfood(categorias) {
  const fora = [];
  return { fora, categorias: categorias.map(({ nome, pizza, dados }) => {
    const por = (l) => new Map(lista(l).map((x) => [x.id, x]));
    const produtos = por(dados?.products), grupos = por(dados?.optionGroups), opcoes = por(dados?.options);
    const itens = lista(dados?.items).slice().sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    return { nome, produtos: itens.flatMap((bruto) => {
      const i = daEntrega(bruto), p = produtos.get(i.productId);
      if (!p?.name) { fora.push({ nome: i.externalCode || 'Item sem nome', motivo: 'veio sem nome' }); return []; }
      if (pizza || i.type === 'PIZZA') { fora.push({ nome: p.name, motivo: 'pizza tem tamanho, massa e sabor: cadastre à mão' }); return []; }
      const avisos = [], ops = []; let pausadas = 0;
      if (i.type === 'COMBO_V2') avisos.push('É um combo: confira as opções');
      for (const g of lista(p.optionGroups)) {
        const grupo = grupos.get(g.id); if (!grupo || grupo.status === 'UNAVAILABLE') continue;
        if ((g.min ?? grupo.min ?? 0) > 0) avisos.push(`Lá é obrigatório escolher em "${umaLinha(grupo.name)}". Aqui não é`);
        for (const id of lista(grupo.optionIds)) {
          const o = opcoes.get(id) && daEntrega(opcoes.get(id)), nomeO = produtos.get(o?.productId)?.name; if (!nomeO) continue;
          if (o.status === 'UNAVAILABLE') pausadas++; else ops.push({ nome: nomeO, preco: reaisIfood(o.price) ?? 0 });
        }
      }
      if (pausadas) avisos.push(`${pausadas === 1 ? '1 opção pausada não veio' : `${pausadas} opções pausadas não vieram`}`);
      // Em promoção, "value" é o preço com desconto. O cardápio do restaurante fica com o preço cheio
      const cheio = typeof i.price?.originalValue === 'number' && i.price.originalValue > (i.price.value ?? 0);
      if (cheio) avisos.push('Está em promoção lá. Veio o preço cheio');
      return [{ nome: p.name, descricao: p.description, preco: cheio ? Math.round(i.price.originalValue * 100) : reaisIfood(i.price), codigo: i.externalCode || p.externalCode, disponivel: i.status !== 'UNAVAILABLE', foto: fotoIfood(p.imagePath), opcoes: ops, avisos }];
    }) };
  }) };
}

async function lerIfood(chamar, loja) {
  const raiz = `/catalog/v2.0/merchants/${encodeURIComponent(loja)}`;
  const catalogos = lista(await chamar('GET', raiz + '/catalogs'));
  const c = catalogos.find((x) => lista(x.context).includes('DEFAULT')) || catalogos[0];
  exigir(c?.catalogId, 'O iFood não mostrou nenhum cardápio desta loja. Confira o código da loja.');
  const categorias = [];
  for (const cat of lista(await chamar('GET', `${raiz}/catalogs/${encodeURIComponent(c.catalogId)}/categories?includeItems=false`))) {
    categorias.push({ nome: cat.name, pizza: cat.template === 'PIZZA', dados: await chamar('GET', `${raiz}/categories/${encodeURIComponent(cat.id)}/items`) });
  }
  return traduzirIfood(categorias);
}

// ---------- 99Food (protocolo próprio da 99: o Open Delivery não deixa ler o cardápio) ----------
function traduzir99(d) {
  const itens = new Map(lista(d?.items).map((i) => [i.app_item_id, i])), grupos = new Map(lista(d?.modifier_groups).map((g) => [g.app_modifier_group_id, g])), fora = [];
  const categorias = lista(d?.categories).slice().sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0)).map((c) => ({ nome: c.category_name, produtos: lista(c.app_item_ids).flatMap((id) => {
    const i = itens.get(id);
    if (!i || i.is_sold_separately === false) return []; // só existe dentro de outro item
    if (!umaLinha(i.item_name)) { fora.push({ nome: String(id), motivo: 'veio sem nome' }); return []; }
    const avisos = [], ops = [];
    for (const g of lista(i.app_modifier_group_ids).map((x) => grupos.get(x)).filter(Boolean)) {
      if (g.is_required === 1 || g.quantity_min_permitted > 0) avisos.push(`Lá é obrigatório escolher em "${umaLinha(g.modifier_group_name)}". Aqui não é`);
      for (const o of lista(g.app_mg_items)) { const x = itens.get(o.app_item_id); if (x?.item_name && x.status !== 2) ops.push({ nome: x.item_name, preco: o.price ?? x.price ?? 0 }); }
    }
    return [{ nome: i.item_name, descricao: i.short_desc, preco: i.price ?? null, codigo: i.app_item_id, disponivel: i.status !== 2, foto: i.head_img, opcoes: ops, avisos }];
  }) }));
  return { categorias, fora };
}

// ---------- Planilha ----------
// Aceita o que o Excel copia (separado por TAB) e arquivo CSV (ponto e vírgula ou vírgula, com ou sem aspas)
function separar(t) {
  const primeira = t.split('\n', 1)[0], sep = ['\t', ';', ','].map((s) => [primeira.split(s).length, s]).sort((a, b) => b[0] - a[0])[0][1];
  const linhas = [[]]; let campo = '', aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) { if (c !== '"') campo += c; else if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false; }
    else if (c === '"' && !campo) aspas = true;
    else if (c === sep) { linhas.at(-1).push(campo); campo = ''; }
    else if (c === '\n') { linhas.at(-1).push(campo); campo = ''; linhas.push([]); }
    else campo += c;
  }
  linhas.at(-1).push(campo);
  return linhas.map((l) => l.map(umaLinha));
}
// "R$ 1.234,50", "28", "28,9" e "28.90" viram centavos. O que não é preço vira null
function precoEscrito(t) {
  let x = umaLinha(t).replace(/^R\$\s*/i, '');
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(x)) x = x.replace(/\./g, '');
  return /^\d+([.,]\d{1,2})?$/.test(x) ? Math.round(Number(x.replace(',', '.')) * 100) : null;
}
const COLUNAS = { categoria: /^(categoria|grupo|secao)/, nome: /^(produto|nome|item)/, preco: /^(preco|valor)/, descricao: /^descri/, codigo: /^(codigo|cod)\b/, opcoes: /^(opcoes|opcao|adicionais|complementos)/ };
function traduzirPlanilha(bruto) {
  const linhas = separar(String(bruto ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim()), titulos = linhas[0].map(limpo);
  const onde = Object.fromEntries(Object.entries(COLUNAS).map(([k, re]) => [k, titulos.findIndex((t) => re.test(t))]));
  exigir(onde.nome >= 0 && onde.preco >= 0, 'A primeira linha precisa ter os nomes das colunas. É obrigatório ter Produto e Preço.');
  exigir(linhas.length <= 2001, 'Use no máximo 2.000 produtos por vez.');
  const categorias = new Map(), fora = [];
  for (const [n, l] of linhas.slice(1).entries()) {
    const ver = (k) => (onde[k] >= 0 ? l[onde[k]] || '' : ''), nome = ver('nome'), preco = precoEscrito(ver('preco'));
    if (!l.some(Boolean)) continue;
    if (!nome) { fora.push({ nome: `Linha ${n + 2}`, motivo: 'está sem o nome do produto' }); continue; }
    if (preco === null) { fora.push({ nome, motivo: ver('preco') ? `não entendi o preço "${cortar(ver('preco'), 20)}"` : 'está sem preço' }); continue; }
    const avisos = [], opcoes = ver('opcoes').split('|').map(umaLinha).filter(Boolean).flatMap((o) => {
      const [, no, valor] = /^(.*?)(?:\s*=\s*(.*))?$/.exec(o), p = valor === undefined ? 0 : precoEscrito(valor);
      if (!no || p === null) { avisos.push(`Não entendi a opção "${cortar(o, 40)}"`); return []; }
      return [{ nome: no, preco: p }];
    });
    const cat = ver('categoria') || 'Outros', chave = limpo(cat);
    if (!categorias.has(chave)) categorias.set(chave, { nome: cat, produtos: [] });
    categorias.get(chave).produtos.push({ nome, descricao: ver('descricao'), preco, codigo: ver('codigo'), disponivel: true, foto: '', opcoes, avisos });
  }
  return { categorias: [...categorias.values()], fora };
}

// ---------- Confere e encurta o que veio de fora, para caber no nosso cadastro ----------
function arrumar({ categorias, fora }) {
  const juntas = new Map(), problemas = [...fora];
  for (const c of categorias) {
    const nome = cortar(c.nome, 40) || 'Outros', chave = limpo(nome) || nome;
    if (!juntas.has(chave)) juntas.set(chave, { nome, produtos: [] });
    for (const p of c.produtos) {
      const avisos = [...p.avisos], nomeP = cortar(p.nome, 80);
      if (p.preco !== null && !valido(p.preco)) { problemas.push({ nome: nomeP, motivo: 'o preço veio errado' }); continue; }
      if (!p.preco) avisos.push('Veio sem preço');
      const vistas = new Set(), opcoes = [];
      for (const o of p.opcoes) {
        const n = cortar(o.nome, 60); if (!n || !valido(o.preco) || vistas.has(limpo(n) + o.preco)) continue;
        vistas.add(limpo(n) + o.preco); opcoes.push({ nome: n, preco: o.preco });
      }
      const codigo = umaLinha(p.codigo);
      juntas.get(chave).produtos.push({ nome: nomeP, descricao: cortar(p.descricao, 200), preco: p.preco ?? 0, codigo: codigo.length <= 40 ? codigo : '', disponivel: p.disponivel ? 1 : 0, foto: typeof p.foto === 'string' ? p.foto : '', opcoes, avisos: [...new Set(avisos)] });
    }
  }
  return { categorias: [...juntas.values()].filter((c) => c.produtos.length), fora: problemas.map((f) => ({ nome: cortar(f.nome, 80), motivo: f.motivo })) };
}

// Só buscamos foto em site de verdade (https, com nome). Nunca num aparelho da rede do restaurante
function enderecoDeFoto(t) {
  let u; try { u = new URL(t); } catch { return null; }
  return u.protocol === 'https:' && !u.port && !u.username && /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(u.hostname) && !/\.(local|localhost|internal|lan|home)$/i.test(u.hostname) ? u.href : null;
}
const FOTO_MAX = 8_000_000;
// Pelo começo do arquivo, e não pelo que o site diz que é
const tipoDaFoto = (b) => (b[0] === 0xFF && b[1] === 0xD8 ? 'image/jpeg' : b.subarray(1, 4).toString('latin1') === 'PNG' ? 'image/png' : b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' ? 'image/webp' : null);

function criarCopiaDeCardapio({ banco, integracoes, buscar = fetch }) {
  const { todos, um, executar } = banco;
  const leituras = new Map(); // o que foi lido e espera a pessoa conferir. Some em 30 minutos
  const vencer = () => { for (const [k, l] of leituras) if (l.vence < Date.now() || leituras.size > 4) leituras.delete(k); };
  const pegar = (codigo, dono) => { vencer(); const l = leituras.get(codigo); exigir(l && l.dono === dono, 'Esta leitura venceu. Busque o cardápio de novo.', 410); return l; };

  const ORIGENS = {
    ifood: () => integracoes.lerCardapio('ifood', lerIfood),
    '99food': async () => traduzir99(await integracoes.lerCardapio99()),
    planilha: (corpo) => { exigir(typeof corpo.planilha === 'string' && corpo.planilha.trim(), 'Cole a planilha ou escolha o arquivo.'); return traduzirPlanilha(corpo.planilha); },
  };

  // Acha o produto que já existe. Vale, nesta ordem: o código do aplicativo; o nome dentro da mesma categoria;
  // e só o nome, quando ele não se repete ("Calabresa" pode ser um pastel e também uma pizza).
  // Devolve um Map: número do produto lido -> produto nosso
  function casar(categorias) {
    const nossos = todos('SELECT p.id, p.nome, p.preco, p.codigo, p.matriz_id, c.nome AS categoria FROM produtos p JOIN categorias c ON c.id = p.categoria_id WHERE p.ativo = 1');
    const juntar = (l, de) => { const m = new Map(); for (const x of l) m.set(de(x), [...(m.get(de(x)) || []), x]); return m; };
    const codigos = new Map(nossos.filter((p) => p.codigo).map((p) => [p.codigo, p])), nomes = juntar(nossos, (p) => limpo(p.nome)), lidos = juntar(categorias.flatMap((c) => c.produtos), (p) => limpo(p.nome));
    const pares = new Map(); let n = 0;
    for (const c of categorias) for (const p of c.produtos) {
      const mesmos = nomes.get(limpo(p.nome)) || [];
      const nosso = (p.codigo && codigos.get(p.codigo)) || mesmos.find((x) => limpo(x.categoria) === limpo(c.nome)) || (mesmos.length === 1 && lidos.get(limpo(p.nome)).length === 1 ? mesmos[0] : null);
      if (nosso) pares.set(n, nosso); n++;
    }
    return pares;
  }
  const categoriaNossa = (nome) => todos('SELECT id, nome FROM categorias WHERE ativo = 1').find((c) => limpo(c.nome) === limpo(nome));

  async function ler(origem, corpo, eu) {
    exigir(Object.hasOwn(ORIGENS, origem), 'Escolha de onde vem o cardápio.', 404);
    const dados = arrumar(await ORIGENS[origem](corpo));
    exigir(dados.categorias.length || dados.fora.length, 'O cardápio veio vazio. Confira se ele tem produtos.');
    const codigo = 'c' + crypto.randomBytes(12).toString('hex'); leituras.set(codigo, { ...dados, dono: eu.id, vence: Date.now() + 30 * 60_000 }); vencer();
    const pares = casar(dados.categorias); let n = 0; // cada produto ganha um número, na ordem
    return { leitura: codigo, fora: dados.fora, categorias: dados.categorias.map((c) => ({ nome: c.nome, nova: !categoriaNossa(c.nome), produtos: c.produtos.map((p) => {
      const nosso = pares.get(n);
      return { n: n++, nome: p.nome, descricao: p.descricao, preco: p.preco, disponivel: p.disponivel, opcoes: p.opcoes, avisos: p.avisos, tem_foto: !!enderecoDeFoto(p.foto), existe: nosso ? { nome: nosso.nome, preco: nosso.preco, da_matriz: !!nosso.matriz_id } : null };
    }) })) };
  }

  // escolha = { produtos: [números marcados], setores: { "Nome da categoria nova": id do lugar que prepara } }
  function copiar(codigo, escolha, eu) {
    const l = pegar(codigo, eu.id), marcados = new Set(lista(escolha.produtos).map((x) => inteiro(x, 'produto', 0, 100_000)));
    exigir(marcados.size, 'Marque pelo menos um produto.');
    const padrao = um('SELECT id FROM setores WHERE ativo = 1 ORDER BY id LIMIT 1').id, feito = { criados: 0, mudados: 0, pulados: 0, fotos: [] };
    banco.transacao(() => {
      const pares = casar(l.categorias), criados = new Map(); let n = 0; // criados: código -> produto que nasceu agora
      let ordem = um('SELECT COALESCE(MAX(ordem), -1) AS m FROM categorias WHERE ativo = 1').m;
      for (const c of l.categorias) {
        let cat = categoriaNossa(c.nome)?.id;
        for (const p of c.produtos) {
          const numero = n++; if (!marcados.has(numero)) continue;
          const nosso = pares.get(numero) || criados.get(p.codigo); let id = nosso?.id;
          if (nosso?.matriz_id) { feito.pulados++; continue; } // quem manda neste é a matriz
          if (id) {
            // Já existe: muda só o que veio preenchido. Nome, categoria, estoque e "tem hoje" ficam como estão
            executar(`UPDATE produtos SET preco = CASE WHEN ? > 0 THEN ? ELSE preco END, descricao = CASE WHEN ? <> '' THEN ? ELSE descricao END, codigo = CASE WHEN codigo = '' THEN ? ELSE codigo END WHERE id = ?`,
              p.preco, p.preco, p.descricao, p.descricao, p.codigo, id); if (pares.has(numero)) feito.mudados++;
          } else {
            if (!cat) {
              const setor = escolha.setores?.[c.nome] === undefined ? padrao : inteiro(escolha.setores[c.nome], 'onde é preparado', 1); exigir(um('SELECT 1 FROM setores WHERE id = ? AND ativo = 1', setor), 'Escolha onde é preparado.');
              ordem = Math.min(999, ordem + 1); cat = executar('INSERT INTO categorias (nome, setor_id, ordem, destacar) VALUES (?,?,?,?)', c.nome, setor, ordem, pareceBebida(c.nome) ? 1 : 0).id;
            }
            // Sem preço, entra como "em falta": assim ninguém vende por R$ 0,00 sem querer
            id = executar('INSERT INTO produtos (categoria_id, nome, preco, codigo, descricao, disponivel) VALUES (?,?,?,?,?,?)', cat, p.nome, p.preco, p.codigo, p.descricao, p.preco ? p.disponivel : 0).id; feito.criados++;
          }
          if (!nosso && p.codigo) criados.set(p.codigo, { id }); // o mesmo item em duas categorias entra uma vez só
          const atual = um('SELECT categoria_id, foto FROM produtos WHERE id = ?', id);
          const minhas = todos('SELECT id, nome, preco, produto_id FROM opcoes WHERE ativo = 1 AND (produto_id = ? OR (produto_id IS NULL AND categoria_id = ?))', id, atual.categoria_id);
          for (const o of p.opcoes) {
            const iguais = minhas.filter((x) => limpo(x.nome) === limpo(o.nome)), dela = iguais.find((x) => x.produto_id);
            if (iguais.some((x) => x.preco === o.preco)) continue;
            // Mesmo nome com outro preço: acerta o preço, a não ser que o próprio aplicativo tenha dois preços para ela
            if (dela && p.opcoes.filter((x) => limpo(x.nome) === limpo(o.nome)).length === 1) executar('UPDATE opcoes SET preco = ? WHERE id = ?', o.preco, dela.id);
            else executar('INSERT INTO opcoes (categoria_id, produto_id, nome, preco) VALUES (?,?,?,?)', atual.categoria_id, id, o.nome, o.preco);
          }
          if (!atual.foto && enderecoDeFoto(p.foto)) feito.fotos.push({ n: numero, produto_id: id });
        }
      }
      executar('INSERT INTO registro (em, funcionario_id, acao, detalhe) VALUES (?,?,?,?)', agora(), eu.id, 'copiou o cardápio', `${feito.criados} novos, ${feito.mudados} atualizados`);
    });
    return feito;
  }

  // Busca uma foto do que foi lido. A tela diminui a imagem e guarda pelo caminho de sempre
  async function foto(codigo, numero, eu) {
    const p = pegar(codigo, eu.id).categorias.flatMap((c) => c.produtos)[numero], url = p && enderecoDeFoto(p.foto); exigir(url, 'Este produto não tem foto.', 404);
    let imagem;
    try {
      const r = await buscar(url, { redirect: 'error', signal: AbortSignal.timeout(15_000) }); if (!r.ok) throw new Error(String(r.status));
      const partes = []; let tamanho = 0;
      for await (const pedaco of r.body) { tamanho += pedaco.length; if (tamanho > FOTO_MAX) throw new Error('grande demais'); partes.push(pedaco); }
      imagem = Buffer.concat(partes);
    } catch { throw new Aviso('A foto não veio.', 502); }
    const tipo = tipoDaFoto(imagem); exigir(tipo, 'A foto não veio.', 502);
    return { tipo, imagem };
  }
  return { ler, copiar, foto };
}

module.exports = { criarCopiaDeCardapio, lerIfood, traduzirIfood, traduzir99, traduzirPlanilha, arrumar, enderecoDeFoto };
