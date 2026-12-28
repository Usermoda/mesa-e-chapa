// =====================================================================
// COMEÇO DE TUDO: decide qual tela mostrar para cada pessoa
// =====================================================================
import { html, render, useState, useEffect, useCallback, App, api, pode, PAPEIS, recado } from '/base.js';
import { Instalacao } from '/paginas/instalacao.js';
import { Entrar, CriarSenha } from '/paginas/entrar.js';
import { Garcom } from '/paginas/garcom.js';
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

function Principal() {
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
    let relogio; const mostrar = (e) => { clearTimeout(relogio); mudarAviso(e.detail); relogio = setTimeout(() => mudarAviso(null), e.detail.erro ? 6000 : 3000); };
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
    if (!inicio) return; const c = inicio.config, raiz = document.documentElement;
    raiz.style.setProperty('--cor', c.cor); raiz.style.setProperty('--sobre-cor', sobreCor(c.cor));
    raiz.className = 'letra-' + c.letra; document.title = c.nome_programa;
  }, [inicio]);

  const pedacoAviso = aviso && html`<div class=${'recado' + (aviso.erro ? ' erro' : '')} role=${aviso.erro ? 'alert' : 'status'}>${aviso.texto}</div>`;
  if (!inicio) return html`<div class="centro">${erro ? html`<p class="aviso erro">${erro}</p>` : 'Abrindo...'}</div>`;

  const { eu, config } = inicio;
  const ir = (t) => { location.hash = t; };
  const sair = async () => { await api('/sair', {}); ir(''); await recarregarTudo(); };
  const app = { inicio, eu, config, ir, sair, recarregarTudo };
  let corpo;
  if (!inicio.configurado || tela === 'celulares-prontos') corpo = html`<${Instalacao} />`; // o último passo da instalação já tem o Admin dentro
  else if (!eu) corpo = html`<${Entrar} />`;
  else if (eu.trocar_pin) corpo = html`<${CriarSenha} />`;
  else if (eu.papel === 'garcom') corpo = html`<${Garcom} />`;
  else {
    const menu = MENU.filter(([, , papel, , ligado]) => pode(eu, papel) && (!ligado || config[ligado] === '1'));
    const atual = menu.find(([id]) => id === tela.split('/')[0]) || menu[0]; const Tela = atual[3];
    corpo = html`<header class="topo"><span class="marca">${config.logo && html`<img src=${config.logo} alt="" />`}${config.nome_restaurante}</span>
      <nav class="linha quebra" aria-label="Menu" style="gap:.4rem">${menu.map(([id, nome]) => html`<button class="escolha" aria-current=${id === atual[0] ? 'page' : undefined} onClick=${() => ir(id)}>${nome}</button>`)}</nav>
      <button class="escolha" onClick=${() => sair().catch((e) => recado(e.message, true))} aria-label=${`Sair. Você é ${eu.nome}, ${PAPEIS[eu.papel]}`}>${eu.nome}: sair</button></header>
      <main class="conteudo"><${Tela} key=${atual[0]} /></main>`;
  }
  return html`<${App.Provider} value=${app}>${semRede && html`<div class="sem-rede" role="alert">Sem conexão com o caixa. Tentando de novo...</div>`}${corpo}${pedacoAviso}<//>`;
}
render(html`<${Principal} />`, document.getElementById('app'));
