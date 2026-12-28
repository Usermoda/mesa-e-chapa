// =====================================================================
// ABRIR E FECHAR O CAIXA, retirar e colocar dinheiro na gaveta
// Com o "fechamento às cegas" ligado, o atendente conta a gaveta sem ver
// quanto deveria ter. O servidor manda esses valores vazios (null).
// =====================================================================
import { html, useRef, useState, novaChave, api, useDados, reais, centavos, dataHora, hora, recado, Acao, Campo, CampoDinheiro, Janela, Espera } from '/base.js';
import { AbrirCaixa, comErro, Erro } from '/paginas/receber.js';
import { ConfigurarImpressoraAqui } from '/paginas/impressao-celular.js';

const diferenca = (d) => (d === 0 ? 'Está certo!' : d < 0 ? `Faltam ${reais(-d)}` : `Sobram ${reais(d)}`);
const Linha = ({ nome, valor, forte }) => html`<div class=${'linha entre' + (forte ? ' forte' : '')} style=${`padding:.5rem 0;${forte ? 'border-top:2px solid var(--linha);font-size:1.25rem' : ''}`}><span>${nome}</span><span class="valor">${reais(valor)}</span></div>`;

export function FecharCaixa() {
  const { dados: c, erro, recarregar } = useDados('/caixa');
  const [contado, mudarContado] = useState('');
  const [janela, abrir] = useState('');           // 'retirada' | 'reforco' | 'fechar'
  const [resultado, mudarResultado] = useState(null); // caixa que acabou de ser fechado
  const valor = centavos(contado), cego = c?.na_gaveta === null;

  let corpo;
  if (resultado) {
    const temEsperado = resultado.esperado != null, d = resultado.contado - resultado.esperado;
    corpo = html`<section class="cartao coluna" style="max-width:34rem;margin:0 auto;width:100%"><h1>Caixa fechado</h1>
      <${Linha} nome="Você contou" valor=${resultado.contado} />
      ${temEsperado && html`<${Linha} nome="Deveria ter" valor=${resultado.esperado} /><p class="total centro" role="status" style=${`padding:1rem;border-radius:var(--raio);background:${d === 0 ? '#D5EEE1' : '#FFE0AD'}`}>${diferenca(d)}</p>`}
      <button type="button" class="botao grande largo" onClick=${() => mudarResultado(null)}>Pronto</button></section>`;
  } else if (c === undefined) corpo = html`<${Espera} erro=${erro} />`;
  else if (c === null) corpo = html`<section class="cartao coluna" style="max-width:34rem;margin:0 auto;width:100%"><h1>O caixa está fechado</h1><${AbrirCaixa} aoAbrir=${async () => { await recarregar(); recado('Caixa aberto.'); }} /></section>`;
  else corpo = html`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,24rem),1fr));gap:1.2rem;align-items:start">
    <section class="cartao">
      <h1>Recebido neste caixa</h1><p class="suave">Aberto em ${dataHora(c.aberto_em)} por ${c.quem_abriu}</p>
      ${c.formas.map((f) => html`<${Linha} key=${f.nome} nome=${f.nome} valor=${f.total} />`)}
      ${!c.formas.length && html`<p style="padding:.5rem 0">${cego ? 'Nada em Pix ou cartão ainda.' : 'Nada recebido ainda.'}</p>`}
      ${!cego && html`<${Linha} nome="Total recebido" valor=${c.recebido} forte />`}
      <h2 style="margin-top:1.2rem">Dinheiro na gaveta</h2>
      <${Linha} nome="Começou com" valor=${c.valor_inicial} />
      ${!cego && html`<${Linha} nome="Entrou das vendas" valor=${c.dinheiro} />`}
      ${c.movimentos.map((m, i) => html`<div class="linha entre" key=${i} style="padding:.5rem 0"><span class="cresce" style="overflow-wrap:anywhere">${m.tipo === 'retirada' ? 'Retirada' : 'Reforço'} às ${hora(m.em)}<br /><span class="suave">${m.motivo}</span></span><span class="valor">${reais(m.tipo === 'retirada' ? -m.valor : m.valor)}</span></div>`)}
      ${cego ? html`<p class="suave">O valor das vendas em dinheiro não aparece aqui. Conte a gaveta com calma: a diferença aparece depois de fechar.</p>` : html`<${Linha} nome="Deve ter agora" valor=${c.na_gaveta} forte />`}
      <div class="linha quebra" style="margin-top:.8rem"><button type="button" class="botao claro cresce" style="flex-basis:10rem" onClick=${() => abrir('retirada')}>Retirar dinheiro</button><button type="button" class="botao claro cresce" style="flex-basis:10rem" onClick=${() => abrir('reforco')}>Colocar dinheiro</button></div>
    </section>
    <section class="cartao coluna">
      <h2>Conte o dinheiro da gaveta</h2>
      <${CampoDinheiro} nome="Quanto tem?" ajuda="Some todas as notas e moedas. Se não tem nada, digite 0." valor=${contado} mudar=${mudarContado} style="font-size:2rem;font-weight:700;min-height:4.4rem" />
      ${contado.trim() && valor === null ? html`<p class="aviso" role="alert">Digite só o valor. Exemplo: 350,00</p>`
        : !cego && valor !== null && html`<p class="total centro" aria-live="polite" style=${`padding:1rem;border-radius:var(--raio);background:${valor === c.na_gaveta ? '#D5EEE1' : '#FFE0AD'}`}>${diferenca(valor - c.na_gaveta)}</p>`}
      <button type="button" class="botao grande largo" disabled=${valor === null} onClick=${() => abrir('fechar')}>Fechar o caixa</button>
    </section></div>`;

  return html`<div class="coluna">${corpo}<${ConfigurarImpressoraAqui} />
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
  return html`<${Janela} titulo=${tirar ? 'Retirar dinheiro' : 'Colocar dinheiro'} fechar=${fechar}>
    <${CampoDinheiro} nome=${tirar ? 'Quanto vai sair da gaveta?' : 'Quanto vai entrar na gaveta?'} valor=${texto} mudar=${mudarTexto} />
    <${Campo} nome="Qual o motivo?" ajuda=${tirar ? 'Exemplo: guardar no cofre, pagar o gás' : 'Exemplo: moedas para troco'} maxlength="100" autocomplete="off" valor=${motivo} mudar=${mudarMotivo} />
    <${Erro} texto=${erro} />
    <${Acao} classe="grande largo" disabled=${!valor || !motivo.trim()} fazer=${salvar}>${tirar ? 'Retirar' : 'Colocar'} ${valor ? reais(valor) : ''}<//><//>`;
}

// ---------- Última pergunta antes de fechar ----------
function ConfirmarFechamento({ valor, fechar, aoFechar }) {
  const { dados: contas, erro: erroContas } = useDados('/vendas/abertas');
  const { dados: entregas, erro: erroEntregas } = useDados('/entregas');
  const [erro, mudarErro] = useState('');
  const pedidos = entregas?.filter((v) => v.status === 'aberta').length;
  return html`<${Janela} titulo="Fechar o caixa?" fechar=${fechar}>
    <div class="linha entre quebra forte"><span>Você contou</span><span class="total valor">${reais(valor)}</span></div>
    ${!contas || !entregas ? html`<${Espera} erro=${erroContas || erroEntregas} />` : (contas.length > 0 || pedidos > 0) && html`<div class="aviso"><p>Atenção: ainda há contas em aberto.</p>
      ${contas.length > 0 && html`<p>${contas.length === 1 ? '1 conta no Caixa' : `${contas.length} contas no Caixa`}</p>`}${pedidos > 0 && html`<p>${pedidos === 1 ? '1 pedido em Entregas' : `${pedidos} pedidos em Entregas`}</p>`}
      <p style="font-weight:400">Para receber depois, será preciso abrir o caixa de novo.</p></div>`}
    <p>Depois de fechar, não dá para mudar o valor contado.</p>
    <${Erro} texto=${erro} />
    <${Acao} classe="grande largo" disabled=${!contas || !entregas} fazer=${comErro(mudarErro, async () => aoFechar(await api('/caixa/fechar', { contado: valor })))}>Fechar o caixa<//>
    <button type="button" class="botao claro largo" onClick=${fechar}>Voltar</button><//>`;
}
