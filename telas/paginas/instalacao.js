// =====================================================================
// PRIMEIRA CONFIGURAÇÃO: 6 passos, um de cada vez
// Nada é gravado até o fim do passo 5. O passo 6 já tem o Admin dentro.
// =====================================================================
import { html, useState, useEffect, useRef, useApp, useDados, api, Acao, Campo, Lista, Janela, Espera } from '/base.js';

// [nome curto, título, explicação]
const PASSOS = [
  ['Computador', 'Este computador vai guardar tudo', 'Ele precisa ficar ligado enquanto o restaurante trabalha.'],
  ['Restaurante', 'Conte sobre o restaurante', 'Dá para mudar tudo isto depois.'],
  ['Senha do Admin', 'Crie a senha do Admin', 'O Admin é quem manda no sistema. Guarde bem esta senha.'],
  ['Impressoras', 'Escolha as impressoras', 'Se ainda não tem, pode continuar sem elas.'],
  ['Cardápio', 'Como quer começar?', 'Depois você muda o cardápio em Ajustes.'],
  ['Celulares', 'Conecte os celulares', 'Um código coloca o sistema em cada celular.'],
];
const NA_REDE = '@rede'; // valor da opção "impressora na rede"

const ESTILO = `
.instalacao { min-height: 100dvh; display: grid; grid-template-columns: 19rem minmax(0, 1fr); }
.instalacao-lado { background: var(--cor); color: var(--sobre-cor); padding: 2rem 1.3rem; }
.instalacao-lado ol { list-style: none; margin: 1.5rem 0 0; padding: 0; display: grid; gap: .4rem; }
.instalacao-lado li { padding: .7rem .9rem; border-radius: var(--raio); font-size: 1.1rem; font-weight: 700; display: flex; justify-content: space-between; gap: .5rem; }
.instalacao-lado li[aria-current] { background: #FFF; color: var(--texto); }
.instalacao-barra { display: none; height: .6rem; margin-top: .7rem; border-radius: 9px; border: 2px solid var(--sobre-cor); overflow: hidden; }
.instalacao-barra span { display: block; height: 100%; background: var(--sobre-cor); }
.instalacao-meio { padding: 2rem; width: 100%; max-width: 60rem; display: flex; flex-direction: column; gap: 1rem; }
.instalacao-meio h2 { font-size: 1.8rem; outline: none; }
.instalacao-dois { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); gap: 1.2rem; }
.instalacao-opcao { text-align: left; padding: 1rem 1.2rem; width: 100%; }
.instalacao-opcao small { display: block; font-weight: 400; font-size: 1rem; }
.instalacao-pin { font-size: 2.2rem; font-weight: 700; letter-spacing: .2em; }
.instalacao-qr { width: 15rem; max-width: 100%; height: auto; display: block; }
.instalacao-meio ol { margin: 0; padding-left: 1.6rem; font-size: 1.1rem; line-height: 1.6; }
.instalacao-aceite { display: flex; align-items: center; gap: .8rem; min-height: 3rem; font-weight: 700; cursor: pointer; }
.instalacao-aceite input { width: 1.7rem; height: 1.7rem; flex: none; }
@media (max-width: 900px) {
  .instalacao { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto 1fr; }
  .instalacao-lado { padding: 1rem; } .instalacao-lado ol { display: none; } .instalacao-barra { display: block; }
  .instalacao-meio { padding: 1rem; } .instalacao-meio h2 { font-size: 1.5rem; }
}`;

export function Instalacao() {
  const { inicio, eu, ir, recarregarTudo } = useApp();
  const [passo, mudarPasso] = useState(1);
  const [erro, mudarErro] = useState('');
  const [provisorias, mudarProvisorias] = useState(null); // só existem na memória desta tela
  const [restaurar, abrirRestaurar] = useState(false);
  // Tudo que a pessoa digita fica aqui. Por isso voltar um passo não apaga nada.
  const [d, mudarD] = useState({ aceite: false, nome: '', mesas: '', pin: '', pin2: '', caixa: '', caixaIp: '', cozinha: '', cozinhaIp: '', exemplo: true });
  const poe = (campo) => (valor) => { mudarErro(''); mudarD((x) => ({ ...x, [campo]: valor })); }; // ao corrigir, o erro some

  const noFim = inicio.configurado || !!provisorias;
  const n = noFim ? 6 : passo;

  // O passo 6 é só do Admin. Outra pessoa neste endereço volta para o começo.
  const semAcesso = inicio.configurado && eu?.papel !== 'admin';
  useEffect(() => { if (semAcesso) ir(''); }, [semAcesso]);

  // Ao trocar de passo: volta ao topo e já deixa o primeiro campo pronto para digitar
  const meio = useRef(), primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return; }
    window.scrollTo(0, 0);
    (meio.current?.querySelector('input') || meio.current?.querySelector('h2'))?.focus();
  }, [n]);

  if (semAcesso) return null;
  if (!inicio.configurado && !inicio.local && !provisorias) return html`<main class="centro coluna" style="max-width:34rem;margin:0 auto;gap:1.2rem">
    <h1>Falta preparar o sistema</h1><p>A primeira configuração é feita no computador do caixa. Abra o programa lá e siga os passos.</p><p>Quando terminar, volte aqui.</p>
    <${Acao} classe="grande" fazer=${recarregarTudo}>Já terminei no computador<//></main>`;

  async function continuar() {
    const problema = conferir(n, d, inicio.termos);
    mudarErro(problema);
    if (problema) return;
    if (n < 5) return mudarPasso(n + 1);
    try {
      const r = await api('/instalar', { aceite: d.aceite ? inicio.termos : undefined, nome_restaurante: d.nome.trim(), qtd_mesas: Number(d.mesas), pin: d.pin,
        impressora_caixa: impressora(d.caixa, d.caixaIp), impressora_cozinha: impressora(d.cozinha, d.cozinhaIp), exemplo: d.exemplo });
      mudarProvisorias(r.provisorias);
      ir('celulares-prontos'); // o app.js mantém esta tela aberta enquanto o endereço for este
      await recarregarTudo();
    } catch (e) {
      if (e.status === 409) await recarregarTudo(); // já estava configurado: mostra a tela de entrar
      mudarErro(e.message);
    }
  }
  const voltar = () => { mudarErro(''); mudarPasso(n - 1); };
  const [, titulo, texto] = PASSOS[n - 1];

  return html`<div class="instalacao"><style>${ESTILO}</style>
    <header class="instalacao-lado"><h1>Vamos preparar o seu restaurante</h1>
      <div class="instalacao-barra" aria-hidden="true"><span style=${`width:${(n / 6) * 100}%`}></span></div>
      <ol aria-label="Passos">${PASSOS.map(([nome], i) => html`<li aria-current=${i + 1 === n ? 'step' : undefined}><span>${i + 1}. ${nome}</span>${i + 1 < n && html`<span style="font-weight:400">Pronto</span>`}</li>`)}</ol>
    </header>
    <main class="instalacao-meio" ref=${meio}>
      <div class="coluna" style="gap:.4rem"><p class="suave forte">Passo ${n} de 6</p><h2 tabindex="-1">${titulo}</h2><p style="font-size:1.1rem">${texto}</p></div>
      ${n === 6 ? html`<${Celulares} provisorias=${provisorias} />` : html`<form class="coluna" style="gap:1rem" onSubmit=${(e) => e.preventDefault()}>
        <div class="cartao coluna" style="gap:1.2rem;padding:1.4rem">
          ${n === 1 && html`<${Computador} d=${d} poe=${poe} termos=${inicio.termos} />`}
          ${n === 2 && html`<div class="instalacao-dois"><${Campo} nome="Nome do restaurante" valor=${d.nome} mudar=${poe('nome')} maxlength="80" autocomplete="off" />
            <${Campo} nome="Quantas mesas?" ajuda="Não usa mesas? Coloque 1 e desligue depois em Ajustes." valor=${d.mesas} mudar=${poe('mesas')} inputmode="numeric" maxlength="3" autocomplete="off" /></div>`}
          ${n === 3 && html`<${SenhaAdmin} d=${d} poe=${poe} />`}
          ${n === 4 && html`<${Impressoras} d=${d} poe=${poe} />`}
          ${n === 5 && html`<button type="button" class="escolha instalacao-opcao" aria-pressed=${d.exemplo} onClick=${() => poe('exemplo')(true)}>Cardápio de exemplo<small>Lanches, pratos e bebidas com preços inventados. Bom para conhecer o sistema.</small></button>
            <button type="button" class="escolha instalacao-opcao" aria-pressed=${!d.exemplo} onClick=${() => poe('exemplo')(false)}>Cardápio vazio<small>Você cadastra os seus produtos do zero.</small></button>`}
        </div>
        ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
        <div class="linha">${n > 1 && html`<button type="button" class="botao claro grande" onClick=${voltar}>Voltar</button>`}<div class="cresce"><${Acao} tipo="submit" classe="grande largo" fazer=${continuar}>${n === 5 ? 'Salvar e continuar' : 'Continuar'}<//></div></div>
        ${n === 1 && html`<button type="button" class="botao claro" onClick=${() => abrirRestaurar(true)}>Já tenho uma cópia de segurança</button>`}
      </form>`}
    </main>
    ${restaurar && html`<${Restaurar} fechar=${() => abrirRestaurar(false)} />`}</div>`;
}

// Confere o passo antes de seguir. Devolve o problema em português, ou '' se está tudo certo.
function conferir(n, d, termos) {
  if (n === 1 && termos && !d.aceite) return 'Para continuar, marque que você leu e aceita os termos de uso.';
  if (n === 2 && !d.nome.trim()) return 'Escreva o nome do restaurante.';
  if (n === 2 && !(/^\d+$/.test(d.mesas) && +d.mesas >= 1 && +d.mesas <= 300)) return 'Escreva quantas mesas tem, de 1 a 300.';
  if (n === 3 && !/^\d{4,8}$/.test(d.pin)) return 'A senha precisa ter de 4 a 8 números, sem letras.';
  if (n === 3 && d.pin !== d.pin2) return 'As duas senhas não são iguais. Digite de novo.';
  if (n === 4 && d.caixa === NA_REDE && !ipCerto(d.caixaIp)) return 'Confira o endereço da impressora do caixa. Exemplo: 192.168.0.50';
  if (n === 4 && d.cozinha === NA_REDE && !ipCerto(d.cozinhaIp)) return 'Confira o endereço da impressora da cozinha. Exemplo: 192.168.0.50';
  return '';
}
const ipCerto = (ip) => /^\d{1,3}(\.\d{1,3}){3}$/.test(ip.trim()) && ip.trim().split('.').every((x) => +x <= 255);
// O servidor espera o nome da impressora, ou rede:192.168.0.50, ou vazio
const impressora = (escolha, ip) => (escolha === NA_REDE ? 'rede:' + ip.trim() : escolha);

// ---------- Passo 1 ----------
const Computador = ({ d, poe, termos }) => html`
  ${[['Tudo fica aqui', 'Cardápio, vendas e clientes ficam guardados neste computador.'], ['Cópia de segurança', 'O programa faz uma por dia, sozinho.'], ['Celulares', 'Os garçons usam o Wi-Fi do restaurante.']].map(([a, b]) => html`<div><div class="forte" style="font-size:1.2rem">${a}</div><div class="suave">${b}</div></div>`)}
  ${termos && html`<div style="border-top:1px solid #D5DBD8;padding-top:1rem"><label class="instalacao-aceite"><input type="checkbox" checked=${d.aceite} onChange=${(e) => poe('aceite')(e.target.checked)} />Li e aceito os termos de uso</label>
    <a class="botao claro" href="/termos.html" target="_blank" rel="noopener">Ler os termos de uso</a></div>`}`;

// Volta os dados de uma cópia. O programa fecha e abre de novo com tudo no lugar.
function Restaurar({ fechar }) {
  const { recarregarTudo } = useApp();
  const [arquivo, mudarArquivo] = useState('');
  const [senha, mudarSenha] = useState('');
  const [erro, mudarErro] = useState('');
  const [pronto, mudarPronto] = useState(false);
  // Depois de restaurar, pergunta ao servidor até ele voltar com os dados
  useEffect(() => { if (!pronto) return; const r = setInterval(recarregarTudo, 2000); return () => clearInterval(r); }, [pronto]);
  const enviar = async () => {
    mudarErro('');
    const caminho = arquivo.trim().replace(/^"|"$/g, ''); // o Windows copia o caminho entre aspas
    if (!caminho) return mudarErro('Diga onde está o arquivo da cópia.');
    try { await api('/instalar/restaurar', { arquivo: caminho, senha }); mudarPronto(true); } catch (e) { mudarErro(e.message); }
  };
  if (pronto) return html`<${Janela} titulo="Cópia encontrada" fechar=${fechar}><p role="status">O programa vai fechar e abrir de novo sozinho, com os seus dados.</p><p class="suave">Se não abrir em 1 minuto, abra pelo ícone na tela do computador.</p><//>`;
  return html`<${Janela} titulo="Usar uma cópia de segurança" fechar=${fechar}><form class="coluna" onSubmit=${(e) => e.preventDefault()}>
    <${Campo} nome="Onde está o arquivo?" ajuda="Clique no arquivo com o botão direito, escolha “Copiar como caminho” e cole aqui." valor=${arquivo} mudar=${mudarArquivo} maxlength="500" autocomplete="off" />
    <${Campo} nome="Senha da cópia" ajuda="Se a cópia não tem senha, deixe vazio." type="password" valor=${senha} mudar=${mudarSenha} maxlength="100" autocomplete="off" />
    ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
    <${Acao} tipo="submit" classe="grande largo" fazer=${enviar}>Trazer os meus dados<//></form><//>`;
}

// ---------- Passo 3 ----------
function SenhaAdmin({ d, poe }) {
  const [ver, mudarVer] = useState(false);
  const jeito = { type: ver ? 'text' : 'password', inputmode: 'numeric', maxlength: '8', autocomplete: 'new-password' };
  return html`<div class="instalacao-dois"><${Campo} nome="Senha de 4 a 8 números" valor=${d.pin} mudar=${poe('pin')} ...${jeito} />
    <${Campo} nome="Digite a senha de novo" valor=${d.pin2} mudar=${poe('pin2')} ...${jeito} /></div>
    <div><button type="button" class="escolha" aria-pressed=${ver} onClick=${() => mudarVer(!ver)}>Mostrar os números</button></div>`;
}

// ---------- Passo 4 ----------
function Impressoras({ d, poe }) {
  const { dados, erro, recarregar } = useDados('/instalar/impressoras');
  if (!dados && !erro) return html`<${Espera} />`;
  const uma = (nome, ajuda, campo) => {
    const nomes = [...(dados || [])];
    if (d[campo] && d[campo] !== NA_REDE && !nomes.includes(d[campo])) nomes.push(d[campo]); // mantém a escolha mesmo se ela sumiu da lista
    return html`<div class="coluna"><${Lista} nome=${nome} ajuda=${ajuda} valor=${d[campo]} mudar=${poe(campo)} opcoes=${[['', 'Não tenho agora'], ...nomes.map((x) => [x, x]), [NA_REDE, 'Impressora na rede']]} />
      ${d[campo] === NA_REDE && html`<${Campo} nome="Endereço da impressora (IP)" ajuda="São 4 números com pontos. Exemplo: 192.168.0.50" valor=${d[campo + 'Ip']} mudar=${poe(campo + 'Ip')} maxlength="15" autocomplete="off" />`}</div>`;
  };
  return html`${erro && html`<p class="aviso">Não consegui ver as impressoras agora. Pode continuar e escolher depois em Ajustes.</p>`}
    <div class="instalacao-dois">${uma('Impressora do caixa', 'Imprime a conta e o comprovante.', 'caixa')}${uma('Impressora da cozinha', 'Imprime os pedidos.', 'cozinha')}</div>
    <div class="linha quebra"><span class="suave cresce" style="flex-basis:14rem">A impressora não aparece? Ligue o cabo e procure de novo.</span><${Acao} classe="claro" fazer=${recarregar}>Procurar de novo<//></div>`;
}

// ---------- Passo 6 ----------
function Celulares({ provisorias }) {
  const { ir, recarregarTudo } = useApp();
  const { dados, erro, recarregar } = useDados('/celulares');
  const [liberado, mudarLiberado] = useState(false);
  const concluir = async () => { ir(''); await recarregarTudo(); };
  return html`
    ${provisorias && html`<section class="cartao coluna" aria-label="Senhas provisórias"><h3>Anote estas senhas</h3>
      <div class="instalacao-dois">${provisorias.map((p) => html`<div><div class="forte">${p.nome}</div><div class="instalacao-pin">${p.pin}</div></div>`)}</div>
      <p>Cada um usa a sua para entrar a primeira vez e depois cria a própria senha.</p>
      <p class="aviso">Elas aparecem só agora. Se perder, o Admin gera outra em Ajustes.</p></section>`}
    <section class="cartao coluna" aria-label="Conectar os celulares" style="gap:1.2rem">
      ${!dados ? html`<${Espera} erro=${erro} />` : dados.qr ? html`<div class="linha quebra" style="gap:1.5rem"><img class="instalacao-qr" src=${dados.qr} alt="QR code para abrir o sistema no celular" />
        <div class="cresce" style="flex-basis:15rem"><ol><li>Ligue o celular no Wi-Fi do restaurante.</li><li>Aponte a câmera para o quadrado.</li><li>${dados.apk ? 'Baixe o aplicativo e toque em “Já instalei, abrir agora”.' : 'Toque em “Usar no navegador”.'}</li><li>Toque no seu nome e digite a senha.</li></ol></div></div>
        <p>Ou digite no navegador do celular: <b style="overflow-wrap:anywhere">${dados.enderecos[0]}/baixar</b></p>`
      : html`<p class="aviso">Este computador está sem rede. Ligue o Wi-Fi ou o cabo e procure de novo.</p><${Acao} classe="claro" fazer=${recarregar}>Procurar de novo<//>`}
      ${liberado ? html`<p class="forte" role="status">Pronto, os celulares estão liberados.</p>`
        : html`<div class="linha quebra"><span class="cresce" style="flex-basis:15rem">O celular não abriu? Libere aqui. Se o Windows perguntar, responda Sim.</span><${Acao} classe="claro" fazer=${async () => { await api('/celulares/liberar', {}); mudarLiberado(true); }}>Liberar os celulares<//></div>`}
    </section>
    <${Acao} classe="grande largo" fazer=${concluir}>${provisorias ? 'Já anotei, começar a usar' : 'Começar a usar'}<//>`;
}
