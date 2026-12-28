// =====================================================================
// CARDÁPIO: escolher itens e conferir o pedido.
// Usado pelo garçom, pelo balcão e pelo delivery.
//
//   const carrinho = useCarrinho();
//   <${EscolherItens} cardapio=${cardapio} carrinho=${carrinho} />
//   <${ConferirItens} cardapio=${cardapio} carrinho=${carrinho} />
//   await api('/vendas', { chave, tipo: 'balcao', itens: carrinho.paraEnviar() });
//
// "cardapio" é a resposta de useDados('/cardapio').
// =====================================================================
import { html, useState, useApp, useDados, reais, semAcento, Quantidade } from '/base.js';

// ---------- Os itens escolhidos ----------
export function useCarrinho() {
  const [linhas, mudar] = useState([]); // [{ produto, qtd, opcoes: [ids] }]
  const { dados } = useDados('/cardapio');

  // Usa sempre o preço mais novo e esquece as opções que saíram do cardápio
  const itens = linhas.map((l) => ({ ...l, produto: dados?.produtos.find((p) => p.id === l.produto.id) || l.produto,
    opcoes: dados ? l.opcoes.filter((id) => dados.opcoes.some((o) => o.id === id)) : l.opcoes }));
  const adicionais = (i) => i.opcoes.reduce((s, id) => s + (dados?.opcoes.find((o) => o.id === id)?.preco || 0), 0);

  // "qtd" é a quantidade TOTAL do produto. A diferença entra na última linha dele
  // (ou na linha "idx", se ela for informada).
  const mudarQtd = (produto, qtd, idx) => mudar((antes) => {
    const novas = antes.map((l) => ({ ...l }));
    const doProduto = novas.filter((l) => l.produto.id === produto.id);
    let diferenca = qtd - doProduto.reduce((s, l) => s + l.qtd, 0);
    if (!doProduto.length) return qtd > 0 ? [...novas, { produto, qtd, opcoes: [] }] : antes;
    const ordem = [novas[idx], ...doProduto.reverse()].filter(Boolean);
    if (diferenca > 0) ordem[0].qtd += diferenca;
    else for (const l of ordem) { const tirar = Math.min(l.qtd, -diferenca); l.qtd -= tirar; diferenca += tirar; }
    return novas.filter((l) => l.qtd > 0);
  });

  // Liga ou desliga uma opção ("Sem cebola") de uma linha
  const mudarOpcao = (idx, id) => mudar((antes) => antes.map((l, i) => (i !== idx ? l : { ...l, opcoes: l.opcoes.includes(id) ? l.opcoes.filter((x) => x !== id) : [...l.opcoes, id] })));

  // Tira 1 unidade para uma linha nova, logo abaixo: "2 X-Burger, um deles sem cebola"
  const separar = (idx) => mudar((antes) => antes.flatMap((l, i) => (i !== idx || l.qtd < 2 ? [l] : [{ ...l, qtd: l.qtd - 1 }, { ...l, qtd: 1 }])));

  return { itens, mudarQtd, mudarOpcao, separar, limpar: () => mudar([]),
    total: itens.reduce((s, i) => s + (i.produto.preco + adicionais(i)) * i.qtd, 0),
    quantidade: itens.reduce((s, i) => s + i.qtd, 0),
    paraEnviar: () => itens.map((i) => ({ produto_id: i.produto.id, qtd: i.qtd, opcoes: i.opcoes })) };
}

const totalDoProduto = (carrinho, id) => carrinho.itens.reduce((s, i) => s + (i.produto.id === id ? i.qtd : 0), 0);

// Diz se ainda dá para vender o produto, quantos no máximo e qual aviso mostrar
function situacao(produto, config) {
  const { estoque } = produto, bloqueia = config.estoque_bloquear === '1';
  if (!produto.disponivel) return { max: 0, aviso: 'Em falta', cor: 'vermelha' };
  if (estoque == null) return { max: 999 };
  if (estoque <= 0) return bloqueia ? { max: 0, aviso: 'Acabou', cor: 'vermelha' } : { max: 999, aviso: 'Confira se ainda tem', cor: 'amarela' };
  return { max: bloqueia ? Math.min(estoque, 999) : 999, aviso: estoque <= 5 ? `Só tem ${estoque}` : '', cor: 'amarela' };
}

const ESTILO = html`<style>
  .cardapio-abas { display: flex; flex-wrap: wrap; gap: .5rem; padding: .4rem 0; background: var(--fundo); }
  .cardapio-abas.fixas { position: sticky; top: 0; z-index: 5; }
  .cardapio-abas .escolha { flex: 1 1 auto; padding: .4rem .7rem; }
  .cardapio-lista { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr)); gap: .7rem; }
  .cardapio-item { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: .6rem; min-height: 5rem; padding: .8rem; }
  .cardapio-nome { flex: 1 1 6.5rem; min-width: 0; overflow-wrap: anywhere; }
  .cardapio-nome .forte { font-size: 1.1rem; line-height: 1.2; }
  .cardapio-opcoes { display: flex; flex-wrap: wrap; gap: .5rem; }
  .cardapio-opcoes .escolha { flex: 1 1 auto; border-color: var(--laranja); color: var(--laranja); }
  .cardapio-opcoes .escolha[aria-pressed="true"] { background: var(--laranja); color: #FFF; }
</style>`;

// ---------- Escolher: busca, categorias e lista ----------
export function EscolherItens({ cardapio, carrinho }) {
  const { config } = useApp();
  const [busca, mudarBusca] = useState('');
  const [escolhida, escolher] = useState(null);
  const categorias = cardapio.categorias.filter((c) => cardapio.produtos.some((p) => p.categoria_id === c.id));
  const atual = categorias.find((c) => c.id === escolhida) || categorias[0];
  if (!atual) return html`<p class="cartao centro">O cardápio está vazio. Peça ao gestor para cadastrar os produtos em Ajustes.</p>`;

  // Com algo escrito na busca, procura em todas as categorias
  const procura = semAcento(busca.trim());
  const lista = cardapio.produtos.filter((p) => (procura ? semAcento(p.nome).includes(procura) : p.categoria_id === atual.id));

  return html`<div class="coluna">${ESTILO}
    <div class="campo"><input type="search" aria-label="Procurar no cardápio" placeholder="Procurar no cardápio" autocomplete="off" value=${busca} onInput=${(e) => mudarBusca(e.target.value)} /></div>
    <div class=${'cardapio-abas' + (categorias.length <= 6 ? ' fixas' : '')} role="group" aria-label="Categorias">
      ${categorias.map((c) => html`<button key=${c.id} type="button" class="escolha" aria-pressed=${!procura && c.id === atual.id} onClick=${() => { escolher(c.id); mudarBusca(''); }}>${c.nome}</button>`)}</div>
    ${!lista.length && html`<p class="cartao centro">Nada encontrado com “${busca.trim()}”.</p>`}
    <div class="cardapio-lista">${lista.map((p) => {
      const s = situacao(p, config), qtd = totalDoProduto(carrinho, p.id);
      return html`<div key=${p.id} class="cartao cardapio-item">
        <div class="cardapio-nome"><div class="forte">${p.nome}</div><div class="suave">${reais(p.preco)}</div>${s.aviso && html`<span class=${'etiqueta ' + s.cor}>${s.aviso}</span>`}</div>
        ${(s.max > 0 || qtd > 0) && html`<${Quantidade} valor=${qtd} max=${s.max} nome=${p.nome} mudar=${(n) => carrinho.mudarQtd(p, n)} />`}</div>`;
    })}</div></div>`;
}

// ---------- Conferir: quantidade e opções de cada linha ----------
export function ConferirItens({ cardapio, carrinho }) {
  const { config } = useApp();
  return html`<div class="coluna">${ESTILO}${carrinho.itens.map((item, idx) => {
    const { produto, qtd } = item;
    const opcoes = cardapio.opcoes.filter((o) => o.categoria_id === produto.categoria_id);
    const preco = produto.preco + opcoes.reduce((s, o) => s + (item.opcoes.includes(o.id) ? o.preco : 0), 0);
    const total = totalDoProduto(carrinho, produto.id);
    const saiu = !cardapio.produtos.some((p) => p.id === produto.id);
    const s = saiu ? { max: 0, aviso: 'Saiu do cardápio', cor: 'vermelha' } : situacao(produto, config);
    const aviso = s.max < total ? { texto: s.max ? `Só tem ${s.max}` : `${s.aviso}. Tire do pedido`, cor: 'vermelha' } : s.aviso && { texto: s.aviso, cor: s.cor };
    return html`<div key=${idx} class="cartao coluna" role="group" aria-label=${produto.nome}>
      <div class="cardapio-item" style="padding:0;min-height:0">
        <div class="cardapio-nome"><div class="forte">${produto.nome}</div><div class="suave">${reais(preco * qtd)}</div>${aviso && html`<span class=${'etiqueta ' + aviso.cor}>${aviso.texto}</span>`}</div>
        <${Quantidade} valor=${qtd} max=${s.max - (total - qtd)} nome=${produto.nome} mudar=${(n) => carrinho.mudarQtd(produto, total - qtd + n, idx)} /></div>
      ${opcoes.length > 0 && html`<div class="cardapio-opcoes">${opcoes.map((o) => html`<button key=${o.id} type="button" class="escolha" aria-pressed=${item.opcoes.includes(o.id)} onClick=${() => carrinho.mudarOpcao(idx, o.id)}>${o.nome}${o.preco > 0 && ` + ${reais(o.preco)}`}</button>`)}</div>`}
      ${qtd > 1 && opcoes.length > 0 && html`<div class="linha quebra entre"><span class="suave">As opções valem para os ${qtd}.</span><button type="button" class="botao claro" onClick=${() => carrinho.separar(idx)}>Separar um</button></div>`}
    </div>`;
  })}</div>`;
}
