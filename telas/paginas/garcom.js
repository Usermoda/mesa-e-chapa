// =====================================================================
// GARÇOM: mesas > mesa ocupada > cardápio > conferir > enviado
// O passo fica no endereço (#mesas/4/cardapio). Assim o botão "voltar"
// do celular volta um passo em vez de fechar o aplicativo.
// Para o garçom é a tela inteira. Para o caixa, fica dentro do menu.
// =====================================================================
import { html, useState, useEffect, useRef, useApp, useDados, api, novaChave, reais, recado, Acao, Campo, Janela, Confirmar, Espera } from '/base.js';
import { useCarrinho, EscolherItens, ConferirItens } from '/paginas/cardapio.js';

const ESTILO = html`<style>
  .garcom-tela { display: flex; flex-direction: column; gap: 1rem; }
  .garcom-tela.inteira { min-height: 100dvh; gap: 0; }
  .garcom-topo { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .6rem; }
  .inteira .garcom-topo { background: #FFF; padding: .9rem; border-bottom: 1px solid #D5DBD8; }
  .garcom-meio { flex: 1; width: 100%; max-width: 60rem; margin: 0 auto; }
  .garcom-meio.larga { max-width: none; }
  .inteira .garcom-meio { padding: .9rem; }
  .garcom-pe { position: sticky; bottom: 0; z-index: 6; background: #FFF; padding: .8rem .9rem; border-top: 1px solid #D5DBD8; display: flex; justify-content: center; }
  .garcom-pe > * { flex: 1; max-width: 40rem; min-width: 0; }
  .garcom-mesas { display: grid; grid-template-columns: repeat(auto-fill, minmax(5.5rem, 1fr)); gap: .6rem; }
  .garcom-mesa { font: inherit; cursor: pointer; min-height: 7rem; padding: .4rem .2rem; border-radius: var(--raio); border: 2px solid var(--linha); background: #FFF; color: var(--texto); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .2rem; line-height: 1.1; touch-action: manipulation; }
  .garcom-mesa b { font-size: 2.2rem; line-height: 1; } .garcom-mesa span { font-size: .9rem; }
  .garcom-mesa.ocupada { background: var(--amarelo); border-color: var(--amarelo); }
  .garcom-mesa.conta { background: var(--azul); border-color: var(--azul); color: #FFF; }
  @media (min-width: 700px) { .garcom-mesas { grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr)); } .garcom-tela:not(.inteira) :is(.garcom-pe, .garcom-enviado) { border-radius: var(--raio); } }
  @media (max-width: 420px) { .garcom-topo h1 { font-size: 1.4rem; } }
  @media (max-height: 700px) { .garcom-pe.solto { position: static; } } /* tela baixa: não cobre os itens */
  .garcom-enviado { flex: 1; min-height: 70dvh; background: var(--cor); color: var(--sobre-cor); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1.2rem; text-align: center; padding: 2rem 1rem; }
  .garcom-enviado h1 { font-size: 2.1rem; } .garcom-enviado .aviso { color: var(--texto); }
</style>`;

// Lê o endereço: "#mesas/4/conferir" vira { mesa: 4, passo: 'conferir' }
function lerPasso() {
  const [tela, mesa, passo] = location.hash.slice(1).split('/');
  if (tela !== 'mesas' || !/^\d{1,3}$/.test(mesa || '')) return { mesa: null, passo: 'mesas' };
  return { mesa: Number(mesa), passo: ['cardapio', 'conferir', 'enviado'].includes(passo) ? passo : 'mesa' };
}

export function Garcom() {
  const { eu, config, ir, sair } = useApp();
  const [{ mesa, passo }, mudarPasso] = useState(lerPasso);
  const [recadoCozinha, mudarRecado] = useState('');
  const [erroEnvio, mudarErro] = useState('');
  const [saindo, mudarSaindo] = useState(null); // para onde a pessoa quer ir, enquanto perguntamos se pode apagar o pedido
  const carrinho = useCarrinho();
  const mesas = useDados('/mesas'), cardapio = useDados('/cardapio'), impressoes = useDados('/impressoes');

  // Valores do momento, para usar no aviso de saída logo abaixo
  const agora = useRef({}); Object.assign(agora.current, { mesa, passo, temItens: carrinho.quantidade > 0 });

  // Toda mudança de tela passa por aqui: botão Voltar, "voltar" do celular e menu do caixa.
  // Com itens escolhidos, a pessoa fica onde está até responder se quer apagar o pedido.
  useEffect(() => {
    const mudou = () => {
      const a = agora.current, novo = lerPasso();
      if (novo.mesa === a.mesa && novo.passo === a.passo && location.hash.startsWith('#mesas')) return; // já está aqui
      const noPedido = novo.mesa === a.mesa && ['cardapio', 'conferir'].includes(novo.passo);
      if (!noPedido && (a.enviando || (a.temItens && !a.podeSair))) {
        const destino = location.hash.slice(1);
        history.pushState(null, '', `#mesas/${a.mesa}/${a.passo}`); // volta o endereço sem trocar de tela
        if (a.enviando) recado('Enviando o pedido. Espere um pouco.'); else mudarSaindo(destino);
        return;
      }
      a.podeSair = false;
      if (novo.mesa !== a.mesa) { mudarRecado(''); mudarErro(''); }
      mudarPasso(novo); window.scrollTo(0, 0);
    };
    // O navegador avisa "popstate" antes de "hashchange": assim perguntamos antes de o menu principal trocar a tela
    window.addEventListener('popstate', mudou); window.addEventListener('hashchange', mudou);
    return () => { window.removeEventListener('popstate', mudou); window.removeEventListener('hashchange', mudou); };
  }, []);

  // A chave identifica o envio. Repetir o MESMO pedido usa a mesma chave e o servidor não duplica.
  const envio = useRef({});
  async function enviar() {
    const pedido = { itens: carrinho.paraEnviar(), recado: recadoCozinha.trim() };
    const conteudo = JSON.stringify([mesa, pedido]);
    if (envio.current.conteudo !== conteudo) envio.current = { conteudo, chave: novaChave() };
    mudarErro(''); agora.current.enviando = true;
    try { await api(`/mesas/${mesa}/pedido`, { chave: envio.current.chave, ...pedido }); }
    catch (e) { mudarErro(e.message); return; } finally { agora.current.enviando = false; }
    envio.current = {}; agora.current.podeSair = true;
    carrinho.limpar(); mudarRecado('');
    location.replace(`#mesas/${mesa}/enviado`); // "voltar" não reabre o pedido que já foi
  }

  const inteira = eu.papel === 'garcom', nome = `${config.palavra_mesa} ${mesa}`;
  const ocupada = mesas.dados?.some((m) => m.mesa === mesa && m.venda_id);
  const problema = impressoes.dados?.erros > 0 && html`<p class="aviso erro" role="alert">A impressora da cozinha pode estar com problema. Avise o caixa e confira se a cozinha recebeu os pedidos.</p>`;
  const topo = (titulo, voltar) => html`<header class="garcom-topo">${voltar && html`<button type="button" class="botao claro" onClick=${() => ir(voltar)}>Voltar</button>`}<h1>${titulo}</h1></header>`;
  const passoReal = passo === 'conferir' && !carrinho.quantidade ? 'cardapio' : passo; // tirou tudo: volta ao cardápio
  let corpo;

  if (config.usa_mesas !== '1') {
    corpo = html`<header class="garcom-topo"><h1>${config.nome_restaurante}</h1>${inteira && html`<${Acao} classe="claro" fazer=${sair}>Sair<//>`}</header>
      <main class="garcom-meio"><p class="cartao centro">O atendimento nas mesas está desligado. Fale com o gestor.</p></main>`;

  } else if (passoReal === 'mesas') {
    corpo = html`<header class="garcom-topo"><div><h1>Qual ${config.palavra_mesa.toLowerCase()}?</h1>${inteira && html`<p class="suave">Garçom: ${eu.nome}</p>`}</div>
        ${inteira && html`<${Acao} classe="claro" fazer=${sair}>Sair<//>`}</header>
      <main class="garcom-meio larga coluna">${problema}
        ${mesas.dados ? html`<${Mesas} mesas=${mesas.dados} escolher=${(m) => ir(`mesas/${m.mesa}${m.venda_id ? '' : '/cardapio'}`)} />` : html`<${Espera} erro=${mesas.erro} />`}</main>`;

  } else if (passoReal === 'mesa') {
    corpo = html`${topo(nome, 'mesas')}<main class="garcom-meio coluna">${problema}<${MesaOcupada} key=${mesa} mesa=${mesa} nome=${nome} mesas=${mesas.dados || []} /></main>`;

  } else if (passoReal === 'enviado') {
    corpo = html`<main class="garcom-enviado">
      <svg width="110" height="110" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="60" cy="60" r="54" /><path d="M36 62 L53 79 L85 44" /></svg>
      <div role="status"><h1>Pedido enviado!</h1><p style="font-size:1.2rem">${nome}</p></div>${problema}
      <button type="button" class="botao claro grande" style="width:min(100%,24rem)" onClick=${() => ir('mesas')}>Voltar para o começo</button></main>`;

  } else if (!cardapio.dados) {
    corpo = html`${topo(nome, 'mesas')}<main class="garcom-meio"><${Espera} erro=${cardapio.erro} /></main>`;

  } else if (passoReal === 'cardapio') {
    const n = carrinho.quantidade;
    corpo = html`${topo(nome, ocupada ? `mesas/${mesa}` : 'mesas')}
      <main class="garcom-meio larga"><${EscolherItens} cardapio=${cardapio.dados} carrinho=${carrinho} /></main>
      <footer class="garcom-pe"><button type="button" class="botao grande largo" disabled=${!n} onClick=${() => ir(`mesas/${mesa}/conferir`)}>${n ? `Conferir pedido (${n} ${n === 1 ? 'item' : 'itens'})` : 'Escolha os itens'}</button></footer>`;

  } else {
    corpo = html`${topo(nome, `mesas/${mesa}/cardapio`)}
      <main class="garcom-meio coluna"><h2>O pedido está certo?</h2>
        <${ConferirItens} cardapio=${cardapio.dados} carrinho=${carrinho} />
        <${Campo} nome="Recado para a cozinha" valor=${recadoCozinha} mudar=${mudarRecado} maxlength="200" placeholder="Escreva aqui, se precisar" autocomplete="off" /></main>
      <footer class="garcom-pe solto"><div class="coluna">
        ${erroEnvio && html`<p class="aviso erro" role="alert">${erroEnvio} O pedido continua aqui.</p>`}
        <div class="linha entre total"><span>Total</span><span class="valor">${reais(carrinho.total)}</span></div>
        <${Acao} classe="grande largo" fazer=${enviar}>${erroEnvio ? 'Enviar de novo' : 'Enviar para a cozinha'}<//></div></footer>`;
  }

  return html`<div class=${'garcom-tela' + (inteira ? ' inteira' : '')}>${ESTILO}${corpo}
    ${saindo !== null && html`<${Confirmar} titulo="Sair do pedido?" texto="Se você sair agora, os itens escolhidos serão apagados. Para continuar o pedido, toque em Fechar." botao="Apagar e sair" fechar=${() => mudarSaindo(null)}
      fazer=${async () => { agora.current.podeSair = true; carrinho.limpar(); ir(saindo); }} />`}</div>`;
}

// ---------- Quadro com todas as mesas ----------
function Mesas({ mesas, escolher }) {
  const { config } = useApp();
  const [numero, mudar] = useState('');
  const lista = mesas.filter((m) => String(m.mesa).startsWith(numero.trim()));
  return html`<div class="coluna">
    ${mesas.length > 30 && html`<${Campo} nome="Procurar pelo número" inputmode="numeric" maxlength="3" autocomplete="off" valor=${numero} mudar=${mudar} />`}
    ${!lista.length && html`<p class="cartao centro">Não existe ${config.palavra_mesa.toLowerCase()} ${numero}.</p>`}
    <div class="garcom-mesas">${lista.map((m) => html`<button key=${m.mesa} type="button" class=${'garcom-mesa' + (m.quer_conta ? ' conta' : m.venda_id ? ' ocupada' : '')} onClick=${() => escolher(m)}>
      <b>${m.mesa}</b> <span class="forte">${m.quer_conta ? 'Quer a conta' : m.venda_id ? 'Ocupada' : 'Livre'}</span> ${m.venda_id && html`<span>${reais(m.total)}</span>`}</button>`)}</div></div>`;
}

// ---------- Mesa com conta aberta: o que já foi pedido e o que fazer ----------
function MesaOcupada({ mesa, nome, mesas }) {
  const { ir } = useApp();
  const { dados: conta, erro } = useDados(`/mesas/${mesa}`);
  const [trocando, mudarTrocando] = useState(false);
  const pedir = html`<button type="button" class="botao grande largo" onClick=${() => ir(`mesas/${mesa}/cardapio`)}>${conta ? 'Fazer mais um pedido' : 'Fazer um pedido'}</button>`;
  if (conta === undefined) return html`<${Espera} erro=${erro} />`;
  if (!conta) return html`<p class="cartao centro">Livre. Não há conta aberta aqui.</p>${pedir}`;

  return html`<div class="cartao centro" style="padding:1.2rem 1rem"><div class="suave">${conta.pago > 0 ? 'Falta pagar' : 'A conta está em'}</div>
      <div class="valor forte" style="font-size:2.3rem">${reais(conta.falta)}</div>
      ${conta.servico > 0 && html`<div class="suave">Já com ${reais(conta.servico)} de serviço</div>`}${conta.desconto > 0 && html`<div class="suave">Desconto de ${reais(conta.desconto)}</div>`}
      ${conta.pago > 0 && html`<div class="suave">Já pagou ${reais(conta.pago)}</div>`}
      ${conta.quer_conta ? html`<span class="etiqueta azul">A conta já foi pedida</span>` : ''}</div>
    ${pedir}
    <${Acao} classe="claro grande largo" fazer=${async () => { await api(`/mesas/${mesa}/conta`, {}); recado(`${nome}: conta pedida no caixa.`); ir('mesas'); }}>${conta.quer_conta ? 'Pedir a conta de novo' : 'Pedir a conta no caixa'}<//>
    <section class="cartao coluna"><h2>Já pedido</h2>${conta.itens.map((i) => html`<div key=${i.id} class="linha entre" style="align-items:flex-start">
      <div class="cresce" style="overflow-wrap:anywhere"><span style=${i.cancelado_em ? 'text-decoration:line-through' : 'font-weight:700'}>${i.qtd} x ${i.nome}</span>${i.detalhes && html`<div class="suave">${i.detalhes}</div>`}${i.cancelado_em && html`<div class="suave">Cancelado</div>`}</div>
      ${!i.cancelado_em && html`<span class="valor">${reais(i.preco * i.qtd)}</span>`}</div>`)}</section>
    <button type="button" class="botao claro largo" onClick=${() => mudarTrocando(true)}>Trocar ou juntar</button>
    ${trocando && html`<${Trocar} mesa=${mesa} nome=${nome} mesas=${mesas} fechar=${() => mudarTrocando(false)} />`}`;
}

// ---------- Levar a conta para outra mesa. Se a outra já tem conta, junta as duas ----------
function Trocar({ mesa, nome, mesas, fechar }) {
  const { config, ir } = useApp();
  const [para, mudarPara] = useState(null);
  const [erro, mudarErro] = useState(''); // mostramos aqui dentro porque a janela cobre o recado de baixo
  const destino = mesas.find((m) => m.mesa === para), outra = `${config.palavra_mesa} ${para}`;
  const trocar = async () => {
    mudarErro('');
    try { await api(`/mesas/${mesa}/trocar`, { para }); } catch (e) { mudarErro(e.message); return; }
    recado(`Pronto. A conta está em: ${outra}.`); fechar(); ir(`mesas/${para}`);
  };
  if (!destino) return html`<${Janela} key="lista" titulo=${`${nome}: levar para onde?`} fechar=${fechar}><${Mesas} mesas=${mesas.filter((m) => m.mesa !== mesa)} escolher=${(m) => mudarPara(m.mesa)} /><//>`;
  return html`<${Janela} key="certeza" titulo=${destino.venda_id ? 'Juntar as contas?' : 'Trocar de lugar?'} fechar=${fechar}>
    <p>${destino.venda_id ? `${outra} já tem conta. As duas contas vão virar uma só, em ${outra}. Não dá para separar depois.` : `A conta sai de ${nome} e vai para ${outra}.`}</p>
    ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
    <${Acao} classe="grande largo" fazer=${trocar}>${destino.venda_id ? 'Juntar as contas' : 'Trocar'}<//>
    <button type="button" class="botao claro largo" onClick=${() => { mudarErro(''); mudarPara(null); }}>Escolher outro número</button><//>`;
}
