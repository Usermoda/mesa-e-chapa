// =====================================================================
// ENTRAR: escolher o nome e digitar a senha de números
// CRIAR SENHA: no primeiro acesso, cada um troca a senha provisória
// =====================================================================
import { html, useState, useEffect, useRef, useApp, api, Acao, recado } from '/base.js';
import { Icone } from '/icones.js';

const FAZ = { admin: 'Faz tudo no sistema', gestor: 'Relatórios, estoque e ajustes', atendente: 'Caixa, balcão e delivery', garcom: 'Pedidos nas mesas', motoboy: 'Entregas e rota' };

// Computador: a cor do restaurante à esquerda e o que fazer à direita.
// Celular: a parte colorida vira o topo.
const ESTILO = `
.entrar { height: 100%; display: grid; grid-template-columns: clamp(16rem, 34vw, 30rem) minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); }
.entrar-lado { background: var(--cor); color: var(--sobre-cor); min-width: 0; min-height: 0; overflow-y: auto; padding: 1.6rem clamp(1.4rem, 3vw, 2.8rem); display: flex; flex-direction: column; gap: .7rem; overflow-wrap: anywhere; }
.entrar-lado h1 { font-size: 2.2rem; } .entrar-lado p { font-size: 1.1rem; } .entrar-lado > div:last-child { margin: auto 0; display: flex; flex-direction: column; gap: .6rem; }
.entrar-marca { flex: none; display: flex; align-items: center; gap: .7rem; font-weight: 700; } .entrar-marca img { width: 2.8rem; height: 2.8rem; object-fit: contain; background: #FFF; border-radius: 10px; padding: 3px; flex: none; } .entrar-marca .cresce { overflow-wrap: anywhere; }
.entrar-meio { min-width: 0; }
.entrar-meio .tela-meio { display: flex; flex-direction: column; padding: 1.2rem; }
.entrar-pessoas { width: 100%; max-width: 48rem; margin: auto; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr)); gap: .8rem; }
.entrar-pessoa { font: inherit; color: var(--texto); text-align: left; min-height: 5rem; padding: .8rem 1rem; border: 1.5px solid var(--fio); border-radius: 14px; background: #FFF; box-shadow: var(--sombra); cursor: pointer; touch-action: manipulation; overflow-wrap: anywhere; display: flex; align-items: center; gap: .9rem; }
.entrar-pessoa:hover { border-color: var(--cor); } .entrar-pessoa b { display: block; font-size: 1.25rem; line-height: 1.2; } .entrar-pessoa > .icone { color: var(--suave); }
.entrar-letra { width: 3rem; height: 3rem; border-radius: 50%; flex: none; display: grid; place-items: center; background: var(--cor-clara); color: var(--cor-escura); font-size: 1.35rem; font-weight: 750; }
.entrar-senha { width: 100%; max-width: 24rem; margin: auto; display: flex; flex-direction: column; gap: clamp(.5rem, 2dvh, 1rem); }
.entrar-pontos { display: flex; justify-content: center; gap: .8rem; padding: .2rem 0; }
.entrar-pontos span { width: 1.1rem; height: 1.1rem; border-radius: 50%; border: 2px solid var(--campo); background: #FFF; } .entrar-pontos .cheio { background: var(--cor); border-color: var(--cor); }
.entrar-teclas { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .5rem; }
.entrar-teclas button { font: inherit; font-size: 1.5rem; font-weight: 700; color: var(--texto); height: clamp(48px, 9.5dvh, 4.2rem); padding: 0; border: 1.5px solid var(--linha); border-radius: var(--raio); background: #FFF; cursor: pointer; touch-action: manipulation; }
.entrar-teclas button:hover { border-color: var(--campo); } .entrar-teclas button:active { background: var(--cor-clara); }
@media (max-width: 760px) {
  .entrar { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  .entrar-lado { padding: .9rem 1rem 1rem; gap: .5rem; overflow: visible; } .entrar-lado h1 { font-size: 1.6rem; } .entrar-lado p { font-size: 1rem; line-height: 1.25; } .entrar-lado > div:last-child { margin: 0; gap: .3rem; }
  .entrar-pessoas { margin: 0 auto; } .entrar-meio .tela-meio { padding: 1rem; }
  .entrar-senha .grande { min-height: 3.2rem; }
}
@media (max-width: 760px) and (max-height: 660px) { .entrar-lado { padding: .45rem 1rem .5rem; gap: .3rem; } .entrar-lado h1 { font-size: 1.3rem; } .entrar-lado.com-erro .ajuda { display: none; } .entrar-meio .tela-meio { padding: .25rem 1rem; } .entrar-senha { gap: .45rem; } .entrar-teclas { gap: .3rem; } .entrar-senha .grande { min-height: 48px; font-size: 1.05rem; } .entrar-lado .botao { min-height: 48px; } .entrar-senha .aviso { padding: .35rem .7rem; font-size: .9rem; line-height: 1.2; } }`;

const Marca = ({ config }) => html`${config.logo && html`<img src=${config.logo} alt="" />`}<span class="cresce">${config.nome_restaurante}</span>`;

// Teclado grande de números, usado para entrar e para criar a senha.
// enviar(senha) devolve o texto do erro, ou nada se deu certo.
function Teclado({ titulo, ajuda, botao, nomeVoltar = 'Voltar', voltar, enviar, avisoInicial = '' }) {
  const { config } = useApp();
  const [pin, mudar] = useState('');
  const [erro, mudarErro] = useState(avisoInicial);
  const raiz = useRef();
  const por = (numero) => mudar((p) => (p + numero).slice(0, 8));
  const apagar = () => mudar((p) => p.slice(0, -1));

  // Também aceita o teclado do computador
  useEffect(() => {
    const tecla = (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (/^\d$/.test(e.key)) { if (!e.repeat) por(e.key); }
      else if (e.key === 'Backspace') { e.preventDefault(); apagar(); }
      else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') raiz.current.querySelector('[type=submit]').click();
    };
    window.addEventListener('keydown', tecla); return () => window.removeEventListener('keydown', tecla);
  }, []);

  const mandar = async () => {
    mudarErro('');
    const problema = await enviar(pin);
    if (problema) { mudar(''); mudarErro(problema); }
  };
  // onMouseDown: o toque não deixa a tecla marcada, então o Enter continua servindo para entrar
  const Tecla = (nome, fazer, extra) => html`<button type="button" onMouseDown=${(e) => e.preventDefault()} onClick=${fazer} ...${extra}>${nome}</button>`;
  return html`<main class="entrar" ref=${raiz}><style>${ESTILO}</style>
    <header class=${'entrar-lado' + (erro ? ' com-erro' : '')}>
      <div class="entrar-marca"><button type="button" class="botao claro" onClick=${voltar}><${Icone} nome=${nomeVoltar === 'Sair' ? 'sair' : 'voltar'} t="1.15" />${nomeVoltar}</button><${Marca} config=${config} /></div>
      <div><h1>${titulo}</h1><p class="ajuda">${ajuda}</p></div></header>
    <section class="tela entrar-meio"><div class="tela-meio"><div class="entrar-senha">
      ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
      <div class="entrar-pontos" role="img" aria-label=${pin.length === 1 ? '1 número digitado' : `${pin.length} números digitados`}>${Array.from({ length: Math.max(4, pin.length) }, (_, i) => html`<span class=${i < pin.length ? 'cheio' : ''}></span>`)}</div>
      <div class="entrar-teclas">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((x) => Tecla(x, () => por(x)))}<span></span>${Tecla(0, () => por(0))}${Tecla('Apagar', apagar, { style: 'font-size:1.05rem' })}</div>
      <${Acao} tipo="submit" classe="grande largo" disabled=${pin.length < 4} fazer=${mandar}>${botao}<//></div></div></section></main>`;
}

export function Entrar() {
  const { inicio, config, recarregarTudo } = useApp();
  const [pessoa, escolher] = useState(null);

  if (pessoa) return html`<${Teclado} titulo=${`Olá, ${pessoa.nome}!`} ajuda="Digite a sua senha de números." botao="Entrar" voltar=${() => escolher(null)}
    enviar=${async (pin) => {
      try { await api('/entrar', { id: pessoa.id, pin }); } catch (e) { return e.message; }
      if (!(await recarregarTudo())) return 'Sem conexão com o caixa. Confira o Wi-Fi e tente de novo.';
    }} />`;

  return html`<main class="entrar"><style>${ESTILO}</style>
    <header class="entrar-lado"><div class="entrar-marca"><${Marca} config=${config} /></div><div><h1>Quem é você?</h1><p>Toque no seu nome para entrar.</p></div></header>
    <section class="tela entrar-meio">
      <div class="tela-meio"><div class="entrar-pessoas">${inicio.usuarios.map((u) => html`<button key=${u.id} type="button" class="entrar-pessoa" onClick=${() => escolher(u)}>
        <span class="entrar-letra" aria-hidden="true">${u.nome.trim()[0]}</span><span class="cresce"><b>${u.nome}</b><span class="suave">${FAZ[u.papel]}</span></span><${Icone} nome="avancar" /></button>`)}</div></div>
      <div class="tela-pe" style="text-align:center"><${Acao} classe="claro" fazer=${recarregarTudo}>Não achei meu nome: atualizar<//></div></section></main>`;
}

export function CriarSenha() {
  const { eu, sair, recarregarTudo } = useApp();
  const [nova, mudarNova] = useState(''); // a primeira vez que a pessoa digitou
  const [aviso, mudarAviso] = useState('');
  const recomecar = (texto) => { mudarAviso(texto); mudarNova(''); };

  // key diferente = teclado novo e vazio
  if (!nova) return html`<${Teclado} key="nova" titulo=${`Olá, ${eu.nome}! Crie a sua senha`} ajuda="É o seu primeiro acesso. Escolha de 4 a 8 números que só você saiba." avisoInicial=${aviso}
    botao="Continuar" nomeVoltar="Sair" voltar=${() => sair().catch((e) => recado(e.message, true))} enviar=${async (pin) => { mudarNova(pin); }} />`;
  return html`<${Teclado} key="repetir" titulo="Digite a senha de novo" ajuda="É para ter certeza de que ficou certa." botao="Salvar minha senha" voltar=${() => recomecar('')}
    enviar=${async (pin) => {
      if (pin !== nova) return recomecar('As duas senhas não são iguais. Crie de novo.');
      try { await api('/minha-senha', { pin }); } catch (e) {
        if (e.status === 400) return recomecar(e.message); // por exemplo: igual à provisória
        return e.message;
      }
      recado('Senha criada. Agora só você sabe.');
      // A senha já foi salva. Se a conexão cair bem agora, a pessoa entra com a senha nova.
      if (!(await recarregarTudo())) window.dispatchEvent(new Event('saiu'));
    }} />`;
}
