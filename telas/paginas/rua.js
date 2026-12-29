// =====================================================================
// ACHAR O BAIRRO PELA RUA: usado no endereço do cliente e no do restaurante
// Procura no mapa das cidades baixadas (GET /api/rua). Aceita abreviação, pedaço do nome e letra trocada.
//   <AcharBairro rua="ipiranga" numero="100"
//      eEste=${(o) => ...}          esta opção é o bairro que já está no campo?
//      escolher=${(o, sozinho) => ...} />   sozinho = true: não há dúvida, o programa mesmo preencheu.
//                                           o = null: não dá para saber, o que foi preenchido sozinho não vale mais
// o = { rua, bairro, cidade, rotulo: 'Centro, Canoas', id, taxa }. id = null: o bairro ainda não está cadastrado
// =====================================================================
import { html, useState, useEffect, useApp, useDados, pode, reais } from '/base.js';
import { Icone } from '/icones.js';

// Distância para mostrar, em linha reta: "3,2 km", "cerca de 3,2 km" (só achamos o bairro) ou o motivo de não ter
export const distanciaDe = (e) => (!e.por_km ? '' : e.km === null ? 'endereço fora do mapa, taxa do bairro' : `${e.precisao === 'bairro' ? 'cerca de ' : ''}${String(e.km).replace('.', ',')} km`);

const ESTILO = `
.rua-opcoes { grid-column: 1 / -1; display: flex; flex-direction: column; gap: .4rem; } .rua-opcoes > div { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr)); gap: .45rem; }
.rua-opcoes button { font: inherit; color: inherit; text-align: left; cursor: pointer; background: #FFF; border: 1.5px solid var(--campo); border-radius: 12px; padding: .45rem .8rem; min-height: 3rem; line-height: 1.25; overflow-wrap: anywhere; } .rua-opcoes button:hover { border-color: var(--cor); }
.rua-opcoes small { display: block; color: var(--suave); font-size: .92rem; }`;

export function AcharBairro({ rua, numero = '', soAqui = false, semTaxa = false, eEste, escolher }) {
  const { eu } = useApp(), agora = rua.trim().length > 1 ? `/rua?rua=${encodeURIComponent(rua.trim())}&numero=${encodeURIComponent(numero.trim())}${soAqui ? '&daqui=1' : ''}` : '';
  const [rota, procurar] = useState(''); // espera a pessoa parar de digitar
  useEffect(() => { const r = setTimeout(() => procurar(agora), 300); return () => clearTimeout(r); }, [agora]);
  const { dados } = useDados(rota || null), achou = rota === agora && dados;
  useEffect(() => { if (!achou) escolher(null, true); else if (dados.certo) escolher(dados.opcoes[0], true); }, [agora, achou && JSON.stringify(dados)]);
  if (achou && dados.semMapa) return pode(eu, 'gestor') ? html`<style>${ESTILO}</style><p class="rua-opcoes suave">Para o bairro vir sozinho, baixe o mapa da cidade em Ajustes, Mapa das entregas.</p>` : null;
  if (!achou || !dados.opcoes.length) return null;
  const este = dados.opcoes.find(eEste);
  if (este) return html`<style>${ESTILO}</style><div class="rua-opcoes linha suave" role="status" style="flex-direction:row"><${Icone} nome="lugar" t="1.1" /><span>No mapa: ${este.rua}, ${este.rotulo}</span></div>`;
  return html`<style>${ESTILO}</style><div class="rua-opcoes" role="group" aria-label="Bairros desta rua"><span class="forte">${dados.certo ? 'Pelo mapa, o bairro é este:' : 'Em qual bairro? Toque para preencher.'}</span>
    <div>${dados.opcoes.map((o) => html`<button key=${o.cidade + o.bairro + o.rua} type="button" onClick=${() => escolher(o, false)}><b>${o.rotulo}</b><small>${o.rua}${semTaxa ? '' : o.id ? `, taxa ${reais(o.taxa)}` : ', bairro ainda sem taxa'}</small></button>`)}</div></div>`;
}

// Bairro que cobra por quilometragem: mostra a taxa do endereço que está sendo digitado
export function TaxaPorKm({ bairro, rua, numero }) {
  const agora = rua.trim() && numero.trim() ? `/taxa?bairro=${bairro.id}&rua=${encodeURIComponent(rua.trim())}&numero=${encodeURIComponent(numero.trim())}` : '';
  const [rota, medir] = useState(''); // espera a pessoa parar de digitar
  useEffect(() => { const r = setTimeout(() => medir(agora), 300); return () => clearTimeout(r); }, [agora]);
  const { dados } = useDados(rota || null);
  if (!agora) return html`<p class="suave">Este bairro cobra pela distância. Escreva a rua e o número para ver a taxa.</p>`;
  return html`<p class="forte" role="status">${rota === agora && dados ? `Taxa de entrega: ${reais(dados.taxa)} (${distanciaDe(dados)})` : 'Medindo a distância...'}</p>`;
}
