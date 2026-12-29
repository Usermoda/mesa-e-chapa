// =====================================================================
// GARÇOM: mesas > mesa ocupada > cardápio > conferir > enviado
// O passo fica no endereço (#mesas/4/cardapio). Assim o botão "voltar"
// do celular volta um passo em vez de fechar o aplicativo.
// Para o garçom é a tela inteira. Para o caixa, fica dentro do menu.
// =====================================================================
import { html, useLayoutEffect, useState, useEffect, useRef, useApp, useDados, api, novaChave, reais, hora, recado, temTeclado, Acao, Campo, Confirmar, Espera, Janela } from '/base.js';
import { Icone } from '/icones.js';
import { TrocarOuJuntar, nomeMesa } from '/paginas/trocar-mesa.js';
import { useCarrinho, EscolherItens, ConferirItens } from '/paginas/cardapio.js';

// "garcom-dois" são duas colunas no computador: o conteúdo à esquerda e o painel branco à direita.
// No celular aparece uma coluna de cada vez.
const ESTILO = html`<style>
  .garcom-tela { height: 100%; min-height: 0; }
  .garcom-tela .tela-topo { justify-content: flex-start; } .garcom-tela .tela-topo h1, .garcom-tela .tela-topo h2 { overflow-wrap: anywhere; }
  .garcom-dois { height: 100%; display: grid; grid-template-columns: minmax(0, 1fr) clamp(20rem, 31vw, 26rem); grid-template-rows: minmax(0, 1fr); }
  .garcom-lista.cheia .tela-meio { overflow: hidden; padding-bottom: 0; }
  .garcom-painel { background: #FFF; border-left: 1px solid var(--fio); } .garcom-painel .tela-topo { border-bottom: 1px solid var(--fio); min-height: 4.2rem; }
  .garcom-painel .tela-pe { box-shadow: 0 -6px 18px rgba(16, 32, 24, .05); }
  .garcom-total { display: flex; justify-content: space-between; align-items: baseline; gap: .8rem; } .garcom-total .valor { font-size: 2.1rem; line-height: 1; font-weight: 780; letter-spacing: -.03em; }
  .garcom-botoes { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; } .garcom-botoes .botao { padding: .4rem .5rem; font-size: .95rem; }
  .garcom-pe { display: flex; flex-direction: column; gap: .6rem; }
  .garcom-pequena { display: none; }
  .garcom-item { display: flex; gap: .8rem; justify-content: space-between; padding: .7rem 0; border-bottom: 1px solid var(--fio); } .garcom-item:last-child { border-bottom: 0; } .garcom-hora { font-size: .95rem; color: var(--suave); padding-top: .7rem; }
  /* Quadro de mesas */
  .garcom-resumo { display: flex; flex-wrap: wrap; gap: .2rem 1rem; color: var(--suave); font-weight: 600; } .garcom-resumo span { display: inline-flex; align-items: center; gap: .4rem; }
  .garcom-resumo span::before { content: ''; width: .75rem; height: .75rem; border-radius: 4px; background: #FFF; border: 1.5px solid var(--campo); } .garcom-resumo .ocupada::before { background: var(--amarelo); border-color: var(--amarelo); } .garcom-resumo .conta::before { background: var(--azul); border-color: var(--azul); }
  .garcom-mesas { display: grid; grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr)); gap: .8rem; }
  .garcom-mesa { font: inherit; cursor: pointer; min-height: 7.4rem; padding: .8rem .9rem; border-radius: 14px; border: 1.5px solid var(--fio); background: #FFF; color: var(--texto); box-shadow: var(--sombra); display: flex; flex-direction: column; align-items: flex-start; justify-content: space-between; text-align: left; line-height: 1.15; touch-action: manipulation; min-width: 0; }
  .garcom-mesa:hover { border-color: var(--cor); } .garcom-mesa:active { transform: scale(.985); } .garcom-mesa[aria-current] { box-shadow: 0 0 0 3px #FFF, 0 0 0 6px var(--cor); }
  .garcom-mesa b { font-size: 2.1rem; line-height: 1; font-weight: 780; letter-spacing: -.03em; } .garcom-mesa .estado { font-weight: 650; color: var(--suave); } .garcom-mesa .valor { display: block; font-size: 1.15rem; font-weight: 750; }
  .garcom-mesa.ocupada { background: var(--amarelo-claro); border-color: var(--amarelo); } .garcom-mesa.ocupada .estado { color: #6B4700; }
  .garcom-mesa.conta { background: var(--azul); border-color: var(--azul); color: #FFF; } .garcom-mesa.conta .estado { color: #FFF; }
  dialog .garcom-mesas { grid-template-columns: repeat(auto-fill, minmax(6.4rem, 1fr)); gap: .55rem; } dialog .garcom-mesa { min-height: 5.6rem; padding: .6rem .65rem; } dialog .garcom-mesa b { font-size: 1.6rem; }
  /* Pedido enviado */
  .garcom-enviado { background: var(--cor); color: var(--sobre-cor); } .garcom-enviado .tela-meio { display: flex; padding-top: 1rem; } .garcom-enviado .coluna { margin: auto; align-items: center; text-align: center; gap: 1.1rem; }
  .garcom-enviado h1 { font-size: 2.1rem; } .garcom-enviado .aviso { color: #7E1712; max-width: 32rem; } .garcom-enviado .tela-pe { background: none; border: 0; padding-bottom: 1.4rem; display: flex; justify-content: center; }
  .garcom-enviado .garcom-ver { background: none; color: inherit; border: 1.5px solid currentColor; }
  .garcom-enviado .tela-pe svg { width: 1.15rem; height: 1.15rem; } .garcom-enviado .tela-meio svg { width: min(7rem, 20dvh); height: auto; }
  @media (max-width: 1000px) { .garcom-resumo { order: 1; flex: 1 1 100%; } }
  @media (max-height: 620px) { .garcom-tela .tela-pe { padding-block: .55rem; } .garcom-pe { gap: .45rem; } .garcom-total .valor { font-size: 1.7rem; } .garcom-painel .tela-topo { min-height: 0; } .garcom-mesa { min-height: 6rem; } }
  @media (max-width: 760px) {
    .garcom-ja { flex: 1 1 100%; min-height: 2.75rem; } .garcom-dois { grid-template-columns: minmax(0, 1fr); } .garcom-painel { border-left: 0; } .garcom-pequena { display: flex; }
    .garcom-dois.no-cardapio > .garcom-painel, .garcom-dois:is(.no-conferir, .na-mesa) > .garcom-lista { display: none; }
    .garcom-mesas { grid-template-columns: repeat(auto-fill, minmax(6rem, 1fr)); gap: .6rem; } .garcom-mesa { min-height: 6.4rem; padding: .65rem .7rem; } .garcom-mesa b { font-size: 1.9rem; } .garcom-mesa .estado { font-size: .92rem; } .garcom-mesa .valor { font-size: 1rem; }
  }
</style>`;

// Lê o endereço: "#mesas/4/conferir" vira { mesa: 4, passo: 'conferir' }
function lerPasso() {
  const [tela, mesa, passo] = location.hash.slice(1).split('/');
  if (tela !== 'mesas' || !/^\d{1,3}$/.test(mesa || '')) return { mesa: null, passo: 'mesas' };
  return { mesa: Number(mesa), passo: ['cardapio', 'conferir', 'enviado'].includes(passo) ? passo : 'mesa' };
}

// O pedido que ainda não foi enviado fica guardado no aparelho. O iPhone às vezes recarrega o programa sozinho,
// ao voltar de outro aplicativo, e os itens escolhidos não podem sumir. Vale por 2 horas, para a mesma pessoa.
const GUARDADO = 'pedido-da-mesa';
const lerGuardado = (eu) => { try { const g = JSON.parse(localStorage.getItem(GUARDADO)); return g && g.eu === eu.id && Date.now() - g.em < 2 * 3600e3 ? g : null; } catch { return null; } };
const apagarGuardado = () => { try { localStorage.removeItem(GUARDADO); } catch { /* nada guardado */ } };

export function Garcom() {
  const { eu, config, ir, sair } = useApp();
  // Se ficou um pedido sem enviar, abre direto nele
  const [guardado] = useState(() => { const g = lerGuardado(eu); if (g && lerPasso().mesa !== g.mesa) location.replace(`#mesas/${g.mesa}/cardapio`); return g; });
  const [{ mesa, passo }, mudarPasso] = useState(() => (guardado && lerPasso().mesa !== guardado.mesa ? { mesa: guardado.mesa, passo: 'cardapio' } : lerPasso()));
  useEffect(() => { if (guardado) recado('O pedido que faltava enviar continua aqui.'); }, []);
  const [recadoCozinha, mudarRecado] = useState(guardado?.recado || '');
  const [vendo, verPedidos] = useState(false); // janela com o que já foi pedido na mesa
  const [erroEnvio, mudarErro] = useState('');
  const [saindo, mudarSaindo] = useState(null); // para onde a pessoa quer ir, enquanto perguntamos se pode apagar o pedido
  const carrinho = useCarrinho('', guardado?.linhas);
  const { dados: conta } = useDados(mesa ? `/mesas/${mesa}` : null); // o que já foi pedido, sempre direto do caixa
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
      mudarPasso(novo);
    };
    // O navegador avisa "popstate" antes de "hashchange": assim perguntamos antes de o menu principal trocar a tela
    window.addEventListener('popstate', mudou); window.addEventListener('hashchange', mudou);
    mudou(); // o endereço pode ter mudado enquanto a tela abria
    return () => { window.removeEventListener('popstate', mudou); window.removeEventListener('hashchange', mudou); };
  }, []);

  // No celular, quem tira o último item enquanto confere volta ao cardápio
  useEffect(() => {
    if (passo === 'conferir' && !carrinho.quantidade && lerPasso().passo === 'conferir') location.replace(`#mesas/${mesa}/cardapio`);
  }, [passo, carrinho.quantidade]);

  // A chave identifica o envio. Repetir o MESMO pedido usa a mesma chave e o servidor não duplica.
  const envio = useRef(guardado?.envio || {});
  const guardar = () => { try { if (mesa && carrinho.linhas.length) localStorage.setItem(GUARDADO, JSON.stringify({ em: Date.now(), eu: eu.id, mesa, linhas: carrinho.linhas, recado: recadoCozinha, envio: envio.current })); else apagarGuardado(); } catch { /* aparelho sem espaço: segue sem guardar */ } };
  useEffect(guardar, [mesa, carrinho.linhas, recadoCozinha]);
  async function enviar() {
    const pedido = { itens: carrinho.paraEnviar(), recado: recadoCozinha.trim() };
    const conteudo = JSON.stringify([mesa, pedido]);
    if (envio.current.conteudo !== conteudo) envio.current = { conteudo, chave: novaChave() };
    guardar(); // a mesma chave vale se o programa recarregar no meio do envio
    mudarErro(''); agora.current.enviando = true;
    try { await api(`/mesas/${mesa}/pedido`, { chave: envio.current.chave, ...pedido }); }
    catch (e) { mudarErro(e.message); return; } finally { agora.current.enviando = false; }
    envio.current = {}; agora.current.podeSair = true;
    carrinho.limpar(); mudarRecado(''); apagarGuardado();
    location.replace(`#mesas/${mesa}/enviado`); // "voltar" não reabre o pedido que já foi
  }

  const inteira = eu.papel === 'garcom', daMesa = mesas.dados?.find((m) => m.mesa === mesa), nome = nomeMesa(config, daMesa?.junta_com || mesa, daMesa?.juntas);
  const ocupada = conta ? true : mesas.dados?.some((m) => m.mesa === mesa && m.venda_id);
  const pedidos = conta?.itens.filter((i) => !i.cancelado_em) || [], quantos = pedidos.reduce((s, i) => s + i.qtd, 0);
  const problema = impressoes.dados?.erros > 0 && html`<p class="aviso erro" role="alert">A impressora da cozinha pode estar com problema. Avise o caixa e confira se a cozinha recebeu os pedidos.</p>`;
  const botaoVoltar = (para, classe = '') => html`<button type="button" class=${'botao claro ' + classe} data-tecla="Esc" onClick=${() => ir(para)}><${Icone} nome="voltar" t="1.15" />Voltar</button>`;
  const botaoSair = inteira && html`<${Acao} classe="claro" fazer=${sair}><${Icone} nome="sair" t="1.15" />Sair<//>`;
  const passoReal = passo === 'conferir' && !carrinho.quantidade ? 'cardapio' : passo;
  let corpo;

  if (config.usa_mesas !== '1') {
    corpo = html`<div class="tela"><div class="tela-topo"><h1 class="cresce">${config.nome_restaurante}</h1>${botaoSair}</div>
      <div class="tela-meio"><div class="vazio"><${Icone} nome="mesas" t="3" /><p>O atendimento nas mesas está desligado. Fale com o gestor.</p></div></div></div>`;

  } else if (passoReal === 'mesas' || passoReal === 'mesa') {
    // No computador, a conta da mesa escolhida abre ao lado do quadro. No celular, ocupa a tela.
    const quadro = html`<div class="tela garcom-lista"><div class="tela-topo"><div class="cresce" style="flex-basis:9rem"><h1>Qual ${config.palavra_mesa.toLowerCase()}?</h1>${inteira && html`<p class="suave">Garçom: ${eu.nome}</p>`}</div>
        ${mesas.dados && html`<${Resumo} mesas=${mesas.dados} />`}${botaoSair}</div>
      <div class="tela-meio coluna">${passoReal === 'mesas' && problema}
        ${mesas.dados ? html`<${Mesas} mesas=${mesas.dados} atual=${mesa} escolher=${(m) => ir(`mesas/${m.junta_com || m.mesa}${m.venda_id ? '' : '/cardapio'}`)} />` : html`<${Espera} erro=${mesas.erro} />`}</div></div>`;
    corpo = passoReal === 'mesas' ? quadro : html`<div class="garcom-dois na-mesa">${quadro}<${MesaOcupada} key=${mesa} mesa=${mesa} nome=${nome} problema=${problema} voltar=${botaoVoltar('mesas')} /></div>`;

  } else if (passoReal === 'enviado') {
    corpo = html`<div class="tela garcom-enviado"><div class="tela-meio"><div class="coluna">
        <svg viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="60" cy="60" r="54" /><path d="M36 62 L53 79 L85 44" /></svg>
        <div role="status"><h1>Pedido enviado!</h1><p style="font-size:1.2rem">${nome}</p></div>${problema}</div></div>
      <div class="tela-pe"><div class="coluna" style="width:min(100%,26rem);gap:.6rem;margin:0"><button type="button" class="botao claro grande largo" onClick=${() => ir('mesas')}>Voltar para o começo</button>
        <button type="button" class="botao largo garcom-ver" onClick=${() => ir(`mesas/${mesa}`)}><${Icone} nome="recado" t="1.15" />Ver o que já foi pedido</button></div></div></div>`;

  } else if (!cardapio.dados) {
    corpo = html`<div class="tela"><div class="tela-topo">${botaoVoltar('mesas')}<h1>${nome}</h1></div><div class="tela-meio"><${Espera} erro=${cardapio.erro} /></div></div>`;

  } else {
    // Cardápio e pedido são a mesma tela. No computador ficam lado a lado; no celular, um passo de cada vez.
    const n = carrinho.quantidade;
    corpo = html`<div class=${'garcom-dois no-' + passoReal}>
      <section class="tela garcom-lista cheia"><div class="tela-topo">${botaoVoltar(ocupada ? `mesas/${mesa}` : 'mesas')}<h1 class="cresce">${nome}</h1>${quantos > 0 && html`<button type="button" class="botao claro garcom-ja" data-tecla="Alt+P" onClick=${() => verPedidos(true)}><${Icone} nome="recado" t="1.15" />Já pedido: ${quantos} ${quantos === 1 ? 'item' : 'itens'}, ${reais(conta.total)}</button>`}</div>
        <div class="tela-meio"><${EscolherItens} cardapio=${cardapio.dados} carrinho=${carrinho} /></div>
        <div class="tela-pe garcom-pequena"><button type="button" class="botao grande largo" disabled=${!n} onClick=${() => ir(`mesas/${mesa}/conferir`)}>${n ? `Conferir pedido (${n} ${n === 1 ? 'item' : 'itens'})` : 'Toque nos produtos'}</button></div></section>
      <section class="tela garcom-painel" aria-label="Pedido"><div class="tela-topo">${botaoVoltar(`mesas/${mesa}/cardapio`, 'garcom-pequena')}<div class="cresce"><h2>Confira o pedido</h2><span class="suave">${nome}</span></div></div>
        <div class="tela-meio">${!n ? html`<div class="vazio"><${Icone} nome="mesas" t="3" /><p>Toque nos produtos para montar o pedido.</p></div>`
          : html`<${ConferirItens} cardapio=${cardapio.dados} carrinho=${carrinho} />
            <div style="padding-top:.6rem"><${Campo} nome="Recado para a cozinha" valor=${recadoCozinha} mudar=${mudarRecado} maxlength="200" placeholder="Só se precisar" autocomplete="off" /></div>`}</div>
        <div class="tela-pe garcom-pe">
          ${erroEnvio && html`<p class="aviso erro" role="alert">${erroEnvio} O pedido continua aqui.</p>`}
          <div class="garcom-total"><span class="forte">Total</span><span class="valor">${reais(carrinho.total)}</span></div>
          <${Acao} classe="grande largo" disabled=${!n} fazer=${enviar}>${erroEnvio ? 'Enviar de novo' : 'Enviar para a cozinha'}<//></div></section></div>`;
  }

  return html`<div class="garcom-tela">${ESTILO}${corpo}
    ${vendo && conta && html`<${Janela} titulo=${`Já pedido: ${nome}`} fechar=${() => verPedidos(false)} pe=${html`<div class="garcom-total"><span class="forte">${conta.pago > 0 ? 'Falta pagar' : 'Total'}</span><span class="valor">${reais(conta.falta)}</span></div>`}><div><${JaPedido} itens=${conta.itens} /></div><//>`}
    ${saindo !== null && html`<${Confirmar} titulo="Sair do pedido?" texto="Se você sair agora, os itens escolhidos serão apagados. Para continuar o pedido, toque em Fechar." botao="Apagar e sair" fechar=${() => mudarSaindo(null)}
      fazer=${async () => { agora.current.podeSair = true; carrinho.limpar(); apagarGuardado(); ir(saindo); }} />`}</div>`;
}

// ---------- Quantas mesas estão livres, ocupadas e esperando a conta ----------
function Resumo({ mesas }) {
  const conta = mesas.filter((m) => m.quer_conta).length, ocupadas = mesas.filter((m) => m.venda_id).length - conta;
  return html`<div class="garcom-resumo"><span>${mesas.length - ocupadas - conta} livres</span>${ocupadas > 0 && html`<span class="ocupada">${ocupadas} ${ocupadas === 1 ? 'ocupada' : 'ocupadas'}</span>`}${conta > 0 && html`<span class="conta">${conta} ${conta === 1 ? 'quer' : 'querem'} a conta</span>`}</div>`;
}

// ---------- Quadro com todas as mesas ----------
function Mesas({ mesas, atual, escolher }) {
  const { config } = useApp();
  const [numero, mudar] = useState(''), campo = useRef(), teclado = temTeclado();
  useLayoutEffect(() => { if (teclado) campo.current?.focus(); }, []); // é só digitar o número e apertar Enter
  const entrar = (e) => { if (e.key !== 'Enter' || !numero.trim()) return; e.preventDefault(); const m = mesas.find((x) => x.mesa === Number(numero)); if (m) { mudar(''); escolher(m); } };
  const lista = mesas.filter((m) => String(m.mesa).startsWith(numero.trim()));
  return html`<div class="coluna">
    ${(teclado || mesas.length > 30) && html`<div class="campo procurar" style="flex:none"><${Icone} nome="busca" /><input ref=${campo} type="search" onKeyDown=${entrar} aria-label="Procurar pelo número" placeholder=${teclado ? 'Digite o número e aperte Enter' : 'Procurar pelo número'} inputmode="numeric" maxlength="3" autocomplete="off" value=${numero} onInput=${(e) => mudar(e.target.value)} /></div>`}
    ${!lista.length && html`<p class="centro suave">Não existe ${config.palavra_mesa.toLowerCase()} ${numero}.</p>`}
    <div class="garcom-mesas">${lista.map((m) => html`<button key=${m.mesa} type="button" class=${'garcom-mesa' + (m.quer_conta ? ' conta' : m.venda_id ? ' ocupada' : '')} aria-current=${m.mesa === atual ? 'true' : undefined} onClick=${() => escolher(m)}>
      <b>${m.mesa}</b> <span class="estado">${m.quer_conta ? 'Quer a conta' : m.junta_com ? `Com a ${m.junta_com}` : m.venda_id ? 'Ocupada' : 'Livre'} ${m.venda_id && !m.junta_com && html`<span class="valor">${reais(m.total)}</span>`}</span></button>`)}</div></div>`;
}

// ---------- O que já foi pedido, com a hora de cada pedido ----------
function JaPedido({ itens }) {
  return itens.map((i, n) => html`${i.pedido_em && i.pedido_em !== itens[n - 1]?.pedido_em && html`<h3 key=${'h' + i.id} class="garcom-hora">Pedido das ${hora(i.pedido_em)}</h3>`}<div key=${i.id} class="garcom-item">
    <div class="cresce" style="overflow-wrap:anywhere"><span style=${i.cancelado_em ? 'text-decoration:line-through' : 'font-weight:700'}>${i.qtd}x ${i.nome}</span>${i.detalhes && html`<div style="color:var(--laranja);font-weight:600;font-size:.95rem">${i.detalhes}</div>`}${i.cancelado_em && html`<div class="suave">Cancelado</div>`}</div>
    ${!i.cancelado_em && html`<span class="valor">${reais(i.preco * i.qtd)}</span>`}</div>`);
}

// ---------- Mesa com conta aberta: o que já foi pedido e o que fazer ----------
function MesaOcupada({ mesa, nome, problema, voltar }) {
  const { ir } = useApp();
  const { dados: conta, erro, recarregar } = useDados(`/mesas/${mesa}`);
  const [trocando, mudarTrocando] = useState(false);
  const topo = html`<div class="tela-topo">${voltar}<h2 style="font-size:1.4rem">${nome}</h2>${conta?.quer_conta ? html`<span class="etiqueta azul">A conta já foi pedida</span>` : ''}</div>`;
  const pedir = html`<button type="button" class="botao grande largo" onClick=${() => ir(`mesas/${mesa}/cardapio`)}><${Icone} nome="mais" />${conta ? 'Fazer mais um pedido' : 'Fazer um pedido'}</button>`;
  if (!conta) return html`<section class="tela garcom-painel" aria-label="Conta">${topo}<div class="tela-meio">${conta === undefined ? html`<${Espera} erro=${erro} />` : html`<div class="vazio"><${Icone} nome="mesas" t="3" /><p>Livre. Não há conta aberta aqui.</p></div>`}</div>
    ${conta === null && html`<div class="tela-pe">${pedir}</div>`}</section>`;

  const linha = (texto, valor) => html`<div class="linha entre" style="padding:.15rem 0"><span>${texto}</span><span class="valor">${reais(valor)}</span></div>`;
  return html`<section class="tela garcom-painel" aria-label="Conta">${topo}
    <div class="tela-meio" style="padding-top:.6rem">${problema}
      <${JaPedido} itens=${conta.itens} />
      ${(conta.servico > 0 || conta.desconto > 0 || conta.cupom?.desconto > 0 || conta.pago > 0) && html`<div style="padding-top:.6rem">${linha('Itens', conta.subtotal)}
        ${conta.servico > 0 && linha('Serviço', conta.servico)}${conta.cupom?.desconto > 0 && linha(conta.cupom.nome, -conta.cupom.desconto)}${conta.desconto > 0 && linha('Desconto', -conta.desconto)}${conta.pago > 0 && linha('Já pagou', -conta.pago)}</div>`}</div>
    <div class="tela-pe garcom-pe">
      <div class="garcom-total"><span class="forte">${conta.pago > 0 ? 'Falta pagar' : 'Total'}</span><span class="valor">${reais(conta.falta)}</span></div>
      <div class="garcom-botoes">
        <${Acao} classe="claro" data-tecla="Alt+C" fazer=${async () => { await api(`/mesas/${mesa}/conta`, {}); recado(`${nome}: conta pedida no caixa.`); ir('mesas'); }}><${Icone} nome="conta" t="1.15" />${conta.quer_conta ? 'Pedir a conta de novo' : 'Pedir a conta'}<//>
        <button type="button" class="botao claro" data-tecla="Alt+J" onClick=${() => mudarTrocando(true)}><${Icone} nome="trocar" t="1.15" />Trocar ou juntar</button></div>
      ${pedir}</div>
    ${trocando && html`<${TrocarOuJuntar} mesa=${conta.mesa} juntas=${conta.juntas} fechar=${() => mudarTrocando(false)} aoMudar=${async (v) => { await recarregar(); ir(`mesas/${v.mesa}`); }} />`}</section>`;
}
