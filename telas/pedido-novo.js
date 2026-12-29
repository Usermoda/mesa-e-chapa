// =====================================================================
// PEDIDO NOVO: o aviso que aparece em qualquer tela do caixa
// Vale para o cardápio online, o iFood e a 99Food. O garçom e o motoboy não recebem.
//   - toca até alguém responder (veja campainha.js);
//   - fica embaixo, à esquerda, para não tampar o pedido que está sendo montado;
//   - não pega o cursor: quem está no meio de uma venda continua digitando, e Enter não aceita nada;
//   - com uma janela aberta, vira uma faixa pequena no topo, para não tampar o recebimento.
// Também avisa, do mesmo jeito, quando a comanda da cozinha não saiu na impressora.
// =====================================================================
import { html, useState, useEffect, useLayoutEffect, useRef, api, useDados, useApp, reais, recado, Acao, SimNao } from '/base.js';
import { Icone } from '/icones.js';
import { useCampainha, tocar } from '/campainha.js';
import { Recusar } from '/paginas/entregas.js';

const ESTILO = html`<style>
.pedido-novo { position: fixed; inset: auto auto .8rem 14rem; margin: 0; padding: 0; z-index: 60; width: min(24rem, calc(100vw - 1.6rem)); max-height: calc(100dvh - 1.6rem); overflow: hidden; display: flex; flex-direction: column; color: var(--texto); background: #FFF; border: 3px solid var(--amarelo); border-radius: 18px; box-shadow: 0 14px 44px rgba(0,0,0,.34); overflow-wrap: anywhere; line-height: 1.3; }
.pedido-novo > header { flex: none; display: flex; align-items: center; gap: .5rem; padding: .6rem .9rem; background: var(--amarelo); font-weight: 750; font-size: 1.15rem; } .pedido-novo > header .bolha { margin-left: auto; background: #FFF; }
.pedido-novo-meio { min-height: 0; overflow-y: auto; padding: .7rem .9rem; display: flex; flex-direction: column; gap: .45rem; }
.pedido-novo-pe { flex: none; display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; padding: .2rem .9rem .9rem; } .pedido-novo-pe .botao { min-height: 3rem; } .pedido-novo-pe .botao:first-child { grid-column: 1 / -1; min-height: 3.4rem; font-size: 1.15rem; } .pedido-novo-pe .botao:nth-child(2):last-child { grid-column: 1 / -1; }
.pedido-novo.erro { border-color: var(--vermelho); } .pedido-novo.erro > header { background: var(--vermelho); color: #FFF; }
.pedido-novo.faixa { inset: .4rem auto auto 50%; transform: translateX(-50%); width: max-content; max-width: calc(100vw - 1rem); border-width: 2px; border-radius: 99px; pointer-events: none; } .pedido-novo.faixa > header { padding: .3rem .9rem; font-size: .95rem; }
@media (max-width: 1180px) { .pedido-novo { left: 6.4rem; } }
@media (max-width: 760px) { .pedido-novo { inset: .5rem .5rem auto .5rem; width: auto; max-height: calc(100dvh - 5.5rem); } }</style>`;

// ---------- Este aparelho avisa? A escolha fica guardada nele ----------
const CHAVE = 'avisar-pedidos';
const avisaAqui = () => { try { return localStorage.getItem(CHAVE) !== '0'; } catch { return true; } };
const escolher = (sim) => { try { localStorage.setItem(CHAVE, sim ? '1' : '0'); } catch { /* sem espaço: continua avisando */ } window.dispatchEvent(new Event('avisar-pedidos')); };
export function useAvisaAqui() {
  const [sim, mudar] = useState(avisaAqui);
  useEffect(() => { const ver = () => mudar(avisaAqui()); window.addEventListener('avisar-pedidos', ver); return () => window.removeEventListener('avisar-pedidos', ver); }, []);
  return sim;
}
// Usado em Ajustes > Cardápio online e em Ajustes > Aplicativos
export function AvisoNesteAparelho() {
  const sim = useAvisaAqui();
  const testar = async () => { if (await tocar()) recado('Tocou. Se não ouviu, aumente o volume do aparelho.'); else recado('Este aparelho não deixou tocar. Confira se o som está ligado.', true); };
  return html`<${SimNao} nome="Avisar de pedido novo neste aparelho" ajuda="Mostra o aviso e toca o som aqui. Vale só para este computador ou celular." valor=${sim} mudar=${escolher} />
    <${Acao} classe="claro" fazer=${testar}><${Icone} nome="som" t="1.1" />Testar o som<//>`;
}

// Há alguma janela aberta na frente da tela?
function useJanelaAberta() {
  const ver = () => document.querySelectorAll('dialog[open]').length;
  const [quantas, mudar] = useState(ver);
  useEffect(() => { const o = new MutationObserver(() => mudar(ver())); o.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] }); return () => o.disconnect(); }, []);
  return quantas;
}

// Fica por cima de tudo, até de uma janela aberta, sem tirar o cursor de onde está
function PorCima({ classe = '', nome, vez, children }) {
  const caixa = useRef();
  useLayoutEffect(() => { const c = caixa.current; try { if (c.matches(':popover-open')) c.hidePopover(); c.showPopover(); } catch { /* navegador antigo: fica por cima só da tela */ } }, [vez]);
  return html`<section ref=${caixa} popover="manual" class=${'pedido-novo ' + classe} role="alert" aria-label=${nome}>${ESTILO}${children}</section>`;
}

export function PedidoNovo({ entregas, tela }) {
  const { config, ir } = useApp(), aqui = useAvisaAqui(), janelas = useJanelaAberta();
  const [depois, adiar] = useState({}), [recusando, recusar] = useState(null);
  const { dados: impressoes } = useDados('/impressoes/cozinha');
  const novos = (entregas || []).filter((v) => v.entrega_status === 'novo').sort((a, b) => a.id - b.id);
  const agora = novos.filter((v) => !depois[v.id]), falhas = impressoes || [];
  const mudo = useCampainha(agora.map((v) => v.id), falhas.map((i) => i.id), aqui && config.online_som === '1');
  // "Daqui a pouco": some e fica quieto por 1 minuto
  const esperar = (id) => { adiar((x) => ({ ...x, [id]: true })); setTimeout(() => adiar(({ [id]: _, ...x }) => x), 60_000); };

  if (recusando) return html`<${Recusar} v=${recusando} fechar=${() => recusar(null)} pronto=${async () => {}} />`;
  if (!aqui) return null;
  const v = agora[0], naTela = tela.split('/')[0] === 'entregas';
  if (janelas) { // no meio de um recebimento: só lembra
    const texto = v ? `Pedido novo, ${reais(v.total)}. Feche a janela para responder` : falhas.length ? 'Um pedido não saiu na impressora' : '';
    return texto && html`<${PorCima} key="faixa" vez=${janelas} classe=${'faixa' + (v ? '' : ' erro')} nome="Aviso"><header><${Icone} nome=${v ? 'sino' : 'impressora'} />${texto}</header><//>`;
  }
  if (v && !naTela) return html`<${UmPedido} key=${v.id} v=${v} mais=${agora.length - 1} mudo=${mudo} recusar=${() => recusar(v)} esperar=${() => esperar(v.id)} />`;
  if (falhas.length) return html`<${NaoSaiu} key=${'falha' + falhas[0].id} lista=${falhas} arrumar=${() => ir('ajustes/impressoras')} />`;
  return null;
}

function UmPedido({ v, mais, mudo, recusar, esperar }) {
  // O aviso pode aparecer bem embaixo do dedo: os botões só valem depois de 1 segundo
  const [pronto, liberar] = useState(false);
  useEffect(() => { const r = setTimeout(() => liberar(true), 1000); return () => clearTimeout(r); }, []);
  const itens = v.itens.filter((i) => !i.cancelado_em), retirada = v.tipo === 'retirada', nome = v.canal || 'Cardápio online';
  const aceitar = async () => { await api('/entregas/' + v.id, { para: 'cozinha' }); recado(`Pedido ${v.rotulo} aceito. A comanda foi para a cozinha.`); };
  return html`<${PorCima} nome="Pedido novo"><header><${Icone} nome="sino" />Pedido novo${mais > 0 && html`<span class="bolha">e mais ${mais}</span>`}</header>
    <div class="pedido-novo-meio" tabindex="-1">
      <div class="linha entre"><b>Pedido ${v.rotulo}</b><b class="valor">${reais(v.total)}</b></div>
      <div><span class="etiqueta amarela">${nome}${v.externo_numero ? `: pedido ${v.externo_numero}` : ''}</span></div>
      <div><b>${v.cliente?.nome || 'Cliente'}</b><br /><span class="suave">${retirada ? 'Vem buscar' : `Entregar: ${v.bairro || v.endereco}`}</span></div>
      <div>${itens.slice(0, 4).map((i) => html`<div key=${i.id}><b>${i.qtd}x</b> ${i.nome}</div>`)}${itens.length > 4 && html`<div class="suave">e mais ${itens.length - 4}</div>`}</div>
      ${v.recado && html`<div><b>Recado:</b> ${v.recado}</div>`}
      <div class="suave">${v.falta > 0 ? `Vai pagar: ${v.pagamento_previsto}` : 'Já está pago'}${v.canal ? `. Para recusar, use o aplicativo ${v.canal}.` : ''}</div>
      ${mudo && html`<p class="aviso erro">O som está bloqueado neste aparelho. Toque em qualquer lugar para ligar.</p>`}</div>
    <div class="pedido-novo-pe"><${Acao} disabled=${!pronto} fazer=${aceitar}>Aceitar pedido<//>
      ${!v.canal && html`<button type="button" class="botao perigo" disabled=${!pronto} onClick=${recusar}>Recusar</button>`}
      <button type="button" class="botao claro" onClick=${esperar}>Daqui a pouco</button></div><//>`;
}

// A comanda da cozinha não saiu. Sem este aviso, ninguém saberia do pedido que foi aceito sozinho.
function NaoSaiu({ lista, arrumar }) {
  const semImpressora = lista.some((i) => !i.impressora), todos = (acao) => async () => { for (const i of lista) await api(`/impressoes/${i.id}/${acao}`, {}); };
  return html`<${PorCima} classe="erro" nome="Não saiu na impressora"><header><${Icone} nome="impressora" />A cozinha não recebeu</header>
    <div class="pedido-novo-meio" tabindex="-1">${lista.slice(0, 3).map((i) => html`<div key=${i.id}><b>${i.titulo}</b><br /><span class="suave">${i.erro}</span></div>`)}${lista.length > 3 && html`<div class="suave">e mais ${lista.length - 3}</div>`}<p>Avise a cozinha agora.</p></div>
    <div class="pedido-novo-pe">${semImpressora ? html`<button type="button" class="botao" onClick=${arrumar}>Escolher a impressora</button>` : html`<${Acao} fazer=${todos('de-novo')}>Imprimir de novo<//>`}
      <${Acao} classe="claro" fazer=${todos('visto')}>Já avisei<//></div><//>`;
}
