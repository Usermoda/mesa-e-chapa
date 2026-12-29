// =====================================================================
// CARDÁPIO ONLINE: a página que o cliente abre em casa.
// Começa aqui: busca o cardápio, guarda a sacola e decide qual tela mostrar.
// =====================================================================
import { html, render, useState, useEffect, useRef, useCallback, sobreCor } from '/base.js';
import { Icone } from '/icones.js';
import { pedir, lerGuardado, guardar, Pagina, usePagina, contas, useTaxaKm, WhatsApp, Horarios } from '/publico/base.js';
import { noApp, trocar } from '/publico/lugar.js';
import { Cardapio, Produto } from '/publico/cardapio.js';
import { Onde, Conferir } from '/publico/pedido.js';
import { Acompanhar, MeusPedidos, Privacidade } from '/publico/acompanhar.js';

const DADOS = { tipo: 'entrega', nome: '', telefone: '', enderecos: [], atual: 0, lembrar: true };

// Tela que o endereço da página pede:  #produto/12  vira  ['produto', '12']
const TELAS = { '': Cardapio, produto: Produto, onde: Onde, conferir: Conferir, pedido: Acompanhar, meus: MeusPedidos, privacidade: Privacidade };
const lerTela = () => location.hash.slice(1).split('/');

function Loja() {
  const [loja, mudarLoja] = useState(null), [fora, mudarFora] = useState(false);
  const [tela, mudarTela] = useState(lerTela), [aviso, avisar] = useState(null);
  const [sacola, porSacola] = useState(() => lerGuardado('sacola', [])), [dados, porDados] = useState(() => ({ ...DADOS, ...lerGuardado('dados', {}) }));
  const [pedidos, porPedidos] = useState(() => lerGuardado('pedidos', []));
  const busca = useRef(0);

  // Busca o cardápio de novo ao abrir, ao voltar para a página e quando algo mudou no restaurante
  const recarregar = useCallback(async () => {
    try { const l = await pedir('/loja'); busca.current = Date.now(); mudarLoja(l); mudarFora(false); guardar('loja', { nome: l.nome, cor: l.cor, whatsapp: l.whatsapp, horarios: l.horarios }); return l; }
    catch (e) { mudarFora(e.message); throw e; }
  }, []);
  useEffect(() => {
    recarregar().catch(() => {});
    const hash = () => mudarTela(lerTela()), voltou = () => { if (document.visibilityState === 'visible' && Date.now() - busca.current > 60_000) recarregar().catch(() => {}); };
    let relogio; const recado = (e) => { clearTimeout(relogio); avisar({ ...e.detail, vez: Date.now() }); relogio = setTimeout(() => avisar(null), e.detail.erro ? 6000 : 3000); };
    window.addEventListener('hashchange', hash); document.addEventListener('visibilitychange', voltou); window.addEventListener('recado', recado); hash(); // o endereço pode ter mudado antes de começarmos a escutar
    const cada = setInterval(voltou, 60_000); // o restaurante pode fechar ou acabar um produto com a página aberta
    return () => { clearInterval(cada); window.removeEventListener('hashchange', hash); document.removeEventListener('visibilitychange', voltou); window.removeEventListener('recado', recado); };
  }, []);

  const marca = loja || lerGuardado('loja', null);
  useEffect(() => { if (!marca) return; const r = document.documentElement; r.style.setProperty('--cor', marca.cor); r.style.setProperty('--sobre-cor', sobreCor(marca.cor)); document.title = marca.nome; }, [marca?.cor, marca?.nome]);

  const km = useTaxaKm(loja, dados.tipo === 'entrega' ? dados.enderecos[dados.atual] : null);
  const mudarSacola = (nova) => { porSacola(nova); guardar('sacola', nova); };
  const mudarDados = (novos) => { const d = { ...dados, ...novos }; porDados(d); guardar('dados', { ...d, ofertas: false }, d.lembrar); }; // "quero ofertas" vale só para este pedido: quem pediu para parar não volta sem marcar de novo
  const mudarPedidos = (l) => { porPedidos(l); guardar('pedidos', l); };
  const ir = (t = '') => { location.hash = t; };
  const pagina = { loja: loja || marca, sacola, mudarSacola, dados, mudarDados, limparDados: () => { porSacola([]); porDados(DADOS); porPedidos([]); }, pedidos, mudarPedidos, ir, recarregar };
  const pedacoAviso = aviso && html`<div key=${aviso.vez} class=${'recado' + (aviso.erro ? ' erro' : '')} role=${aviso.erro ? 'alert' : 'status'}>${aviso.texto}</div>`;

  let corpo;
  if (loja) { const Tela = TELAS[tela[0]] || Cardapio; corpo = html`<${Tela} key=${tela.join('/')} numero=${tela[1]} linha=${tela[2]} conta=${contas(loja, sacola, dados, km)} />`; }
  else if (fora) corpo = html`<${Desligado} aviso=${fora} />`;
  else corpo = html`<p class="centro">Abrindo o cardápio...</p>`;
  return html`<${Pagina.Provider} value=${pagina}><div class="loja">${corpo}</div>${pedacoAviso}<//>`;
}

// O computador do restaurante não respondeu. Quem já abriu a página antes vê o horário e o WhatsApp guardados.
function Desligado({ aviso }) {
  const { loja, sacola, recarregar } = usePagina();
  const [indo, mudar] = useState(false);
  const denovo = async () => { mudar(true); await recarregar().catch(() => {}); mudar(false); };
  return html`<div class="tela">${loja && html`<header class="loja-capa"><h1>${loja.nome}</h1></header>`}
    <div class="tela-meio coluna" style="justify-content:center"><div class="loja-aviso"><span class="loja-bola"><${Icone} nome="relogio" t="2" /></span><h2>Não estamos recebendo pedidos agora</h2>
      <p class="suave">${loja ? `${sacola.length ? 'Seu pedido continua guardado neste celular. ' : ''}Volte no nosso horário para pedir.` : aviso}</p></div>
      ${loja?.horarios && html`<${Horarios} lista=${loja.horarios} />`}</div>
    <div class="tela-pe coluna"><${WhatsApp} classe="largo grande">Chamar no WhatsApp<//><button type="button" class="botao claro largo" disabled=${indo} onClick=${denovo}>${indo ? 'Aguarde...' : 'Tentar de novo'}</button>${noApp && html`<button type="button" class="botao claro largo" onClick=${trocar}>Trocar de restaurante</button>`}</div></div>`;
}

// Abriu pelo atalho da tela de início (/?pedido=CODIGO): vai para aquele pedido. Se ele já acabou, fica no cardápio.
const doAtalho = new URLSearchParams(location.search).get('pedido');
if (doAtalho) {
  history.replaceState(null, '', '/' + location.hash);
  if (!location.hash) pedir('/pedidos/' + encodeURIComponent(doAtalho)).then((p) => { if (!location.hash && !['entregue', 'cancelado'].includes(p.etapa)) location.hash = 'pedido/' + p.codigo; }).catch(() => {});
}
// Tocou no aviso com a página aberta
navigator.serviceWorker?.addEventListener('message', (e) => { if (/^pedido\/[\w-]{22}$/.test(e.data?.abrir)) location.hash = e.data.abrir; });

const lugar = document.getElementById('app');
lugar.textContent = '';
render(html`<${Loja} />`, lugar);
// Guarda a página no celular: com o computador do restaurante desligado, ela ainda abre e mostra o horário
if (!noApp && 'serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('/sw.js').catch(() => {});
