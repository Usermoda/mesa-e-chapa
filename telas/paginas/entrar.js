// =====================================================================
// ENTRAR: escolher o nome e digitar a senha de números
// CRIAR SENHA: no primeiro acesso, cada um troca a senha provisória
// =====================================================================
import { html, useState, useEffect, useRef, useApp, api, Acao, recado } from '/base.js';

const FAZ = { admin: 'Faz tudo no sistema', gestor: 'Relatórios, estoque e ajustes', atendente: 'Caixa, balcão e delivery', garcom: 'Pedidos nas mesas', motoboy: 'Entregas e rota' };

const ESTILO = `
.entrar-topo { background: var(--cor); color: var(--sobre-cor); padding: 2.2rem 1.2rem 1.4rem; }
.entrar-topo > div { max-width: 60rem; margin: 0 auto; }
.entrar-topo h1 { font-size: 2rem; } .entrar-topo p { font-size: 1.1rem; overflow-wrap: anywhere; }
.entrar-pessoas { max-width: 62.4rem; margin: 0 auto; padding: 1.3rem 1.2rem; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr)); gap: .8rem; }
.entrar-pessoa { font: inherit; color: var(--texto); text-align: left; min-height: 5rem; padding: .7rem 1.1rem; border: 2px solid var(--linha); border-radius: var(--raio); background: #FFF; cursor: pointer; touch-action: manipulation; overflow-wrap: anywhere; }
.entrar-pessoa b { display: block; font-size: 1.45rem; line-height: 1.2; }
.entrar-senha { max-width: 26rem; min-height: 100dvh; margin: 0 auto; padding: 1rem; display: flex; flex-direction: column; gap: .9rem; }
.entrar-senha h1 { overflow-wrap: anywhere; }
.entrar-pontos { display: flex; justify-content: center; gap: .8rem; margin-top: auto; padding: .4rem 0; }
.entrar-pontos span { width: 1.4rem; height: 1.4rem; border-radius: 50%; border: 3px solid var(--texto); } .entrar-pontos .cheio { background: var(--texto); }
.entrar-teclas { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .5rem; }
.entrar-teclas button { font: inherit; font-size: 1.6rem; font-weight: 700; color: var(--texto); min-height: 3.6rem; padding: 0; border: 2px solid var(--linha); border-radius: var(--raio); background: #FFF; cursor: pointer; touch-action: manipulation; }
.entrar-teclas button:active { background: #D5DBD8; }
@media (min-width: 700px) { .entrar-senha { justify-content: center; } .entrar-pontos { margin-top: 0; } }`;

// Teclado grande de números, usado para entrar e para criar a senha.
// enviar(senha) devolve o texto do erro, ou nada se deu certo.
function Teclado({ titulo, ajuda, botao, nomeVoltar = 'Voltar', voltar, enviar, avisoInicial = '' }) {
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
  return html`<main class="entrar-senha" ref=${raiz}><style>${ESTILO}</style>
    <div><button type="button" class="botao claro" onClick=${voltar}>${nomeVoltar}</button></div>
    <div><h1>${titulo}</h1><p class="suave">${ajuda}</p></div>
    ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
    <div class="entrar-pontos" role="img" aria-label=${pin.length === 1 ? '1 número digitado' : `${pin.length} números digitados`}>${Array.from({ length: Math.max(4, pin.length) }, (_, i) => html`<span class=${i < pin.length ? 'cheio' : ''}></span>`)}</div>
    <div class="entrar-teclas">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((x) => Tecla(x, () => por(x)))}<span></span>${Tecla(0, () => por(0))}${Tecla('Apagar', apagar, { style: 'font-size:1.05rem' })}</div>
    <${Acao} tipo="submit" classe="grande largo" disabled=${pin.length < 4} fazer=${mandar}>${botao}<//></main>`;
}

export function Entrar() {
  const { inicio, config, recarregarTudo } = useApp();
  const [pessoa, escolher] = useState(null);

  if (pessoa) return html`<${Teclado} titulo=${`Olá, ${pessoa.nome}!`} ajuda="Digite a sua senha de números." botao="Entrar" voltar=${() => escolher(null)}
    enviar=${async (pin) => {
      try { await api('/entrar', { id: pessoa.id, pin }); } catch (e) { return e.message; }
      if (!(await recarregarTudo())) return 'Sem conexão com o caixa. Confira o Wi-Fi e tente de novo.';
    }} />`;

  return html`<div><style>${ESTILO}</style>
    <header class="entrar-topo"><div>${config.logo && html`<img src=${config.logo} alt="" style="height:3rem;max-width:10rem;object-fit:contain" />`}<p>${config.nome_restaurante}</p><h1>Quem é você?</h1></div></header>
    <main class="entrar-pessoas">${inicio.usuarios.map((u) => html`<button key=${u.id} type="button" class="entrar-pessoa" onClick=${() => escolher(u)}><b>${u.nome}</b><span class="suave">${FAZ[u.papel]}</span></button>`)}</main>
    <div class="centro" style="padding-top:0"><${Acao} classe="claro" fazer=${recarregarTudo}>Não achei meu nome: atualizar<//></div></div>`;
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
