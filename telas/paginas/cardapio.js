// =====================================================================
// CARDÁPIO: escolher itens e conferir o pedido.
// Usado pelo garçom, pelo caixa e pelo delivery.
//
//   const carrinho = useCarrinho();
//   <${EscolherItens} cardapio=${cardapio} carrinho=${carrinho} />
//   <${ConferirItens} cardapio=${cardapio} carrinho=${carrinho} />
//   await api('/vendas', { chave, tipo: 'balcao', itens: carrinho.paraEnviar() });
//
// "cardapio" é a resposta de useDados('/cardapio').
// Os dois ocupam a altura que receberem e rolam por dentro.
//
// UNIDADE = um lanche só. "2 X-Burger, um deles sem cebola" são duas unidades:
//   [{ opcoes: [], obs: '' }, { opcoes: [5], obs: '' }]
// Unidades iguais ficam na mesma linha do pedido; diferentes, em linhas separadas.
// =====================================================================
import { html, useLayoutEffect, useState, useEffect, useRef, useGuardado, temTeclado, useApp, useDados, reais, semAcento, Quantidade, Janela, Campo } from '/base.js';
import { Icone } from '/icones.js';
import { Foto } from '/comida.js';

// As opções que aparecem para um produto: as dele e as da categoria inteira
export const opcoesDe = (cardapio, produto) => cardapio.opcoes.filter((o) => (o.produto_id ? o.produto_id === produto.id : o.categoria_id === produto.categoria_id));

const marca = (u) => JSON.stringify([[...u.opcoes].sort((a, b) => a - b), u.obs.trim()]); // unidades iguais têm a mesma marca
let ultimaLinha = Date.now(); // não repete o número de uma linha guardada antes de recarregar
// Junta as unidades iguais:  [normal, normal, sem cebola]  vira  [{ qtd: 2 }, { qtd: 1, sem cebola }]
function juntar(produto, unidades) {
  const linhas = [];
  for (const u of unidades) {
    const igual = linhas.find((l) => marca(l) === marca(u));
    if (igual) igual.qtd += 1; else linhas.push({ id: ++ultimaLinha, produto, qtd: 1, opcoes: u.opcoes, obs: u.obs.trim() });
  }
  return linhas;
}

// ---------- Os itens escolhidos ----------
// guardar = nome para o pedido não se perder quando a pessoa troca de tela (veja useGuardado)
export function useCarrinho(guardar, inicial = []) {
  const [linhas, mudar] = useGuardado(guardar, inicial); // [{ id, produto, qtd, opcoes: [ids], obs }]
  const { dados } = useDados('/cardapio');

  // Usa sempre o preço mais novo e esquece as opções que saíram do cardápio
  const itens = linhas.map((l) => {
    const produto = dados?.produtos.find((p) => p.id === l.produto.id) || l.produto;
    const lista = dados ? opcoesDe(dados, produto).filter((o) => l.opcoes.includes(o.id)) : [];
    return { ...l, produto, opcoes: dados ? lista.map((o) => o.id) : l.opcoes,
      preco: produto.preco + lista.reduce((s, o) => s + o.preco, 0), // preço de uma unidade
      detalhes: [...lista.map((o) => o.nome), l.obs].filter(Boolean) };
  });

  // Coloca unidades no pedido. Se já existe uma linha igual, só aumenta a quantidade dela.
  const colocar = (produto, unidades = [{ opcoes: [], obs: '' }]) => mudar((antes) => {
    const novas = antes.map((l) => ({ ...l }));
    for (const nova of juntar(produto, unidades)) {
      const igual = novas.find((l) => l.produto.id === produto.id && marca(l) === marca(nova));
      if (igual) igual.qtd += nova.qtd; else novas.push(nova);
    }
    return novas;
  });
  // Troca uma linha pelas unidades que a pessoa acabou de personalizar
  const trocar = (id, unidades) => mudar((antes) => antes.flatMap((l) => (l.id === id ? juntar(l.produto, unidades) : [l])));
  const mudarQtd = (id, qtd) => mudar((antes) => antes.map((l) => (l.id === id ? { ...l, qtd } : l)).filter((l) => l.qtd > 0));

  return { itens, linhas, colocar, trocar, mudarQtd, limpar: () => mudar([]),
    qtdDe: (produtoId) => itens.reduce((s, i) => s + (i.produto.id === produtoId ? i.qtd : 0), 0),
    total: itens.reduce((s, i) => s + i.preco * i.qtd, 0),
    quantidade: itens.reduce((s, i) => s + i.qtd, 0),
    paraEnviar: () => itens.map((i) => ({ produto_id: i.produto.id, qtd: i.qtd, opcoes: i.opcoes, obs: i.obs })) };
}

// Diz se ainda dá para vender o produto, quantos no máximo e qual aviso mostrar
function situacao(produto, config) {
  const { estoque } = produto, bloqueia = config.estoque_bloquear === '1';
  if (!produto.disponivel) return { max: 0, aviso: 'Em falta', cor: 'vermelha' };
  if (estoque == null) return { max: 999 };
  if (estoque <= 0) return bloqueia ? { max: 0, aviso: 'Acabou', cor: 'vermelha' } : { max: 999, aviso: 'Confira se ainda tem', cor: 'amarela' };
  return { max: bloqueia ? Math.min(estoque, 999) : 999, aviso: estoque <= 5 ? `Só tem ${estoque}` : '', cor: 'amarela' };
}

const ESTILO = html`<style>
  .cardapio { height: 100%; min-height: 0; display: flex; flex-direction: column; gap: .7rem; }
  .cardapio-abas { flex: none; display: flex; gap: .5rem; overflow-x: auto; padding: 2px 2px .3rem; scrollbar-width: none; }
  .cardapio-abas .escolha { flex: none; display: flex; align-items: center; gap: .5rem; padding: .4rem 1.1rem; min-height: 2.75rem; border-radius: 99px; }
  .cardapio-lista { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; display: grid; grid-template-columns: repeat(auto-fill, minmax(9.2rem, 1fr)); grid-auto-rows: max-content; gap: .75rem; align-content: start; padding: 2px 2px 1rem; }
  .cardapio-lista h3 { grid-column: 1 / -1; font-size: 1.05rem; margin: .35rem 0 -.2rem; } .cardapio-lista h3:first-child { margin-top: 0; }
  .cardapio-item { position: relative; font: inherit; color: inherit; text-align: left; cursor: pointer; padding: 0; background: #FFF; border: 1.5px solid var(--fio); border-radius: 14px; overflow: hidden; box-shadow: var(--sombra); display: flex; flex-direction: column; touch-action: manipulation; }
  .cardapio-item:hover:not(:disabled) { border-color: var(--cor); } .cardapio-item:active:not(:disabled) { transform: scale(.985); }
  .cardapio-item.tem { border-color: var(--cor); box-shadow: 0 0 0 1.5px var(--cor), var(--sombra); }
  .cardapio-item:disabled { cursor: not-allowed; } .cardapio-item:disabled .foto { filter: grayscale(1); opacity: .5; }
  .cardapio-foto { height: 6.4rem; width: 100%; } .cardapio-nome { padding: .55rem .7rem .7rem; flex: 1; display: flex; flex-direction: column; justify-content: space-between; gap: .25rem; overflow-wrap: anywhere; line-height: 1.2; }
  .cardapio-qtd { position: absolute; top: .5rem; right: .5rem; min-width: 2rem; height: 2rem; font-size: 1.05rem; background: var(--cor); color: var(--sobre-cor); box-shadow: 0 0 0 3px #FFF; }
  .cardapio-aviso { position: absolute; top: .5rem; left: .5rem; }
  @media (max-height: 620px) { .cardapio-foto { height: 4.6rem; } }
  .cardapio-lista.sem-fotos .cardapio-foto { height: 3.6rem; }
  @media (max-width: 760px) { .cardapio-lista { grid-template-columns: repeat(auto-fill, minmax(8.4rem, 1fr)); gap: .65rem; } .cardapio-foto { height: 5.8rem; } .letra-enorme .conferir-mudar .icone { display: none; } }
  .conferir-item { display: flex; gap: .7rem; padding: .75rem 0; border-bottom: 1px solid var(--fio); }
  .conferir-item:last-child { border-bottom: 0; } .conferir-detalhe { color: var(--laranja); font-weight: 650; font-size: .95rem; line-height: 1.25; }
  .conferir-mudar { font: inherit; font-size: .92rem; font-weight: 700; color: var(--cor-escura); background: none; border: 0; padding: .4rem .2rem; margin-left: -.2rem; min-height: 2.4rem; white-space: nowrap; cursor: pointer; display: inline-flex; align-items: center; gap: .35rem; }
  .conferir-item .botao.redondo { width: 2.5rem; min-height: 2.5rem; font-size: 1.3rem; }
  .unidade { border: 1.5px solid var(--fio); border-radius: 14px; } .unidade.aberta { border-color: var(--cor); }
  .unidade-topo { font: inherit; color: inherit; width: 100%; text-align: left; background: none; border: 0; cursor: pointer; padding: .75rem .9rem; display: flex; justify-content: space-between; align-items: center; gap: .6rem; }
  .unidade-corpo { padding: 0 .9rem .9rem; } .opcoes { display: grid; grid-template-columns: repeat(auto-fill, minmax(11.5rem, 1fr)); gap: .5rem; }
  .opcoes .escolha { display: flex; align-items: center; gap: .5rem; text-align: left; line-height: 1.15; } .opcoes .escolha small { margin-left: auto; font-weight: 650; white-space: nowrap; }
  .opcoes .quadro { width: 1.35rem; height: 1.35rem; border: 1.5px solid var(--campo); border-radius: 6px; flex: none; display: grid; place-items: center; } .escolha[aria-pressed="true"] .quadro { background: var(--cor); border-color: var(--cor); color: var(--sobre-cor); }
</style>`;

// ---------- Escolher: busca, categorias e produtos com foto ----------
export function EscolherItens({ cardapio, carrinho }) {
  const { config } = useApp();
  const [busca, mudarBusca] = useState('');
  const [escolhida, escolher] = useState(null); // null = Todos
  const [personalizando, personalizar] = useState(null); // produto aberto na janela de opções
  const lista = useRef(), campo = useRef();
  useLayoutEffect(() => { if (temTeclado()) campo.current?.focus(); }, []); // é só começar a escrever
  const categorias = cardapio.categorias.filter((c) => cardapio.produtos.some((p) => p.categoria_id === c.id));
  const atual = categorias.find((c) => c.id === escolhida);
  if (!categorias.length) return html`<div class="vazio"><${Icone} nome="cardapio" t="3" /><p>O cardápio está vazio. Peça ao gestor para cadastrar os produtos em Ajustes.</p></div>`;

  // Com algo escrito na busca, procura em todas as categorias
  const procura = semAcento(busca.trim());
  const achados = cardapio.produtos.filter((p) => (procura ? semAcento(p.nome).includes(procura) : !atual || p.categoria_id === atual.id));
  // Em Todos, os produtos vêm separados por categoria, na ordem de Ajustes
  const grupos = procura || atual ? [{ produtos: achados }] : categorias.map((c) => ({ nome: c.nome, produtos: achados.filter((p) => p.categoria_id === c.id) }));
  const produtos = grupos.flatMap((g) => g.produtos), abas = [{ id: null, nome: 'Todos' }, ...categorias];
  // Produto com opções abre a janela na hora. Sem opções, entra direto no pedido.
  const tocar = (p) => (opcoesDe(cardapio, p).length ? personalizar(p) : carrinho.colocar(p));

  // Enter na busca coloca o primeiro da lista e limpa, pronto para o próximo
  const entrar = (e) => {
    if (e.key !== 'Enter' || e.repeat || !procura) return; e.preventDefault();
    const p = produtos.find((x) => carrinho.qtdDe(x.id) < situacao(x, config).max);
    if (p) { tocar(p); mudarBusca(''); }
  };

  return html`<div class="cardapio">${ESTILO}
    <div class="campo procurar" style="flex:none"><${Icone} nome="busca" /><input ref=${campo} type="search" onKeyDown=${entrar} aria-label="Procurar no cardápio" placeholder="Procurar no cardápio" autocomplete="off" value=${busca} onInput=${(e) => mudarBusca(e.target.value)} /></div>
    <div class="cardapio-abas" role="group" aria-label="Categorias">
      ${abas.map((c, i) => html`<button key=${c.id} type="button" class="escolha" data-tecla=${i < 10 ? `Alt+${i}` : undefined} aria-pressed=${!procura && c.id === (atual?.id ?? null)} onClick=${(e) => { escolher(c.id); mudarBusca(''); lista.current.scrollTop = 0; e.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest' }); }}>${c.nome}</button>`)}</div>
    <div class=${'cardapio-lista' + (cardapio.produtos.some((p) => p.foto) ? '' : ' sem-fotos')} ref=${lista}>${!produtos.length && html`<p class="suave" style="grid-column:1/-1">Nada encontrado com “${busca.trim()}”.</p>`}
      ${grupos.flatMap((g) => [g.nome && html`<h3 key=${'c-' + g.nome}>${g.nome}</h3>`, ...g.produtos.map((p) => {
        const s = situacao(p, config), qtd = carrinho.qtdDe(p.id);
        return html`<button key=${p.id} type="button" class=${'cardapio-item' + (qtd ? ' tem' : '')} disabled=${qtd >= s.max} aria-label=${`Colocar ${p.nome}, ${reais(p.preco)}${qtd ? `. Já tem ${qtd}` : ''}`} onClick=${() => tocar(p)}>
          <span class="cardapio-foto"><${Foto} produto=${p} /></span>
          <span class="cardapio-nome"><span class="forte">${p.nome}</span><span class="suave valor">${reais(p.preco)}</span></span>
          ${s.aviso && html`<span class=${'etiqueta cardapio-aviso ' + s.cor}>${s.aviso}</span>`}${qtd > 0 && html`<span class="bolha cardapio-qtd">${qtd}</span>`}</button>`;
      })])}</div>
    ${personalizando && html`<${Personalizar} cardapio=${cardapio} produto=${personalizando} max=${situacao(personalizando, config).max - carrinho.qtdDe(personalizando.id)} botao="Colocar no pedido"
      fechar=${() => personalizar(null)} salvar=${(unidades) => carrinho.colocar(personalizando, unidades)} />`}</div>`;
}

// ---------- Personalizar: cada unidade com as suas opções ----------
// unidades = o que já estava escolhido (ao mudar uma linha do pedido)
export function Personalizar({ cardapio, produto, unidades: iniciais, max, botao, salvar, fechar }) {
  const opcoes = opcoesDe(cardapio, produto);
  const [unidades, mudar] = useState(iniciais || [{ opcoes: [], obs: '' }]);
  const [aberta, abrir] = useState(0); // qual unidade está mostrando as opções
  const mudarUma = (i, novo) => mudar((antes) => antes.map((u, x) => (x === i ? { ...u, ...novo } : u)));
  const mudarQtd = (n) => {
    if (n < 1) return;
    mudar((antes) => (n > antes.length ? [...antes, ...Array.from({ length: n - antes.length }, () => ({ opcoes: [], obs: '' }))] : antes.slice(0, n)));
    abrir(n > unidades.length ? n - 1 : Math.min(aberta, n - 1)); // a unidade nova já abre, pronta para mudar
  };
  const extra = (u) => opcoes.reduce((s, o) => s + (u.opcoes.includes(o.id) ? o.preco : 0), 0);
  const resumo = (u) => [...opcoes.filter((o) => u.opcoes.includes(o.id)).map((o) => o.nome), u.obs.trim()].filter(Boolean).join(', ');
  const total = unidades.reduce((s, u) => s + produto.preco + extra(u), 0);
  const grupos = [['Tirar ou mudar', opcoes.filter((o) => !o.preco)], ['Acrescentar', opcoes.filter((o) => o.preco)]].filter(([, l]) => l.length);
  const varias = unidades.length > 1, diferentes = new Set(unidades.map(marca)).size > 1;

  const emOrdem = grupos.flatMap(([, l]) => l), tecla = (o) => (emOrdem.indexOf(o) < 9 ? String(emOrdem.indexOf(o) + 1) : undefined);
  const corpo = (u, i) => html`<div class="coluna">
    ${grupos.map(([nome, lista]) => html`<div class="coluna" style="gap:.4rem" role="group" aria-label=${nome}><span class="suave forte" style="font-size:.9rem">${nome}</span><div class="opcoes">${lista.map((o) => { const sim = u.opcoes.includes(o.id); return html`
      <button key=${o.id} type="button" class="escolha" data-tecla=${tecla(o)} aria-pressed=${sim} onClick=${() => mudarUma(i, { opcoes: sim ? u.opcoes.filter((x) => x !== o.id) : [...u.opcoes, o.id] })}>
        <span class="quadro">${sim && html`<${Icone} nome="certo" t="1" />`}</span>${o.nome}${o.preco > 0 && html` <small>+ ${reais(o.preco)}</small>`}</button>`; })}</div></div>`)}
    <${Campo} nome="Outro pedido do cliente" placeholder="Exemplo: cortar ao meio" maxlength="80" autocomplete="off" valor=${u.obs} mudar=${(t) => mudarUma(i, { obs: t })} /></div>`;

  return html`<${Janela} titulo=${produto.nome} fechar=${fechar} pe=${html`<div class="linha quebra">
      <${Quantidade} valor=${unidades.length} nome=${produto.nome} max=${max} mudar=${mudarQtd} teclas />
      <button type="button" class="botao grande cresce" style="flex-basis:12rem" onClick=${() => { salvar(unidades); fechar(); }}>${botao}<span class="valor">${reais(total)}</span></button></div>`}>
    ${ESTILO}${!varias ? corpo(unidades[0], 0) : html`
      <p class="suave">Toque em cada um para mudar só ele.</p>
      ${unidades.map((u, i) => html`<div key=${i} class=${'unidade' + (i === aberta ? ' aberta' : '')} role="group" aria-label=${`${i + 1}º ${produto.nome}`}>
        <button type="button" class="unidade-topo" aria-expanded=${i === aberta} onClick=${() => abrir(i === aberta ? -1 : i)}><span><span class="forte">${i + 1}º ${produto.nome}</span><br /><span class=${resumo(u) ? 'conferir-detalhe' : 'suave'}>${resumo(u) || 'Completo'}</span></span><${Icone} nome=${i === aberta ? 'menos' : 'lapis'} t="1.15" /></button>
        ${i === aberta && html`<div class="unidade-corpo">${corpo(u, i)}</div>`}</div>`)}
      ${diferentes && aberta >= 0 && html`<button type="button" class="botao claro" onClick=${() => mudar(unidades.map(() => ({ ...unidades[aberta] })))}>Deixar todos iguais ao ${aberta + 1}º</button>`}`}<//>`;
}

// ---------- Conferir: quantidade e personalização de cada linha ----------
export function ConferirItens({ cardapio, carrinho }) {
  const { config } = useApp();
  const [mudando, mudarLinha] = useState(null); // número da linha aberta na janela de opções
  const linha = carrinho.itens.find((i) => i.id === mudando);
  const maximo = (item) => situacao(item.produto, config).max - (carrinho.qtdDe(item.produto.id) - item.qtd); // o estoque vale para todas as linhas do produto
  return html`<div>${ESTILO}${carrinho.itens.map((item) => {
    const { produto, qtd } = item, saiu = !cardapio.produtos.some((p) => p.id === produto.id);
    const s = saiu ? { max: 0, aviso: 'Saiu do cardápio', cor: 'vermelha' } : situacao(produto, config);
    const aviso = s.max < carrinho.qtdDe(produto.id) ? { texto: s.max ? `Só tem ${s.max}` : `${s.aviso}. Tire do pedido`, cor: 'vermelha' } : s.aviso && { texto: s.aviso, cor: s.cor };
    return html`<div key=${item.id} class="conferir-item" role="group" aria-label=${produto.nome}>
      <div class="cresce" style="overflow-wrap:anywhere"><div class="forte">${produto.nome}</div>
        ${item.detalhes.length > 0 && html`<div class="conferir-detalhe">${item.detalhes.join(', ')}</div>`}
        ${aviso && html`<span class=${'etiqueta ' + aviso.cor}>${aviso.texto}</span>`}
        ${!saiu && html`<div><button type="button" class="conferir-mudar" aria-label=${'Personalizar ' + produto.nome} onClick=${() => mudarLinha(item.id)}><${Icone} nome="lapis" t="1" />Personalizar</button></div>`}</div>
      <div class="coluna" style="align-items:flex-end;gap:.35rem"><span class="valor forte">${reais(item.preco * qtd)}</span><${Quantidade} valor=${qtd} max=${maximo(item)} nome=${produto.nome} mudar=${(n) => carrinho.mudarQtd(item.id, n)} /></div></div>`;
  })}
  ${linha && html`<${Personalizar} key=${linha.id} cardapio=${cardapio} produto=${linha.produto} max=${maximo(linha)} botao="Pronto" fechar=${() => mudarLinha(null)}
    unidades=${Array.from({ length: linha.qtd }, () => ({ opcoes: linha.opcoes, obs: linha.obs }))} salvar=${(u) => carrinho.trocar(linha.id, u)} />`}</div>`;
}
