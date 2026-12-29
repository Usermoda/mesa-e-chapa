// =====================================================================
// ENTRAR: usuário e senha
// CRIAR ACESSO: no primeiro acesso, cada um escolhe o seu usuário e a sua senha
// =====================================================================
import { html, useState, useApp, api, Acao, CampoUsuario, CampoSenha, REGRA_SENHA, problemaSenha, recado } from '/base.js';
import { Icone } from '/icones.js';

const ULTIMO = 'ultimo-usuario'; // o aparelho lembra o usuário (nunca a senha), para digitar menos

// Computador: a cor do restaurante à esquerda e o que fazer à direita.
// Celular: a parte colorida vira o topo.
const ESTILO = `
.entrar { height: 100%; display: grid; grid-template-columns: clamp(16rem, 34vw, 30rem) minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); }
.entrar-lado { background: var(--cor); color: var(--sobre-cor); min-width: 0; min-height: 0; overflow-y: auto; padding: 1.6rem clamp(1.4rem, 3vw, 2.8rem); display: flex; flex-direction: column; gap: .7rem; overflow-wrap: anywhere; }
.entrar-lado h1 { font-size: 2.2rem; } .entrar-lado p { font-size: 1.1rem; } .entrar-lado > div:last-child { margin: auto 0; display: flex; flex-direction: column; gap: .6rem; }
.entrar-marca { flex: none; display: flex; align-items: center; gap: .7rem; font-weight: 700; } .entrar-marca img { width: 2.8rem; height: 2.8rem; object-fit: contain; background: #FFF; border-radius: 10px; padding: 3px; flex: none; } .entrar-marca .cresce { overflow-wrap: anywhere; }
.entrar-meio { min-width: 0; } .entrar-meio .tela-meio { display: flex; flex-direction: column; padding: 1.2rem; }
.entrar-campos { width: 100%; max-width: 27rem; margin: auto; display: flex; flex-direction: column; gap: 1rem; } .entrar-campos .campo { font-size: 1.1rem; } .entrar-campos .campo input { min-height: 3.3rem; font-size: 1.2rem; }
.entrar-campos .campo-senha .botao { min-height: 2.8rem; top: 2.05em; } .entrar-pe > div { max-width: 27rem; margin: 0 auto; }
@media (max-width: 760px) {
  .entrar { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  .entrar-lado { padding: .9rem 1rem 1rem; gap: .5rem; overflow: visible; } .entrar-lado h1 { font-size: 1.6rem; } .entrar-lado p { font-size: 1rem; line-height: 1.25; } .entrar-lado > div:last-child { margin: 0; gap: .3rem; }
  .entrar-meio .tela-meio { padding: 1rem; } .entrar-campos { margin: 0 auto; }
}
@media (max-width: 760px) and (max-height: 660px) { .entrar-lado { padding: .45rem 1rem .5rem; gap: .3rem; } .entrar-lado h1 { font-size: 1.25rem; } .entrar-lado .ajuda { display: none; } .entrar-lado .botao { min-height: 44px; } .entrar-meio .tela-meio { padding: .6rem 1rem; } .entrar-campos { gap: .6rem; } }`;

// A moldura das duas telas. O botão principal fica no pé, sempre à vista; só os campos rolam.
function Moldura({ titulo, ajuda, topo, erro, botao, fazer, children }) {
  const { config } = useApp();
  return html`<main class="entrar"><style>${ESTILO}</style>
    <header class="entrar-lado"><div class="entrar-marca">${topo}${config.logo && html`<img src=${config.logo} alt="" />`}<span class="cresce">${config.nome_restaurante}</span></div>
      <div><h1>${titulo}</h1><p class="ajuda">${ajuda}</p></div></header>
    <form class="tela entrar-meio" onSubmit=${(e) => e.preventDefault()}>
      <div class="tela-meio"><div class="entrar-campos">${children}</div></div>
      <div class="tela-pe entrar-pe"><div>${erro && html`<p class="aviso erro" role="alert" style="margin-bottom:.6rem">${erro}</p>`}<${Acao} tipo="submit" classe="grande largo" fazer=${fazer}>${botao}<//></div></div></form></main>`;
}

export function Entrar() {
  const { inicio, recarregarTudo } = useApp();
  const [usuario, mudarUsuario] = useState(() => localStorage.getItem(ULTIMO) || '');
  const [senha, mudarSenha] = useState(''), [erro, mudarErro] = useState('');
  const entrar = async () => {
    mudarErro('');
    if (!usuario.trim()) return mudarErro('Digite o seu usuário.');
    if (!senha) return mudarErro('Digite a sua senha.');
    try { await api('/entrar', { usuario, senha }); } catch (e) { mudarSenha(''); return mudarErro(e.message); }
    localStorage.setItem(ULTIMO, usuario.trim());
    if (!(await recarregarTudo())) mudarErro('Sem conexão com o caixa. Tente de novo.');
  };
  // Veio do código da comanda (#levar-7). O pedido é marcado depois de entrar, aqui ou no aplicativo
  const levar = /^#levar-(\d{1,9})$/.exec(location.hash)?.[1], temAplicativo = inicio.apk && /Android/i.test(navigator.userAgent) && !window.TelasAndroid;
  return html`<${Moldura} titulo="Entrar" ajuda="Digite o seu usuário e a sua senha." erro=${erro} botao="Entrar" fazer=${entrar}>
    ${levar && html`<div class="aviso coluna"><span>Entre para levar o <b>pedido ${levar}</b>.</span>${temAplicativo && html`<a class="botao largo" href=${`mesaechapa://vincular?endereco=${encodeURIComponent(location.origin)}&levar=${levar}`}>Abrir no aplicativo</a>`}</div>`}
    <${CampoUsuario} ajuda="No primeiro acesso, é o seu nome." valor=${usuario} mudar=${mudarUsuario} />
    <${CampoSenha} nome="Senha" valor=${senha} mudar=${mudarSenha} autocomplete="current-password" />
    <p class="suave">Esqueceu a senha? Peça uma nova ao Admin.${inicio.internet && ' O primeiro acesso é feito no Wi-Fi do restaurante.'}</p><//>`;
}

export function CriarSenha() {
  const { eu, sair, recarregarTudo } = useApp();
  const [usuario, mudarUsuario] = useState(eu.usuario), [senha, mudarSenha] = useState(''), [outra, mudarOutra] = useState(''), [erro, mudarErro] = useState('');
  const salvar = async () => {
    const problema = usuario.trim() ? problemaSenha(senha, outra) : 'Escolha o seu usuário.';
    mudarErro(problema); if (problema) return;
    try { await api('/minha-senha', { usuario, senha }); } catch (e) { return mudarErro(e.message); }
    localStorage.setItem(ULTIMO, usuario.trim());
    recado('Pronto. Na próxima vez, entre com este usuário e esta senha.');
    // O acesso já foi salvo. Se a conexão cair bem agora, a pessoa entra com a senha nova.
    if (!(await recarregarTudo())) window.dispatchEvent(new Event('saiu'));
  };
  return html`<${Moldura} titulo=${`Olá, ${eu.nome}! Crie o seu acesso`} ajuda="Escolha um usuário e uma senha que só você saiba." erro=${erro} botao="Salvar e entrar" fazer=${salvar}
    topo=${html`<button type="button" class="botao claro" onClick=${() => sair().catch((e) => recado(e.message, true))}><${Icone} nome="sair" t="1.15" />Sair</button>`}>
    <${CampoUsuario} ajuda="Pode deixar assim ou trocar." valor=${usuario} mudar=${mudarUsuario} />
    <${CampoSenha} nome="Senha nova" ajuda=${REGRA_SENHA} valor=${senha} mudar=${mudarSenha} />
    <${CampoSenha} nome="Digite a senha de novo" valor=${outra} mudar=${mudarOutra} /><//>`;
}
