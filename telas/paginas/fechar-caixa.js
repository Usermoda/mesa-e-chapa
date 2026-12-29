// =====================================================================
// ABRIR E FECHAR O CAIXA, retirar e colocar dinheiro na gaveta
// Com o "fechamento às cegas" ligado, o atendente conta a gaveta sem ver
// quanto deveria ter. O servidor manda esses valores vazios (null).
// =====================================================================
import { html, useLayoutEffect, useEffect, useRef, useState, temTeclado, novaChave, api, useDados, reais, centavos, dataHora, hora, recado, Acao, Campo, CampoDinheiro, Janela, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { AbrirCaixa, comErro, Erro } from '/paginas/receber.js';
import { ConfigurarImpressoraAqui } from '/paginas/impressao-celular.js';

const diferenca = (d) => (d === 0 ? 'Está certo!' : d < 0 ? `Faltam ${reais(-d)}` : `Sobram ${reais(d)}`);
const Linha = ({ nome, valor, forte }) => html`<div class=${'fc-linha' + (forte ? ' forte' : '')}><span>${nome}</span><span class="valor">${reais(valor)}</span></div>`;
// Faixa que diz se o dinheiro bate: verde quando está certo, amarela quando falta ou sobra
const Resultado = ({ d, ...resto }) => html`<p class=${'fc-diferenca' + (d === 0 ? '' : ' errada')} ...${resto}><${Icone} nome=${d === 0 ? 'certo' : 'alerta'} />${diferenca(d)}</p>`;

// Tela grande: dinheiro do dia à esquerda e fechamento à direita. Celular: o fechamento fica embaixo, sempre à vista.
const ESTILO = `
.fc { height: 100%; display: grid; grid-template-columns: minmax(0, 1fr) clamp(19rem, 34vw, 27rem); }
.fc > .tela { min-height: 0; } .fc-fechar { background: #FFF; border-left: 1px solid var(--fio); } .fc-fechar .campo input { font-size: 2rem; font-weight: 750; min-height: 4rem; }
.fc-blocos { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr)); gap: .9rem; align-items: start; }
.fc-linha { display: flex; justify-content: space-between; align-items: baseline; gap: .8rem; padding: .5rem 0; border-bottom: 1px solid var(--fio); overflow-wrap: anywhere; } .fc-linha:last-child { border-bottom: 0; } .fc-linha.forte { font-size: 1.25rem; }
.fc-diferenca { display: flex; align-items: center; justify-content: center; gap: .6rem; padding: .7rem 1rem; border-radius: var(--raio); background: var(--cor-clara); color: var(--cor-escura); font-size: 1.35rem; font-weight: 750; } .fc-diferenca.errada { background: var(--amarelo-claro); color: var(--texto); }
.fc-centro { min-height: 100%; display: grid; align-content: center; justify-items: center; gap: 1rem; } .fc-centro > * { width: 100%; max-width: 32rem; }
@media (max-height: 620px) { .fc-fechar .campo input { font-size: 1.6rem; min-height: 3.2rem; } }
@media (max-width: 760px) { .fc { display: flex; flex-direction: column; } .fc > .tela { height: auto; } .fc-dia { flex: 1 1 0; } .fc-fechar { flex: 0 1 auto; border-left: 0; border-top: 1px solid var(--fio); box-shadow: 0 -6px 18px rgba(16, 32, 24, .06); } .fc-fechar .tela-topo, .fc-fechar small { display: none; }
  .fc-fechar .tela-meio { padding: .7rem .9rem .2rem; } .fc-fechar .tela-pe { border-top: 0; padding-top: .5rem; } .fc-fechar .campo input { font-size: 1.5rem; min-height: 3.2rem; } .fc-diferenca { font-size: 1.1rem; padding: .5rem .8rem; } .fc-acoes { width: 100%; } .fc-acoes { flex-wrap: nowrap; } .fc-acoes .botao { flex: 1 1 0; min-width: 0; padding: .4rem .5rem; } .letra-enorme .fc-acoes .icone, .letra-enorme .fc-dia h1 + p { display: none; } }`;

export function FecharCaixa() {
  const { dados: c, erro, recarregar } = useDados('/caixa');
  const [contado, mudarContado] = useState('');
  const [janela, abrir] = useState('');           // 'retirada' | 'reforco' | 'fechar'
  const [resultado, mudarResultado] = useState(null); // caixa que acabou de ser fechado
  useLayoutEffect(() => { if (c && temTeclado()) document.querySelector('.fc-fechar input')?.focus(); }, [!!c]);
  const valor = centavos(contado), cego = c?.na_gaveta === null;

  // Caixa recém-fechado, carregando ou fechado: um cartão só, no meio da tela
  let cartao;
  if (resultado) cartao = html`<section class="cartao coluna"><h1>Caixa fechado</h1>
      <div><${Linha} nome="Você contou" valor=${resultado.contado} />${resultado.esperado != null && html`<${Linha} nome="Deveria ter" valor=${resultado.esperado} />`}</div>
      ${resultado.esperado != null && html`<${Resultado} d=${resultado.contado - resultado.esperado} role="status" />`}
      <button type="button" class="botao grande largo" onClick=${() => mudarResultado(null)}>Pronto</button></section>`;
  else if (c === undefined) cartao = html`<${Espera} erro=${erro} />`;
  else if (c === null) cartao = html`<section class="cartao coluna"><h1>O caixa está fechado</h1><${AbrirCaixa} aoAbrir=${async () => { await recarregar(); recado('Caixa aberto.'); }} /></section><${ConfigurarImpressoraAqui} />`;
  if (cartao) return html`<div class="tela"><style>${ESTILO}</style><div class="tela-meio" style="padding-top:1.2rem"><div class="fc-centro">${cartao}</div></div></div>`;

  return html`<div class="fc"><style>${ESTILO}</style>
    <section class="tela fc-dia" aria-label="Dinheiro do dia">
      <div class="tela-topo"><div><h1>Caixa aberto</h1><p class="suave">Desde ${dataHora(c.aberto_em)}, por ${c.quem_abriu}</p></div>
        <div class="linha quebra fc-acoes" style="gap:.5rem"><button type="button" class="botao claro" data-tecla="Alt+R" onClick=${() => abrir('retirada')}><${Icone} nome="subir" t="1.15" />Retirar dinheiro</button><button type="button" class="botao claro" data-tecla="Alt+C" onClick=${() => abrir('reforco')}><${Icone} nome="descer" t="1.15" />Colocar dinheiro</button></div></div>
      <div class="tela-meio coluna"><div class="fc-blocos">
        <section class="cartao"><h2>Recebido neste caixa</h2>
          ${c.formas.map((f) => html`<${Linha} key=${f.nome} nome=${f.nome} valor=${f.total} />`)}
          ${!c.formas.length && html`<p class="suave" style="padding:.5rem 0">${cego ? 'Nada em Pix ou cartão ainda.' : 'Nada recebido ainda.'}</p>`}
          ${!cego && html`<${Linha} nome="Total recebido" valor=${c.recebido} forte />`}</section>
        <section class="cartao"><h2>Dinheiro na gaveta</h2>
          <${Linha} nome="Começou com" valor=${c.valor_inicial} />
          ${!cego && html`<${Linha} nome="Entrou das vendas" valor=${c.dinheiro} />`}
          ${c.movimentos.map((m, i) => html`<div class="fc-linha" key=${i}><span class="cresce">${m.tipo === 'retirada' ? 'Retirada' : 'Reforço'} às ${hora(m.em)}<br /><span class="suave">${m.motivo}</span></span><span class="valor">${reais(m.tipo === 'retirada' ? -m.valor : m.valor)}</span></div>`)}
          ${cego ? html`<p class="suave" style="padding-top:.5rem">As vendas em dinheiro não aparecem aqui. A diferença aparece depois de fechar.</p>` : html`<${Linha} nome="Deve ter agora" valor=${c.na_gaveta} forte />`}</section></div>
        <${ConfigurarImpressoraAqui} /></div>
    </section>
    <section class="tela fc-fechar" aria-label="Fechar o caixa">
      <div class="tela-topo"><h2>Conte o dinheiro da gaveta</h2></div>
      <div class="tela-meio coluna">
        <${CampoDinheiro} nome="Quanto tem na gaveta?" ajuda="Some todas as notas e moedas. Se não tem nada, digite 0." valor=${contado} mudar=${mudarContado} onKeyDown=${(e) => { if (e.key === 'Enter' && valor !== null) { e.preventDefault(); abrir('fechar'); } }} />
        ${contado.trim() && valor === null ? html`<p class="aviso" role="alert">Digite só o valor. Exemplo: 350,00</p>` : !cego && valor !== null && html`<${Resultado} d=${valor - c.na_gaveta} aria-live="polite" />`}</div>
      <div class="tela-pe"><button type="button" class="botao grande largo" disabled=${valor === null} onClick=${() => abrir('fechar')}><${Icone} nome="cadeado" />Fechar o caixa</button></div>
    </section>
    ${(janela === 'retirada' || janela === 'reforco') && html`<${Movimento} tipo=${janela} fechar=${() => abrir('')} recarregar=${recarregar} />`}
    ${janela === 'fechar' && html`<${ConfirmarFechamento} valor=${valor} fechar=${() => abrir('')} aoFechar=${(r) => { mudarResultado(r); mudarContado(''); abrir(''); recarregar(); }} />`}</div>`;
}

// ---------- Retirada (sangria) e reforço ----------
function Movimento({ tipo, fechar, recarregar }) {
  const [texto, mudarTexto] = useState(''); const [motivo, mudarMotivo] = useState(''); const [erro, mudarErro] = useState('');
  const chave = useRef({}); // mesma chave enquanto o conteúdo for o mesmo: não grava duas vezes
  const valor = centavos(texto), tirar = tipo === 'retirada';
  const salvar = comErro(mudarErro, async () => {
    const conteudo = `${valor}|${motivo.trim()}`;
    if (chave.current.de !== conteudo) chave.current = { de: conteudo, valor: novaChave() };
    await api('/caixa/movimento', { chave: chave.current.valor, tipo, valor, motivo: motivo.trim() });
    recado(tirar ? 'Retirada gravada.' : 'Reforço gravado.'); fechar(); recarregar();
  });
  return html`<${Janela} titulo=${tirar ? 'Retirar dinheiro' : 'Colocar dinheiro'} fechar=${fechar} pe=${html`<${Erro} texto=${erro} />
      <${Acao} classe="grande largo" disabled=${!valor || !motivo.trim()} fazer=${salvar}>${tirar ? 'Retirar' : 'Colocar'} ${valor ? reais(valor) : ''}<//>`}>
    <${CampoDinheiro} nome=${tirar ? 'Quanto vai sair da gaveta?' : 'Quanto vai entrar na gaveta?'} valor=${texto} mudar=${mudarTexto} />
    <${Campo} nome="Qual o motivo?" ajuda=${tirar ? 'Exemplo: guardar no cofre, pagar o gás' : 'Exemplo: moedas para troco'} maxlength="100" autocomplete="off" valor=${motivo} mudar=${mudarMotivo} /><//>`;
}

// ---------- Última pergunta antes de fechar ----------
function ConfirmarFechamento({ valor, fechar, aoFechar }) {
  const { dados: contas, erro: erroContas } = useDados('/vendas/abertas');
  const { dados: entregas, erro: erroEntregas } = useDados('/entregas');
  const [erro, mudarErro] = useState('');
  const pedidos = entregas?.filter((v) => v.status === 'aberta').length;
  return html`<${Janela} titulo="Fechar o caixa?" fechar=${fechar} pe=${html`<${Erro} texto=${erro} />
      <${Acao} classe="grande largo" disabled=${!contas || !entregas} fazer=${comErro(mudarErro, async () => aoFechar(await api('/caixa/fechar', { contado: valor })))}>Fechar o caixa<//>
      <button type="button" class="botao claro largo" onClick=${fechar}>Voltar</button>`}>
    <div class="linha entre quebra forte"><span>Você contou</span><span class="total valor">${reais(valor)}</span></div>
    ${!contas || !entregas ? html`<${Espera} erro=${erroContas || erroEntregas} />` : (contas.length > 0 || pedidos > 0) && html`<div class="aviso"><p>Atenção: ainda há contas em aberto.</p>
      ${contas.length > 0 && html`<p>${contas.length === 1 ? '1 conta no Caixa' : `${contas.length} contas no Caixa`}</p>`}${pedidos > 0 && html`<p>${pedidos === 1 ? '1 pedido em Entregas' : `${pedidos} pedidos em Entregas`}</p>`}
      <p style="font-weight:400">Para receber depois, será preciso abrir o caixa de novo.</p></div>`}
    <p>Depois de fechar, não dá para mudar o valor contado.</p><//>`;
}
