// =====================================================================
// COZINHA: o painel com tudo que está para fazer. Cada pedido é um cartão e um botão só:
//   Fazer (Começar)  ->  Fazendo (Pronto)  ->  Pronto (Já levaram)
// Entram os pedidos do balcão, das mesas, do delivery, do cardápio online e dos aplicativos.
// Pode ficar aberto numa TV, num tablet ou num celular, com um usuário do tipo Cozinha.
// =====================================================================
import { html, useState, useEffect, api, useDados, useApp, recado, Acao, Confirmar, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { useCampainha } from '/campainha.js';

// [etapa, nome, botão, próxima etapa, o que escrever quando está vazia]
const COLUNAS = [
  ['fazer', 'Fazer', 'Começar', 'fazendo', 'Os pedidos aparecem aqui sozinhos, com um som.'],
  ['fazendo', 'Fazendo', 'Pronto', 'pronto', 'Toque em Começar no pedido que for fazer.'],
  ['pronto', 'Pronto', 'Já levaram', 'levado', 'O que já pode ser levado aparece aqui.'],
];
const ANTERIOR = { fazendo: 'fazer', pronto: 'fazendo' };
const DEMORANDO = 15, ATRASADO = 30; // minutos: o tempo fica amarelo, depois vermelho

// Fundo escuro: a tela costuma ficar longe, na parede. Só as colunas rolam.
const ESTILO = `
.cz { height: 100%; min-height: 0; background: #101713; color: #FFF; display: flex; flex-direction: column; }
.cz-topo { flex: none; display: flex; align-items: center; gap: .6rem .9rem; flex-wrap: wrap; padding: .8rem 1rem .7rem; } .cz-topo h1 { font-size: 1.6rem; margin-right: auto; }
.cz .cz-simples { background: none; color: #FFF; border-color: #5D6E65; } .cz .cz-simples:hover:not(:disabled) { background: #26332D; border-color: #8FA097; }
.cz-mudo { flex: none; margin: 0 1rem .6rem; }
.cz-colunas { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-template-rows: minmax(0, 1fr); gap: .7rem; padding: 0 1rem 1rem; }
.cz-coluna { min-height: 0; min-width: 0; display: flex; flex-direction: column; background: #1A2520; border-radius: 16px; }
.cz-coluna > h2 { flex: none; display: flex; justify-content: space-between; padding: .7rem .9rem; font-size: 1.35rem; } .cz-coluna > h2 span { color: var(--amarelo); }
.cz-lista { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 .55rem .7rem; display: flex; flex-direction: column; gap: .65rem; scrollbar-color: #5D6E65 transparent; }
.cz-nada { margin: auto; padding: 1.2rem; text-align: center; color: #A9B8B0; }
.cz-pedido { flex: none; background: #FFF; color: var(--texto); border-radius: 14px; border-top: 7px solid #8FA097; padding: .7rem .8rem .8rem; display: flex; flex-direction: column; gap: .5rem; overflow-wrap: anywhere; }
.cz-pedido.demorando { border-top-color: var(--amarelo); } .cz-pedido.atrasado, .cz-pedido.cancelado { border-top-color: var(--vermelho); }
.cz-nome { display: flex; justify-content: space-between; align-items: flex-start; gap: .6rem; } .cz-nome h3 { font-size: 1.4rem; line-height: 1.15; }
.cz-tempo { flex: none; font-weight: 750; border-radius: 99px; padding: .15rem .65rem; background: #E3E9E6; } .demorando .cz-tempo { background: var(--amarelo); } .atrasado .cz-tempo { background: var(--vermelho); color: #FFF; }
.cz-item { font-size: 1.22rem; line-height: 1.25; font-weight: 650; } .cz-item.fora > span { text-decoration: line-through; color: var(--suave); } .cz-item b { font-size: 1.3rem; }
.cz-obs { display: block; background: var(--amarelo); border-radius: 8px; padding: .2rem .55rem; margin-top: .25rem; font-size: 1.08rem; font-weight: 700; }
.cz-aviso { background: var(--vermelho); color: #FFF; border-radius: 8px; padding: .3rem .6rem; font-weight: 750; }
.cz-botoes { display: flex; gap: .5rem; } .cz-botoes .botao { min-height: 3.4rem; font-size: 1.2rem; } .cz-botoes .botao:first-child { flex: 1; } .cz-botoes .cz-voltar { flex: none; width: 3.4rem; padding: 0; }
.cz-abas { display: none; }
@media (max-width: 760px) {
  .cz-topo { padding: .6rem .8rem; } .cz-topo h1 { font-size: 1.35rem; }
  .cz-abas { display: flex; width: 100%; background: #26332D; } .cz-abas button { flex: 1; justify-content: center; padding: .3rem .2rem; color: #C5D1CA; min-height: 3rem; }
  .cz-colunas { grid-template-columns: minmax(0, 1fr); padding: 0; } .cz-coluna { display: none; border-radius: 0; background: none; } .cz-coluna.vendo { display: flex; } .cz-coluna > h2 { display: none; } .cz-lista { padding: .2rem .8rem 1rem; }
}`;

// O som pode ser desligado só neste aparelho
const CHAVE = 'som-cozinha';
const lerSom = () => { try { return localStorage.getItem(CHAVE) !== '0'; } catch { return true; } };

const tempo = (minutos) => (minutos < 60 ? `${minutos} min` : `${Math.floor(minutos / 60)} h ${String(minutos % 60).padStart(2, '0')}`);

export function Cozinha() {
  const { eu, sair, config } = useApp(), soCozinha = eu.papel === 'cozinha'; // sem o menu ao lado: o Sair fica aqui
  const { dados, erro, recarregar } = useDados('/cozinha');
  const [som, mudarSom] = useState(lerSom), [aba, mudarAba] = useState('fazer'), [limpando, limpar] = useState(null);
  // O tempo de cada cartão vem do servidor, porque o relógio do tablet pode estar errado
  useEffect(() => { const r = setInterval(recarregar, 20_000); return () => clearInterval(r); }, [recarregar]);
  const paraFazer = (dados || []).filter((p) => p.etapa === 'fazer' && !p.cancelado), cancelados = (dados || []).filter((p) => p.cancelado);
  const mudo = useCampainha([], [...paraFazer.map((p) => p.id), ...cancelados.map((p) => -p.id)], som); // toca uma vez para cada pedido novo e para cada cancelado
  const trocarSom = () => { try { localStorage.setItem(CHAVE, som ? '0' : '1'); } catch { /* sem espaço: vale até fechar */ } mudarSom(!som); };
  const andar = async (p, para) => { try { await api('/cozinha/' + p.id, { de: p.etapa, para }); } finally { await recarregar(); } };

  const da = (etapa) => (dados || []).filter((p) => p.etapa === etapa);
  return html`<main class="cz"><style>${ESTILO}</style>
    <div class="cz-topo"><h1>Cozinha${soCozinha && config.nome_loja && html`<small style="font-size:.95rem;font-weight:500;opacity:.8"> ${config.nome_loja}</small>`}</h1>
      <button type="button" class="botao cz-simples" aria-pressed=${som} onClick=${trocarSom}><${Icone} nome="som" t="1.1" />${som ? 'Som ligado' : 'Som desligado'}</button>
      ${dados?.length > 0 && html`<button type="button" class="botao cz-simples" onClick=${() => limpar(dados.map((p) => p.id))}>Limpar</button>`}
      ${soCozinha && html`<${Acao} classe="cz-simples" fazer=${sair}><${Icone} nome="sair" t="1.1" />Sair<//>`}
      <div class="abas cz-abas" role="group" aria-label="Etapa">${COLUNAS.map(([etapa, nome]) => html`<button key=${etapa} type="button" aria-pressed=${aba === etapa} onClick=${() => mudarAba(etapa)}>${nome}<span class="bolha">${da(etapa).length}</span></button>`)}</div></div>
    ${som && mudo && html`<p class="aviso cz-mudo" style="color:var(--texto)">O som está bloqueado neste aparelho. Toque em qualquer lugar para ligar.</p>`}
    ${dados && erro && html`<p class="aviso erro cz-mudo" role="alert">${erro}</p>`}
    ${!dados ? html`<${Espera} erro=${erro} />` : html`<div class="cz-colunas">${COLUNAS.map(([etapa, nome, botao, proxima, vazia]) => html`<section key=${etapa} class=${'cz-coluna' + (aba === etapa ? ' vendo' : '')} aria-label=${nome}><h2>${nome}<span>${da(etapa).length}</span></h2>
      <div class="cz-lista">${da(etapa).length === 0 && html`<p class="cz-nada">${vazia}</p>`}${da(etapa).map((p) => html`<${Cartao} key=${p.id} p=${p} botao=${botao} avancar=${() => andar(p, proxima)} voltar=${ANTERIOR[etapa] && (() => andar(p, ANTERIOR[etapa]))} entendi=${() => andar(p, 'levado')} />`)}</div></section>`)}</div>`}
    ${limpando && html`<${Confirmar} titulo="Limpar o painel?" texto=${`${limpando.length === 1 ? 'O pedido que está na tela sai' : `Os ${limpando.length} pedidos que estão na tela saem`} do painel da cozinha. As contas não mudam.`} botao="Limpar o painel" fechar=${() => limpar(null)}
      fazer=${async () => { try { await api('/cozinha/limpar', { ids: limpando }); await recarregar(); } catch (e) { recado(e.message, true); } }} />`}
  </main>`;
}

function Cartao({ p, botao, avancar, voltar, entendi }) {
  const minutos = Math.floor(p.segundos / 60), ritmo = p.cancelado ? 'cancelado' : p.etapa === 'pronto' ? '' : minutos >= ATRASADO ? 'atrasado' : minutos >= DEMORANDO ? 'demorando' : '';
  return html`<article class=${'cz-pedido ' + ritmo} aria-label=${p.titulo}>
    <div class="cz-nome"><h3>${p.titulo}</h3><span class="cz-tempo" title=${`Pedido às ${p.hora}`}>${tempo(minutos)}</span></div>
    ${(p.canal || p.cliente) && html`<div class="suave">${[p.canal, p.cliente].filter(Boolean).join(' - ')}</div>`}
    ${p.cancelado && html`<div class="cz-aviso" role="alert">Cancelado: não fazer</div>`}
    ${p.itens.map((i) => html`<div key=${i.id} class=${'cz-item' + (i.cancelado ? ' fora' : '')}><span><b>${i.qtd}x</b> ${i.nome}</span>${i.cancelado ? !p.cancelado && html` <span class="etiqueta vermelha" style="text-decoration:none;color:#FFF">Cancelado</span>` : i.detalhes && html`<span class="cz-obs">${i.detalhes}</span>`}</div>`)}
    ${p.recado && !p.cancelado && html`<div class="cz-obs">Recado: ${p.recado}</div>`}
    <div class="cz-botoes">${p.cancelado ? html`<${Acao} classe="perigo" fazer=${entendi}>Entendi<//>` : html`<${Acao} fazer=${avancar}>${botao}<//>
      ${voltar && html`<${Acao} classe="claro cz-voltar" aria-label="Voltar uma etapa" title="Voltar uma etapa" fazer=${voltar}><${Icone} nome="voltar" t="1.2" /><//>`}`}</div></article>`;
}
