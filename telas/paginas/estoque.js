// =====================================================================
// ESTOQUE: quanto tem de cada produto, o que está acabando e a história
// =====================================================================
import { html, useRef, useState, novaChave, useDados, api, recado, dataHora, semAcento, Acao, Campo, Janela, Espera } from '/base.js';

const ESTILO = `.est-lista { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr)); gap: .9rem; }
.est-item { border: 2px solid transparent; justify-content: space-between; } .est-item.baixo { border-color: var(--laranja); }
.est-numero { font-size: 2.6rem; font-weight: 700; line-height: 1; } .est-item .botao { flex: 1 1 8rem; }
.est-caixa summary { cursor: pointer; min-height: 3rem; display: flex; align-items: center; font-weight: 700; font-size: 1.1rem; } .est-caixa summary::before { content: '+'; width: 1.6rem; flex: none; font-size: 1.5rem; } .est-caixa[open] > summary::before { content: '−'; }
.est-linha { border-bottom: 1px solid #D5DBD8; padding: .6rem 0; overflow-wrap: anywhere; }`;

const numero = (t) => { if (!/^\d{1,7}$/.test(t.trim())) throw new Error('Digite só números inteiros, sem vírgula.'); return Number(t); };

// Cada movimento vira uma frase
function frase(m) {
  const n = Math.abs(m.qtd), um = n === 1;
  return { entrada: `${um ? 'Chegou' : 'Chegaram'} ${n} de ${m.produto}`, perda: `${um ? 'Perdeu-se' : 'Perderam-se'} ${n} de ${m.produto}`, contagem: `Contagem de ${m.produto}: antes ${m.saldo - m.qtd}, agora ${m.saldo}`,
    venda: `${um ? 'Vendeu-se' : 'Venderam-se'} ${n} de ${m.produto}`, devolucao: `${um ? 'Voltou' : 'Voltaram'} ${n} de ${m.produto}, venda cancelada` }[m.tipo];
}

export function Estoque() {
  const { dados, erro, recarregar } = useDados('/estoque');
  const [janela, abrir] = useState(null); // { acao, produto }
  const [busca, buscar] = useState('');
  if (!dados) return html`<${Espera} erro=${erro} />`;
  const controlados = dados.produtos.filter((p) => p.controla_estoque), baixos = controlados.filter((p) => p.baixo), outros = controlados.filter((p) => !p.baixo);
  const semControle = dados.produtos.filter((p) => !p.controla_estoque && semAcento(p.nome).includes(semAcento(busca))).sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
  const cartao = (p) => html`<div key=${p.id} class=${'cartao coluna est-item' + (p.baixo ? ' baixo' : '')}>
    <div class="linha entre quebra"><div class="cresce" style="flex-basis:9rem"><h3 style="overflow-wrap:anywhere">${p.nome}</h3><div class="suave">${p.categoria}</div></div><div style="text-align:right"><div class="est-numero valor">${p.estoque}</div>${!!p.baixo && html`<span class="etiqueta amarela">${p.estoque <= 0 ? 'Acabou' : 'Está acabando'}</span>`}</div></div>
    <div class="linha quebra" style="gap:.5rem"><button type="button" class="botao" style="flex-basis:100%" aria-label=${'Chegou mercadoria: ' + p.nome} onClick=${() => abrir({ acao: 'entrada', produto: p })}>Chegou mercadoria</button>
      ${[['perda', 'Perdi ou estragou'], ['contagem', 'Contei tudo'], ['aviso', `Avisa em ${p.estoque_minimo}: mudar`]].map(([acao, texto]) => html`<button type="button" class="botao claro" aria-label=${`${texto}: ${p.nome}`} onClick=${() => abrir({ acao, produto: p })}>${texto}</button>`)}</div></div>`;

  return html`<style>${ESTILO}</style><div class="coluna" style="gap:1.2rem"><h1>Estoque</h1>
    ${!controlados.length && html`<p class="cartao">Nenhum produto com controle ainda. Escolha abaixo quais você quer contar. Funciona bem para bebidas e doces prontos.</p>`}
    ${baixos.length > 0 && html`<section class="coluna"><h2>Está acabando (${baixos.length})</h2><div class="est-lista">${baixos.map(cartao)}</div></section>`}
    ${outros.length > 0 && html`<section class="coluna"><h2>Tem o suficiente</h2><div class="est-lista">${outros.map(cartao)}</div></section>`}
    <details class="cartao est-caixa" open=${!controlados.length}><summary>Começar a controlar outro produto</summary><div class="coluna">
      <${Campo} nome="Procurar produto" type="search" valor=${busca} mudar=${buscar} />
      <div>${semControle.map((p) => html`<div key=${p.id} class="linha quebra est-linha"><div class="cresce" style="flex-basis:9rem"><div class="forte">${p.nome}</div><div class="suave">${p.categoria}</div></div><button type="button" class="botao claro" aria-label=${'Controlar ' + p.nome} onClick=${() => abrir({ acao: 'ligar', produto: p })}>Controlar</button></div>`)}
      ${!semControle.length && html`<p class="suave">Nenhum produto encontrado.</p>`}</div></div></details>
    <details class="cartao est-caixa"><summary>O que aconteceu com o estoque</summary><div>
      ${dados.movimentos.map((m) => html`<div key=${m.id} class="est-linha"><div class="forte">${frase(m)}</div><div class="suave">${dataHora(m.em)}${m.quem && `, por ${m.quem}`}${m.motivo && `. ${m.motivo}`}.${m.tipo !== 'contagem' && ` Ficou com ${m.saldo}.`}</div></div>`)}
      ${!dados.movimentos.length ? html`<p class="suave">Nada aconteceu ainda.</p>` : dados.movimentos.length === 100 && html`<p class="suave" style="padding-top:.6rem">Aqui aparecem os 100 últimos.</p>`}</div></details>
    ${janela && html`<${Mexer} key=${janela.acao + janela.produto.id} ...${janela} recarregar=${recarregar} fechar=${() => abrir(null)} />`}</div>`;
}

const TITULO = { entrada: 'Chegou mercadoria', perda: 'Perdi ou estragou', contagem: 'Contei tudo', aviso: 'Aviso de estoque baixo', ligar: 'Controlar o estoque' };
const PERGUNTA = { entrada: 'Quantos chegaram?', perda: 'Quantos perdeu?', contagem: 'Quantos você contou?', ligar: 'Quantos você tem agora?' };

function Mexer({ acao, produto: p, recarregar, fechar }) {
  const [qtd, mudarQtd] = useState(''), [motivo, mudarMotivo] = useState(''), [minimo, mudarMinimo] = useState(String(p.estoque_minimo)), [erro, porErro] = useState('');
  const tentar = async (fazer, aviso = 'Salvo') => { porErro(''); try { await fazer(); await recarregar(); recado(aviso); fechar(); } catch (e) { porErro(e.message); } };
  const chave = useRef({}); // mesma chave enquanto o conteúdo for o mesmo: não lança duas vezes
  const lancar = (tipo) => {
    const conteudo = `${qtd}|${motivo}`;
    if (chave.current.de !== conteudo) chave.current = { de: conteudo, valor: novaChave() };
    return api('/estoque/' + p.id, { chave: chave.current.valor, tipo, qtd: numero(qtd), motivo });
  };
  const salvar = () => tentar(async () => {
    if (acao === 'perda' && !motivo.trim()) throw new Error('Diga o motivo. Exemplo: venceu, caiu, estragou.');
    if (acao === 'ligar') numero(qtd); // confere antes de ligar o controle
    if (acao === 'aviso' || acao === 'ligar') await api('/cadastro/produtos/' + p.id, { controla_estoque: true, estoque_minimo: numero(minimo) });
    if (acao !== 'aviso') await lancar(acao === 'ligar' ? 'contagem' : acao);
  });
  return html`<${Janela} titulo=${TITULO[acao]} fechar=${fechar}>
    <p><b>${p.nome}</b>${acao !== 'ligar' && html`: hoje o programa mostra <b>${p.estoque}</b>.`}</p>
    ${acao === 'contagem' && html`<p class="suave">Digite quantos existem de verdade. O número da tela passa a ser este.</p>`}
    ${acao !== 'aviso' && html`<${Campo} nome=${PERGUNTA[acao]} inputmode="numeric" autocomplete="off" maxlength="7" valor=${qtd} mudar=${mudarQtd} />`}
    ${(acao === 'aviso' || acao === 'ligar') && html`<${Campo} nome="Avisar quando chegar em" ajuda="Com esta quantidade ou menos, o produto aparece no topo." inputmode="numeric" maxlength="7" valor=${minimo} mudar=${mudarMinimo} />`}
    ${(acao === 'entrada' || acao === 'perda') && html`<${Campo} nome=${acao === 'perda' ? 'O que aconteceu?' : 'Observação (se quiser)'} ajuda=${acao === 'perda' ? 'Exemplo: venceu, caiu, estragou.' : 'Exemplo: compra no atacado.'} maxlength="120" valor=${motivo} mudar=${mudarMotivo} />`}
    ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
    <${Acao} classe="grande largo" fazer=${salvar}>Salvar<//>
    ${acao === 'aviso' && html`<${Acao} classe="perigo largo" fazer=${() => tentar(() => api('/cadastro/produtos/' + p.id, { controla_estoque: false }), 'Controle desligado')}>Parar de controlar este produto<//>`}<//>`;
}
