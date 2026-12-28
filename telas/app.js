// =====================================================================
// COMEÇO DE TUDO: decide qual tela mostrar para cada pessoa
// =====================================================================
import { html, render, useState, useEffect, useRef, useCallback, App, api, pode, PAPEIS, recado } from '/base.js';
import { Convite } from '/convite.js';
import { Instalacao } from '/paginas/instalacao.js';
import { Entrar, CriarSenha } from '/paginas/entrar.js';
import { Garcom } from '/paginas/garcom.js';
import { Motoboy } from '/paginas/motoboy.js';
import { rotaGuardada } from '/paginas/motoboy-guardado.js';
import { Caixa } from '/paginas/caixa.js';
import { Balcao } from '/paginas/balcao.js';
import { FecharCaixa } from '/paginas/fechar-caixa.js';
import { Delivery } from '/paginas/delivery.js';
import { Entregas } from '/paginas/entregas.js';
import { Clientes } from '/paginas/clientes.js';
import { Estoque } from '/paginas/estoque.js';
import { Relatorios } from '/paginas/relatorios.js';
import { Ajustes } from '/paginas/ajustes.js';

// Telas do menu: [endereço, nome, quem pode, componente, só aparece se...]
const MENU = [
  ['caixa', 'Caixa', 'atendente', Caixa],
  ['mesas', 'Mesas', 'garcom', Garcom, 'usa_mesas'],
  ['balcao', 'Balcão', 'atendente', Balcao, 'usa_balcao'],
  ['delivery', 'Delivery', 'atendente', Delivery, 'usa_delivery'],
  ['entregas', 'Entregas', 'atendente', Entregas],
  ['clientes', 'Clientes', 'atendente', Clientes],
  ['fechar', 'Abrir e fechar', 'atendente', FecharCaixa],
  ['estoque', 'Estoque', 'gestor', Estoque],
  ['relatorios', 'Relatórios', 'gestor', Relatorios],
  ['ajustes', 'Ajustes', 'gestor', Ajustes],
];

// Letra branca ou preta em cima da cor escolhida: a que der mais contraste
function sobreCor(cor) {
  const l = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.055 ? '#FFFFFF' : '#17211C';
}

// popover = o navegador mostra por cima de tudo, até de uma janela aberta
function Recado({ texto, erro }) {
  const ref = useRef();
  useEffect(() => { ref.current.showPopover?.(); }, []);
  return html`<div ref=${ref} popover="manual" class=${'recado' + (erro ? ' erro' : '')} role=${erro ? 'alert' : 'status'}>${texto}</div>`;
}

function Principal() {
  const [menuAberto, abrirMenu] = useState(false); // só no celular, onde o menu fica recolhido
  const [inicio, mudarInicio] = useState(null);
  const [erro, mudarErro] = useState('');
  const [tela, mudarTela] = useState(location.hash.slice(1));
  const [aviso, mudarAviso] = useState(null);
  const [semRede, mudarRede] = useState(false);

  const recarregarTudo = useCallback(async () => {
    try { const i = await api('/inicio'); mudarInicio(i); mudarErro(''); return i; } catch (e) { mudarErro(e.message); }
  }, []);
  useEffect(() => {
    recarregarTudo();
    const saiu = () => mudarInicio((i) => i && { ...i, eu: null });
    const hash = () => mudarTela(location.hash.slice(1));
    let relogio; const mostrar = (e) => { clearTimeout(relogio); mudarAviso({ ...e.detail, vez: Date.now() }); relogio = setTimeout(() => mudarAviso(null), e.detail.erro ? 6000 : 3000); };
    window.addEventListener('saiu', saiu); window.addEventListener('hashchange', hash); window.addEventListener('recado', mostrar);
    return () => { window.removeEventListener('saiu', saiu); window.removeEventListener('hashchange', hash); window.removeEventListener('recado', mostrar); };
  }, []);

  // Se a primeira tentativa falhou, continua tentando
  useEffect(() => { if (inicio || !erro) return; const r = setInterval(recarregarTudo, 3000); return () => clearInterval(r); }, [inicio, erro]);

  // Linha direta com o servidor: quando algo muda, todas as telas se atualizam
  const idEu = inicio?.eu && !inicio.eu.trocar_pin ? inicio.eu.id : 0;
  useEffect(() => {
    if (!idEu) return;
    const e = new EventSource('/api/eventos'); let caiu = false;
    const avisar = () => window.dispatchEvent(new Event('mudou'));
    e.onmessage = avisar; e.onopen = () => { mudarRede(false); if (caiu) { caiu = false; avisar(); recarregarTudo(); } }; e.onerror = () => { caiu = true; mudarRede(true); };
    return () => { e.close(); mudarRede(false); };
  }, [idEu]);

  useEffect(() => {
    const c = inicio?.config || rotaGuardada()?.config; if (!c) return; const raiz = document.documentElement;
    raiz.style.setProperty('--cor', c.cor); raiz.style.setProperty('--sobre-cor', sobreCor(c.cor));
    raiz.className = 'letra-' + c.letra; document.title = c.nome_programa;
  }, [inicio]);

  const pedacoAviso = aviso && html`<${Recado} key=${aviso.vez} ...${aviso} />`;
  // Motoboy na rua, sem o Wi-Fi do restaurante: abre a rota guardada no celular
  const naRua = !inicio && rotaGuardada();
  if (naRua) return html`<${App.Provider} value=${{ ...naRua, semServidor: true, ir: () => {}, recarregarTudo, sair: () => api('/sair', {}) }}><${Motoboy} />${pedacoAviso}<//>`;
  if (!inicio) return html`<div class="centro">${erro ? html`<p class="aviso erro">${erro}</p>` : 'Abrindo...'}</div>`;

  const { eu, config } = inicio;
  const ir = (t) => { location.hash = t; };
  const sair = async () => { await api('/sair', {}); ir(''); await recarregarTudo(); };
  const app = { inicio, eu, config, ir, sair, recarregarTudo, semServidor: semRede };
  let corpo;
  if (!inicio.configurado || tela === 'celulares-prontos') corpo = html`<${Instalacao} />`; // o último passo da instalação já tem o Admin dentro
  else if (!eu) corpo = html`<${Entrar} />`;
  else if (eu.trocar_pin) corpo = html`<${CriarSenha} />`;
  else if (eu.papel === 'motoboy') corpo = html`<${Motoboy} />`;
  else if (eu.papel === 'garcom') corpo = html`<${Garcom} />`;
  else {
    const menu = MENU.filter(([, , papel, , ligado]) => pode(eu, papel) && (!ligado || config[ligado] === '1'));
    const atual = menu.find(([id]) => id === tela.split('/')[0]) || menu[0]; const Tela = atual[3];
    corpo = html`<header class="topo"><span class="marca">${config.logo && html`<img src=${config.logo} alt="" />`}${config.nome_restaurante}</span>
      <button class="escolha so-celular" aria-expanded=${menuAberto} onClick=${() => abrirMenu(!menuAberto)}>${menuAberto ? 'Fechar menu' : `Menu: ${atual[1]}`}</button>
      <nav class=${'linha quebra' + (menuAberto ? '' : ' recolhido')} aria-label="Menu" style="gap:.4rem">${menu.map(([id, nome]) => html`<button class="escolha" aria-current=${id === atual[0] ? 'page' : undefined} onClick=${() => { ir(id); abrirMenu(false); }}>${nome}</button>`)}</nav>
      <button class=${'escolha' + (menuAberto ? '' : ' recolhido')} onClick=${() => sair().catch((e) => recado(e.message, true))} aria-label=${`Sair. Você é ${eu.nome}, ${PAPEIS[eu.papel]}`}>${eu.nome}: sair</button></header>
      <main class="conteudo"><${Tela} key=${atual[0]} /></main>`;
  }
  return html`<${App.Provider} value=${app}>${semRede && eu?.papel !== 'motoboy' && html`<div class="sem-rede" role="alert">Sem conexão com o caixa. Tentando de novo...</div>`}${corpo}${inicio.configurado && html`<${Convite} nome=${config.nome_programa} apk=${inicio.apk} />`}${pedacoAviso}<//>`;
}
const lugar = document.getElementById('app');
lugar.textContent = ''; // tira o "Abrindo..."
render(html`<${Principal} />`, lugar);
