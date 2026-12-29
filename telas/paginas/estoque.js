// =====================================================================
// ESTOQUE: quanto tem de cada produto, o que está acabando e a história
// =====================================================================
import { html, useRef, useState, novaChave, useDados, api, recado, dataHora, semAcento, Acao, Campo, Janela, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { Foto } from '/comida.js';

// Tela larga: uma linha por produto. Tela estreita: os botões descem para baixo do nome.
const ESTILO = `
.est-linha { display: grid; grid-template-columns: 3.2rem minmax(0, 1fr) auto auto; align-items: center; gap: .5rem 1rem; padding: .65rem 1rem; border-bottom: 1px solid var(--fio); overflow-wrap: anywhere; } .est-linha:last-child { border-bottom: 0; }
.est-numero { font-size: 1.7rem; font-weight: 780; line-height: 1; min-width: 3.2rem; text-align: right; }
.est-botoes { display: flex; gap: .4rem; } .est-botoes .botao { font-size: .92rem; padding: .3rem .75rem; min-height: 2.8rem; } .est-botoes .botao:last-child { min-width: 9.2rem; }
.est-historia { padding: .65rem 1rem; border-bottom: 1px solid var(--fio); overflow-wrap: anywhere; } .est-historia:last-child { border-bottom: 0; }
.est-filtros { flex: none; display: flex; flex-wrap: wrap; gap: .5rem; padding: 0 1.2rem .7rem; }
@media (max-width: 1180px) { .est-linha { grid-template-columns: 3.2rem minmax(0, 1fr) auto; } .est-botoes { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); } .est-botoes .botao, .est-botoes .botao:last-child { padding: .3rem .2rem; min-width: 0; } }
@media (max-width: 760px) { .est-filtros { padding: 0 .9rem .6rem; } .est-linha { padding: .7rem .8rem; } .est-filtros .procurar { flex-basis: 8rem; } .est-topo .abas { order: 2; width: 100%; } .est-topo .abas button { flex: 1; justify-content: center; } .est-botoes .botao { flex-direction: column; gap: .15rem; font-size: .82rem; } .letra-enorme .est-botoes { grid-template-columns: 1fr 1fr; } .letra-enorme .est-linha { grid-template-columns: minmax(0, 1fr) auto; } .letra-enorme .est-linha .foto-caixa { display: none; } }`;

const numero = (t) => { if (!/^\d{1,7}$/.test(t.trim())) throw new Error('Digite só números inteiros, sem vírgula.'); return Number(t); };

// Cada movimento vira uma frase
function frase(m) {
  const n = Math.abs(m.qtd), um = n === 1;
  return { entrada: `${um ? 'Chegou' : 'Chegaram'} ${n} de ${m.produto}`, perda: `${um ? 'Perdeu-se' : 'Perderam-se'} ${n} de ${m.produto}`, contagem: `Contagem de ${m.produto}: antes ${m.saldo - m.qtd}, agora ${m.saldo}`,
    venda: `${um ? 'Vendeu-se' : 'Venderam-se'} ${n} de ${m.produto}`, devolucao: `${um ? 'Voltou' : 'Voltaram'} ${n} de ${m.produto}, venda cancelada` }[m.tipo];
}

export function Estoque() {
  const { dados, erro, recarregar } = useDados('/estoque');
  const { dados: cardapio } = useDados('/cardapio'); // só para saber quais produtos têm foto
  const [aba, mudarAba] = useState('produtos');      // 'produtos' | 'historico'
  const [janela, abrir] = useState(null);            // { acao, produto }, ou { acao: 'escolher' }
  const [busca, buscar] = useState('');
  const [soAcabando, filtrar] = useState(false);
  if (!dados) return html`<div class="tela"><div class="tela-topo"><h1>Estoque</h1></div><div class="tela-meio"><${Espera} erro=${erro} /></div></div>`;
  const fotos = new Map(cardapio?.produtos.map((p) => [p.id, p.foto]));
  const produtos = dados.produtos.map((p) => ({ ...p, foto: fotos.get(p.id) }));
  const controlados = produtos.filter((p) => p.controla_estoque), baixos = controlados.filter((p) => p.baixo); // o servidor já manda os que estão acabando primeiro
  const lista = (soAcabando ? baixos : controlados).filter((p) => semAcento(p.nome).includes(semAcento(busca.trim())));
  const acoes = (p) => [['entrada', 'entrada', 'Chegou', 'Chegou mercadoria'], ['perda', 'perda', 'Perdi', 'Perdi ou estragou'], ['contagem', 'contagem', 'Contei', 'Contei tudo'], ['aviso', 'alerta', `Avisa em ${p.estoque_minimo}`, `Avisa em ${p.estoque_minimo}, mudar`]];

  const tabela = html`<div class="cartao" style="padding:0">${lista.map((p) => html`<div key=${p.id} class="est-linha" role="group" aria-label=${p.nome}>
      <div class="foto-caixa"><${Foto} produto=${p} categoria=${p.categoria} /></div>
      <div><div class="forte">${p.nome}</div><div class="linha quebra suave" style="font-size:.92rem;gap:.2rem .6rem">${p.categoria}${!!p.baixo && html`<span class=${'etiqueta ' + (p.estoque <= 0 ? 'vermelha' : 'amarela')} style=${p.estoque <= 0 ? '' : 'color:var(--texto)'}>${p.estoque <= 0 ? 'Acabou' : 'Está acabando'}</span>`}</div></div>
      <div class="est-numero valor">${p.estoque}</div>
      <div class="est-botoes">${acoes(p).map(([acao, icone, curto, nome]) => html`<button key=${acao} type="button" class="botao claro" aria-label=${`${nome}: ${p.nome}`} onClick=${() => abrir({ acao, produto: p })}><${Icone} nome=${icone} t="1.1" />${curto}</button>`)}</div></div>`)}</div>`;

  let meio;
  if (aba === 'historico') meio = !dados.movimentos.length ? html`<div class="vazio"><${Icone} nome="relogio" t="3" /><p>Nada aconteceu ainda.</p></div>`
    : html`<div class="cartao" style="padding:0">${dados.movimentos.map((m) => html`<div key=${m.id} class="est-historia"><div class="forte">${frase(m)}</div><div class="suave">${dataHora(m.em)}${m.quem && `, por ${m.quem}`}${m.motivo && `. ${m.motivo}`}.${m.tipo !== 'contagem' && ` Ficou com ${m.saldo}.`}</div></div>`)}</div>
      ${dados.movimentos.length === 100 && html`<p class="suave" style="padding-top:.6rem">Aqui aparecem os 100 últimos.</p>`}`;
  else if (!controlados.length) meio = html`<div class="vazio"><${Icone} nome="estoque" t="3" /><p>Nenhum produto com controle ainda.<br />Funciona bem para bebidas e doces prontos.</p></div>`;
  else if (!lista.length) meio = html`<div class="vazio"><${Icone} nome=${busca.trim() ? 'busca' : 'certo'} t="3" /><p>${busca.trim() ? 'Nenhum produto encontrado.' : 'Nada está acabando.'}</p></div>`;
  else meio = tabela;

  return html`<div class="tela"><style>${ESTILO}</style>
    <div class="tela-topo est-topo"><h1>Estoque</h1>
      <div class="abas" role="group" aria-label="O que mostrar"><button type="button" aria-pressed=${aba === 'produtos'} onClick=${() => mudarAba('produtos')}>Produtos</button><button type="button" aria-pressed=${aba === 'historico'} onClick=${() => mudarAba('historico')}>Histórico</button></div>
      <button type="button" class="botao" data-tecla="Alt+N" onClick=${() => abrir({ acao: 'escolher' })}><${Icone} nome="mais" t="1.15" />Controlar outro</button></div>
    ${aba === 'produtos' && controlados.length > 0 && html`<div class="est-filtros">
      <div class="campo procurar"><${Icone} nome="busca" /><input type="search" aria-label="Procurar no estoque" placeholder="Procurar produto" autocomplete="off" value=${busca} onInput=${(e) => buscar(e.target.value)} /></div>
      <button type="button" class="escolha" aria-pressed=${soAcabando} onClick=${() => filtrar(!soAcabando)}>Acabando (${baixos.length})</button></div>`}
    <div class="tela-meio">${meio}</div>
    ${janela?.acao === 'escolher' ? html`<${Escolher} produtos=${produtos.filter((p) => !p.controla_estoque)} escolher=${(produto) => abrir({ acao: 'ligar', produto })} fechar=${() => abrir(null)} />`
      : janela && html`<${Mexer} key=${janela.acao + janela.produto.id} ...${janela} recarregar=${recarregar} fechar=${() => abrir(null)} />`}</div>`;
}

// ---------- Escolher qual produto passa a ter o estoque contado ----------
function Escolher({ produtos, escolher, fechar }) {
  const [busca, buscar] = useState('');
  const lista = produtos.filter((p) => semAcento(p.nome).includes(semAcento(busca.trim()))).sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
  return html`<${Janela} titulo="Qual produto você quer contar?" fechar=${fechar}>
    <div class="campo procurar" style="flex:none"><${Icone} nome="busca" /><input type="search" aria-label="Procurar produto" placeholder="Procurar produto" autocomplete="off" value=${busca} onInput=${(e) => buscar(e.target.value)} /></div>
    <div>${lista.map((p) => html`<div key=${p.id} class="linha" style="padding:.5rem 0;border-bottom:1px solid var(--fio)"><div class="foto-caixa"><${Foto} produto=${p} categoria=${p.categoria} /></div>
      <div class="cresce" style="overflow-wrap:anywhere"><div class="forte">${p.nome}</div><div class="suave" style="font-size:.92rem">${p.categoria}</div></div><button type="button" class="botao claro" aria-label=${'Controlar ' + p.nome} onClick=${() => escolher(p)}>Controlar</button></div>`)}
      ${!lista.length && html`<p class="suave">Nenhum produto encontrado.</p>`}</div><//>`;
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
  return html`<${Janela} titulo=${TITULO[acao]} fechar=${fechar} pe=${html`${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
      <${Acao} classe="grande largo" fazer=${salvar}>Salvar<//>
      ${acao === 'aviso' && html`<${Acao} classe="perigo largo" fazer=${() => tentar(() => api('/cadastro/produtos/' + p.id, { controla_estoque: false }), 'Controle desligado')}>Parar de controlar este produto<//>`}`}>
    <p><b>${p.nome}</b>${acao !== 'ligar' && html`: hoje o programa mostra <b>${p.estoque}</b>.`}</p>
    ${acao === 'contagem' && html`<p class="suave">Digite quantos existem de verdade. O número da tela passa a ser este.</p>`}
    ${acao !== 'aviso' && html`<${Campo} nome=${PERGUNTA[acao]} inputmode="numeric" autocomplete="off" maxlength="7" valor=${qtd} mudar=${mudarQtd} />`}
    ${(acao === 'aviso' || acao === 'ligar') && html`<${Campo} nome="Avisar quando chegar em" ajuda="Com esta quantidade ou menos, o produto aparece no topo." inputmode="numeric" maxlength="7" valor=${minimo} mudar=${mudarMinimo} />`}
    ${(acao === 'entrada' || acao === 'perda') && html`<${Campo} nome=${acao === 'perda' ? 'O que aconteceu?' : 'Observação (se quiser)'} ajuda=${acao === 'perda' ? 'Exemplo: venceu, caiu, estragou.' : 'Exemplo: compra no atacado.'} maxlength="120" valor=${motivo} mudar=${mudarMotivo} />`}<//>`;
}
