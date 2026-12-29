// =====================================================================
// QUAL LOJA? Para o dono que tem mais de uma: indica a mais perto que está aberta e entrega no endereço.
// Quem decide se entrega é cada loja, com o mapa e os bairros dela. A pessoa sempre pode escolher outra.
// =====================================================================
import { html, useState, useEffect, reais, Acao, Campo, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { procurarLojas, ondeEstou, guardarOnde, abrirLoja } from '/publico/lugar.js';
import { ondeEsta } from '/celular.js';

const quilometros = (km) => `${km.toLocaleString('pt-BR')} km`;
const estado = (l) => (l.fora ? 'Sem resposta agora' : l.pausado ? 'Pausada por enquanto' : l.aberto ? 'Aberta' : l.abre ? `Fechada, abre ${l.abre}` : 'Fechada');
const entrega = (l) => (l.entrega === false ? 'Não entrega neste endereço' : l.entrega ? `Entrega ${reais(l.taxa)}`.replaceAll(' ', '\u00a0') : '');

export function Lojas({ r, voltar }) {
  const { rede } = r, cidades = [...new Set(rede.lojas.map((l) => l.cidade).filter(Boolean))].sort();
  const [onde, mudarOnde] = useState(() => ondeEstou(rede)), [lojas, mudarLojas] = useState(null), [erro, porErro] = useState('');
  const [rua, mudarRua] = useState(onde?.rua || ''), [numero, mudarNumero] = useState(onde?.numero || ''), [cidade, mudarCidade] = useState(onde?.cidade || cidades[0] || ''), [digitar, mudarDigitar] = useState(false);
  const procurar = async (novo) => { porErro(''); const l = await procurarLojas(rede, novo); mudarOnde(novo); mudarLojas(l); };
  useEffect(() => { procurar(onde); }, []);
  const peloCelular = async () => { try { const p = await ondeEsta(); mudarDigitar(false); await procurar(p); } catch (e) { porErro(e.message); mudarDigitar(true); } };
  const peloEndereco = async () => {
    if (!rua.trim() || !numero.trim()) return porErro('Escreva a rua e o número.');
    const novo = { rua: rua.trim(), numero: numero.trim(), cidade }; guardarOnde(rede, novo); await procurar(novo); mudarDigitar(false);
  };
  // Só indica quando sabemos onde a pessoa está e a loja pode atender
  const indicada = onde && lojas?.[0]?.aberto && lojas[0].entrega !== false && lojas[0].km !== null ? lojas[0] : null, outras = lojas?.filter((l) => l !== indicada) || [];
  const cartao = (l) => html`<button key=${l.casa} type="button" class=${'cartao lugar-abrir' + (l === indicada ? ' lugar-indicada' : '')} onClick=${() => abrirLoja(r, l, onde)}><span class="lugar-marca" style=${{ background: r.cor }}><${Icone} nome="loja" /></span>
    <span class="cresce"><b>${l.nome}</b>${l.endereco && html`<br /><span class="suave">${l.endereco}</span>`}<br />${[estado(l), l.km !== null && quilometros(l.km), entrega(l)].filter(Boolean).join(' · ')}</span><${Icone} nome="avancar" /></button>`;
  return html`<div class="loja" style=${{ '--cor': r.cor }}><div class="tela"><header class="tela-topo loja-topo"><button type="button" class="botao claro redondo" aria-label="Voltar" onClick=${voltar}><${Icone} nome="voltar" /></button><h1 class="cresce">${r.nome}</h1></header>
    <div class="tela-meio coluna" style="gap:1rem">
      ${onde?.rua && !digitar && html`<p class="suave linha" style="gap:.5rem"><${Icone} nome="lugar" t="1.1" /><span>Perto de ${onde.rua}, ${onde.numero}</span></p>`}
      ${digitar && html`<div class="cartao coluna"><div class="loja-rua"><${Campo} nome="Rua" autocomplete="address-line1" maxlength="120" valor=${rua} mudar=${(v) => { mudarRua(v); porErro(''); }} /><${Campo} nome="Número" autocomplete="off" maxlength="20" valor=${numero} mudar=${(v) => { mudarNumero(v); porErro(''); }} /></div>
        ${cidades.length > 1 && html`<label class="campo">Cidade<select value=${cidade} onChange=${(e) => mudarCidade(e.target.value)}>${cidades.map((c) => html`<option key=${c} value=${c}>${c}</option>`)}</select></label>`}
        <${Acao} classe="largo" fazer=${peloEndereco}>Ver a loja mais perto<//></div>`}
      ${!lojas && html`<${Espera} />`}
      ${indicada && html`<div class="coluna" style="gap:.6rem"><h2>${outras.some((l) => l.fora || (l.km !== null && l.km < indicada.km)) ? 'A mais perto que atende você' : 'Mais perto de você'}</h2>${cartao(indicada)}</div>`}
      ${outras.length > 0 && html`<div class="coluna" style="gap:.6rem"><h2>${indicada ? 'Outras lojas' : 'Escolha a loja'}</h2>${outras.map(cartao)}</div>`}</div>
    <div class="tela-pe coluna">${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}<${Acao} classe="grande largo" fazer=${peloCelular}><${Icone} nome="lugar" />Usar a minha localização<//>
      ${!digitar && html`<button type="button" class="botao claro largo" onClick=${() => mudarDigitar(true)}>${onde?.rua ? 'Mudar o endereço' : 'Digitar o meu endereço'}</button>`}</div></div></div>`;
}
