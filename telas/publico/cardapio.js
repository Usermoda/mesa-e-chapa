// =====================================================================
// CARDÁPIO DO CLIENTE: a lista de produtos e a tela de um produto
// =====================================================================
import { html, useState, useRef, useEffect, reais, semAcento, Quantidade, Faixa } from '/base.js';
import { Icone } from '/icones.js';
import { Foto } from '/comida.js';
import { pedir, usePagina, opcoesDe, Topo, Empresa } from '/publico/base.js';
import { noApp, trocar, nomeDaLoja } from '/publico/lugar.js';

export function Cardapio({ conta }) {
  const { loja, ir, pedidos, mudarPedidos } = usePagina();
  const [busca, mudarBusca] = useState(''), [atual, mudarAtual] = useState(null), meio = useRef();
  // O último pedido ainda está andando? Confere ao abrir, porque ele pode ter chegado com a página fechada
  useEffect(() => {
    const p = pedidos[0]; if (!p?.andando) return;
    const parou = () => mudarPedidos(pedidos.map((x) => (x === p ? { ...x, andando: false } : x)));
    pedir('/pedidos/' + p.codigo).then((r) => { if (['entregue', 'cancelado'].includes(r.etapa)) parou(); }, (e) => { if (e.status === 404) parou(); });
  }, []);
  const procura = semAcento(busca.trim());
  const partes = loja.categorias.map((c) => ({ ...c, produtos: loja.produtos.filter((p) => p.categoria_id === c.id && (!procura || semAcento(`${p.nome} ${p.descricao}`).includes(procura))) })).filter((c) => c.produtos.length);
  const escolhida = partes.some((c) => c.id === atual) ? atual : partes[0]?.id;
  const irPara = (id) => { mudarAtual(id); const alvo = meio.current.querySelector(`[data-parte="${id}"]`); meio.current.scrollTo({ top: alvo.offsetTop - meio.current.offsetTop - 8, behavior: 'smooth' }); };
  // Ao rolar, marca a categoria que está aparecendo
  const rolou = () => { const m = meio.current, topo = m.scrollTop + m.offsetTop + 40; const vendo = [...m.querySelectorAll('[data-parte]')].filter((x) => x.offsetTop <= topo).at(-1); if (vendo) mudarAtual(Number(vendo.dataset.parte)); };
  const qual = nomeDaLoja(loja), prazo = loja.prazo && `${loja.prazo} min`;

  return html`<div class="tela">
    <header class="loja-capa"><div class="linha entre">${loja.logo && html`<img class="loja-logo" src=${loja.logo} alt="" />`}<h1 class="cresce">${loja.nome}</h1>
        ${noApp && html`<button type="button" class="loja-eu" aria-label=${loja.rede ? 'Trocar de loja' : 'Trocar de restaurante'} onClick=${trocar}><${Icone} nome="lojas" /></button>`}
        <button type="button" class="loja-eu" aria-label="Meus pedidos e meus dados" onClick=${() => ir('meus')}><${Icone} nome="pessoa" /></button></div>
      <div class="loja-info"><span><${Icone} nome="relogio" t="1.1" />${loja.aberto ? (loja.fecha === '00:00' ? 'Aberto até meia-noite' : `Aberto até ${loja.fecha}`) : loja.pausado ? 'Pausado por enquanto' : 'Fechado agora'}</span>${loja.aberto && prazo && html`<span><${Icone} nome="moto" t="1.1" />${prazo}</span>`}${qual && html`<span><${Icone} nome="lugar" t="1.1" />${qual}</span>`}</div></header>
    <div class="loja-barra"><div class="campo procurar"><${Icone} nome="busca" /><input type="search" aria-label="Procurar no cardápio" placeholder="Procurar no cardápio" autocomplete="off" value=${busca} onInput=${(e) => mudarBusca(e.target.value)} /></div>
      ${partes.length > 1 && html`<${Faixa} nome="Partes do cardápio" classe="loja-partes">${partes.map((c) => html`<button key=${c.id} type="button" class="escolha" aria-pressed=${c.id === escolhida} onClick=${() => irPara(c.id)}>${c.nome}</button>`)}<//>`}</div>
    <div class="tela-meio coluna" ref=${meio} onScroll=${rolou}>
      ${!loja.aberto && html`<div class="aviso" role="status">${loja.pausado ? 'O restaurante parou de receber pedidos por enquanto. Tente daqui a pouco.' : `Estamos fechados. ${loja.abre ? `Abrimos ${loja.abre}. ` : ''}Você pode olhar o cardápio e deixar o pedido pronto.`}</div>`}
      ${pedidos[0]?.andando && html`<button type="button" class="aviso loja-andando" onClick=${() => ir('pedido/' + pedidos[0].codigo)}><span class="cresce">Seu pedido ${pedidos[0].numero} está em andamento</span><${Icone} nome="avancar" /></button>`}
      ${!partes.length && html`<div class="vazio"><${Icone} nome="cardapio" t="3" /><p>${procura ? `Nada encontrado com “${busca.trim()}”.` : 'O cardápio ainda está vazio.'}</p></div>`}
      ${partes.map((c) => html`<section key=${c.id} data-parte=${c.id} class="coluna" style="gap:.6rem"><h2>${c.nome}</h2>
        <div class="loja-produtos">${c.produtos.map((p) => html`<a key=${p.id} class="cartao loja-produto" href=${'#produto/' + p.id}><span class="cresce"><b>${p.nome}</b>${p.descricao && html`<small>${p.descricao}</small>`}<span class="forte valor">${reais(p.preco)}</span></span>
          <span class="loja-foto"><${Foto} produto=${p} /></span></a>`)}</div></section>`)}
      <${Empresa} /></div>
    ${conta.quantidade > 0 && html`<div class="tela-pe"><button type="button" class="botao grande largo loja-total" onClick=${() => ir(conta.sei_onde ? 'conferir' : 'onde')}><span class="linha" style="gap:.5rem"><${Icone} nome="sacola" />Ver meu pedido (${conta.quantidade})</span><span class="valor">${reais(conta.subtotal)}</span></button></div>`}</div>`;
}

const iguais = (a, b) => a.produto_id === b.produto_id && a.obs === b.obs && [...a.opcoes].sort().join() === [...b.opcoes].sort().join();

// numero = produto; linha = item da sacola que a pessoa quer mudar
export function Produto({ numero, linha }) {
  const { loja, sacola, mudarSacola, ir } = usePagina();
  const p = loja.produtos.find((x) => x.id === Number(numero)), antes = linha !== undefined ? sacola[Number(linha)] : null, volta = antes ? 'conferir' : '';
  const [opcoes, mudarOpcoes] = useState(antes?.opcoes || []), [obs, mudarObs] = useState(antes?.obs || ''), [qtd, mudarQtd] = useState(antes?.qtd || 1);
  if (!p) return html`<div class="tela"><${Topo} titulo="Produto" volta="" /><div class="vazio"><p>Este produto acabou ou saiu do cardápio.</p><button type="button" class="botao" onClick=${() => ir('')}>Ver o cardápio</button></div></div>`;
  const lista = opcoesDe(loja, p), extra = lista.reduce((s, o) => s + (opcoes.includes(o.id) ? o.preco : 0), 0);
  const colocar = () => {
    const nova = { produto_id: p.id, qtd, opcoes: opcoes.filter((o) => lista.some((x) => x.id === o)), obs: obs.trim() };
    const resto = antes ? sacola.filter((x) => x !== antes) : sacola, igual = resto.find((x) => iguais(x, nova));
    // Item igual só aumenta a quantidade. Ao mudar um item, ele continua no mesmo lugar da lista
    mudarSacola(igual ? resto.map((x) => (x === igual ? { ...x, qtd: Math.min(50, x.qtd + qtd) } : x)) : antes ? sacola.map((x) => (x === antes ? nova : x)) : [...sacola, nova]);
    ir(volta);
  };
  return html`<div class="tela"><${Topo} titulo=${p.nome} volta=${volta} />
    <div class="tela-meio coluna" style="gap:1rem"><div class=${'loja-foto-grande' + (p.foto ? '' : ' sem')}><${Foto} produto=${p} /></div>
      <div><div class="total">${reais(p.preco)}</div>${p.descricao && html`<p class="suave">${p.descricao}</p>`}</div>
      ${lista.length > 0 && html`<div class="cartao" role="group" aria-label="Quer mudar algo?"><h2 style="margin-bottom:.4rem">Quer mudar algo?</h2>${lista.map((o) => html`<label key=${o.id} class="loja-opcao"><input type="checkbox" checked=${opcoes.includes(o.id)} onChange=${(e) => mudarOpcoes(e.target.checked ? [...opcoes, o.id] : opcoes.filter((x) => x !== o.id))} /><span class="cresce">${o.nome}</span><span class="suave valor">${o.preco ? '+ ' + reais(o.preco) : ''}</span></label>`)}</div>`}
      <label class="campo">Algum recado?<input value=${obs} maxlength="80" placeholder="Exemplo: carne bem passada" autocomplete="off" onInput=${(e) => mudarObs(e.target.value)} /></label></div>
    <div class="tela-pe linha"><${Quantidade} valor=${qtd} nome=${p.nome} max=${50} mudar=${(n) => mudarQtd(Math.max(1, n))} /><button type="button" class="botao grande cresce loja-total" onClick=${colocar}><span>${antes ? 'Pronto' : 'Colocar'}</span><span class="valor">${reais((p.preco + extra) * qtd)}</span></button></div></div>`;
}
