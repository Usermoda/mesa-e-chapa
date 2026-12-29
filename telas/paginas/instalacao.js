// =====================================================================
// PRIMEIRA CONFIGURAÇÃO: 6 passos, um de cada vez
// Antes deles, no programa instalado, a pessoa diz se este computador é o principal ou só um terminal.
// Nada é gravado até o fim do passo 5. O passo 6 já tem o Admin dentro.
// =====================================================================
import { html, useState, useEffect, useLayoutEffect, useRef, useApp, useDados, api, Acao, Campo, CampoFormato, CampoUsuario, CampoSenha, REGRA_SENHA, problemaSenha, Lista, Janela, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { ESTADOS } from '/paginas/ajustes/loja.js';

// [nome curto, título, explicação]
const PASSOS = [
  ['Computador', 'Este computador vai guardar tudo', 'Ele precisa ficar ligado enquanto o restaurante trabalha.'],
  ['Restaurante', 'Conte sobre o restaurante', 'Dá para mudar tudo isto depois.'],
  ['Acesso do Admin', 'Crie o acesso do Admin', 'O Admin é quem manda no sistema. Guarde bem o usuário e a senha.'],
  ['Impressoras', 'Escolha as impressoras', 'Se ainda não tem, pode continuar sem elas.'],
  ['Cardápio', 'Como quer começar?', 'Depois você muda o cardápio em Ajustes.'],
  ['Celulares', 'Conecte os celulares', 'Um código coloca o sistema em cada celular.'],
];
const NA_REDE = '@rede'; // valor da opção "impressora na rede"

const ESTILO = `
.instalacao { height: 100%; display: grid; grid-template-columns: 17rem minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); }
.instalacao-lado { background: var(--lado); color: #FFF; padding: 1.4rem 1rem; min-height: 0; display: flex; flex-direction: column; gap: 1.2rem; } .instalacao-lado h1 { padding: 0 .5rem; font-size: 1.35rem; }
.instalacao-lado ol { list-style: none; margin: 0; padding: 0; display: grid; gap: .25rem; overflow-y: auto; align-content: start; }
.instalacao-lado li { padding: .5rem .6rem; border-radius: 10px; font-weight: 600; display: flex; align-items: center; gap: .7rem; color: rgba(255, 255, 255, .82); }
.instalacao-lado li[aria-current] { background: #FFF; color: var(--cor-escura); font-weight: 750; }
.instalacao-numero { width: 1.8rem; height: 1.8rem; border-radius: 50%; border: 1.5px solid currentColor; display: grid; place-items: center; font-size: .92rem; font-weight: 750; flex: none; }
.instalacao-lado .feito .instalacao-numero { background: var(--cor); border-color: var(--cor); color: var(--sobre-cor); } .instalacao-lado li[aria-current] .instalacao-numero { background: var(--cor); border-color: var(--cor); color: var(--sobre-cor); }
.instalacao-barra { display: none; height: .45rem; border-radius: 9px; background: rgba(255, 255, 255, .25); overflow: hidden; }
.instalacao-barra span { display: block; height: 100%; background: #FFF; border-radius: 9px; }
.instalacao-tela .tela-topo { display: block; padding: 1.5rem 2rem .9rem; } .instalacao-tela .tela-topo h2 { font-size: 1.7rem; outline: none; margin: .15rem 0 .2rem; } .instalacao-tela .tela-meio { padding: .3rem 2rem 1.4rem; } .instalacao-tela .tela-pe { padding: .8rem 2rem; }
.instalacao-form { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.instalacao-tela .tela-meio > .coluna { max-width: 64rem; }
.instalacao-pe { display: flex; gap: .7rem; justify-content: flex-end; } .instalacao-pe .botao:last-child { flex: 0 1 22rem; }
.instalacao-dois { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); gap: 1.1rem; align-items: start; }
.instalacao-tres { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); gap: .8rem; } .instalacao-tres .cartao { display: flex; gap: .8rem; } .instalacao-tres .icone { color: var(--cor); }
.instalacao-opcao { text-align: left; padding: 1.1rem; width: 100%; font-size: 1.15rem; display: flex; gap: .9rem; align-items: center; border-radius: 14px; } .instalacao-opcao small { display: block; font-weight: 450; font-size: 1rem; color: var(--suave); margin-top: .2rem; }
.instalacao-pin { font-size: 1.9rem; font-weight: 780; letter-spacing: .16em; line-height: 1.2; }
.instalacao-qr { width: min(11rem, 100%); height: auto; display: block; border: 1px solid var(--fio); border-radius: var(--raio); }
.instalacao-meio-lista { margin: 0; padding-left: 1.4rem; display: grid; gap: .45rem; }
.instalacao-aceite { display: flex; align-items: center; gap: .8rem; min-height: 3rem; font-weight: 700; cursor: pointer; flex: 1 1 15rem; }
.instalacao-aceite input { width: 1.6rem; height: 1.6rem; flex: none; accent-color: var(--cor); }
@media (max-height: 620px) { .instalacao-lado { padding: .9rem .8rem; gap: .7rem; } .instalacao-lado li { padding: .3rem .6rem; } .instalacao-tela .tela-topo { padding: .8rem 1.4rem .5rem; } .instalacao-tela .tela-topo h2 { font-size: 1.4rem; } .instalacao-tela .tela-meio { padding: .2rem 1.4rem 1rem; } .instalacao-tela .tela-pe { padding: .55rem 1.4rem; } }
@media (max-width: 760px) {
  .instalacao { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  .instalacao-lado { padding: .8rem 1rem; gap: .6rem; } .instalacao-lado h1 { font-size: 1.1rem; padding: 0; } .instalacao-lado ol { display: none; } .instalacao-barra { display: block; }
  .instalacao-tela .tela-topo { padding: .9rem 1rem .6rem; } .instalacao-tela .tela-topo h2 { font-size: 1.35rem; } .instalacao-tela .tela-meio { padding: .2rem 1rem 1rem; } .instalacao-tela .tela-pe { padding: .7rem 1rem; }
  .instalacao-pe .botao:last-child { flex: 1; } .instalacao-pe .botao { padding-inline: .8rem; }
}`;

export function Instalacao() {
  const { inicio, eu, ir, recarregarTudo } = useApp();
  const [passo, mudarPasso] = useState(1);
  const [erro, mudarErro] = useState('');
  const [provisorias, mudarProvisorias] = useState(null); // só existem na memória desta tela
  const [restaurar, abrirRestaurar] = useState(false);
  // Tudo que a pessoa digita fica aqui. Por isso voltar um passo não apaga nada.
  const [d, mudarD] = useState({ aceite: false, nome: '', mesas: '', telefone: '', cep: '', rua: '', numero: '', bairro: '', complemento: '', cidade: '', uf: '', tipo: 'unica', loja: '', usuario: 'admin', senha: '', senha2: '', caixa: '', caixaIp: '', cozinha: '', cozinhaIp: '', exemplo: true });
  const [papel, mudarPapel] = useState(''); // '' = ainda não escolheu, 'principal' ou 'terminal'
  const poe = (campo) => (valor) => { mudarErro(''); mudarD((x) => ({ ...x, [campo]: valor })); }; // ao corrigir, o erro some

  const noFim = inicio.configurado || !!provisorias;
  const n = noFim ? 6 : passo;

  // O passo 6 é só do Admin. Outra pessoa neste endereço volta para o começo.
  const semAcesso = inicio.configurado && eu?.papel !== 'admin';
  useEffect(() => { if (semAcesso) ir(''); }, [semAcesso]);

  // Ao trocar de passo: já deixa o primeiro campo pronto para digitar
  // useLayoutEffect = na mesma hora em que o passo aparece. Com useEffect o campo mudava um instante depois,
  // e o que já estava sendo digitado podia cair no campo errado.
  const meio = useRef(), primeira = useRef(true);
  useLayoutEffect(() => {
    if (primeira.current) { primeira.current = false; return; }
    (meio.current?.querySelector('input') || meio.current?.querySelector('h2'))?.focus();
  }, [n]);

  if (semAcesso) return null;
  if (!inicio.configurado && !inicio.local && !provisorias) return html`<main class="tela"><div class="tela-meio"><div class="vazio" style="min-height:100%"><${Icone} nome="ligado" t="3" />
      <h1 style="color:var(--texto)">Falta preparar o sistema</h1><p style="max-width:30rem">A primeira configuração é feita no computador do caixa. Abra o programa lá e siga os passos. Depois, volte aqui.</p></div></div>
    <div class="tela-pe" style="display:flex;justify-content:center"><${Acao} classe="grande" fazer=${recarregarTudo}>Já terminei no computador<//></div></main>`;

  if (!noFim && inicio.pode_terminal && papel !== 'principal') return html`<${QualComputador} papel=${papel} mudar=${mudarPapel} />`;

  async function continuar() {
    const problema = conferir(n, d, inicio.termos);
    mudarErro(problema);
    if (problema) return;
    if (n < 5) return mudarPasso(n + 1);
    try {
      const r = await api('/instalar', { aceite: d.aceite ? inicio.termos : undefined, nome_restaurante: d.nome.trim(), qtd_mesas: Number(d.mesas), origem_rua: d.rua.trim(), origem_numero: d.numero.trim(), origem_bairro: d.bairro.trim(), loja_telefone: d.telefone, loja_cep: d.cep, loja_complemento: d.complemento.trim(), loja_cidade: d.cidade.trim(), loja_uf: d.uf, tipo_loja: d.tipo, nome_loja: d.tipo === 'unica' ? '' : d.loja.trim(), usuario: d.usuario, senha: d.senha,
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
      <ol aria-label="Passos">${PASSOS.map(([nome], i) => html`<li class=${i + 1 < n ? 'feito' : ''} aria-current=${i + 1 === n ? 'step' : undefined}><span class="instalacao-numero">${i + 1 < n ? html`<${Icone} nome="certo" t="1.05" />` : i + 1}</span>${nome}</li>`)}</ol>
    </header>
    <main class="tela instalacao-tela" ref=${meio}>
      <div class="tela-topo"><p class="suave forte">Passo ${n} de 6</p><h2 tabindex="-1">${titulo}</h2><p class="suave">${texto}</p></div>
      ${n === 6 ? html`<${Celulares} provisorias=${provisorias} />` : html`<form class="instalacao-form" onSubmit=${(e) => e.preventDefault()}>
        <div class="tela-meio" key=${n}><div class="coluna" style="gap:1rem">
          ${n === 1 && html`<${Computador} d=${d} poe=${poe} termos=${inicio.termos} />
            <div><button type="button" class="botao claro" onClick=${() => abrirRestaurar(true)}><${Icone} nome="copia" t="1.15" />Já tenho uma cópia de segurança</button></div>`}
          ${n === 2 && html`<div class="cartao instalacao-dois"><${Campo} nome="Nome do restaurante" valor=${d.nome} mudar=${poe('nome')} maxlength="80" autocomplete="off" />
            <${Campo} nome="Quantas mesas?" ajuda="Não usa mesas? Coloque 1 e desligue depois em Ajustes." valor=${d.mesas} mudar=${poe('mesas')} inputmode="numeric" maxlength="3" autocomplete="off" />
              <${CampoFormato} formato="telefone" nome="Telefone da loja" valor=${d.telefone} mudar=${poe('telefone')} /></div>
            <div class="cartao coluna"><div><h3>Onde fica o restaurante?</h3><p class="suave">As entregas saem daqui. Serve para medir a distância até o cliente.</p></div>
              <div class="instalacao-dois"><${Campo} nome="Rua" valor=${d.rua} mudar=${poe('rua')} maxlength="120" autocomplete="off" /><${CampoFormato} formato="cep" nome="CEP" ajuda="Se não souber, deixe vazio." valor=${d.cep} mudar=${poe('cep')} /></div>
              <div class="instalacao-dois"><${Campo} nome="Número" valor=${d.numero} mudar=${poe('numero')} maxlength="20" autocomplete="off" /><${Campo} nome="Bairro" valor=${d.bairro} mudar=${poe('bairro')} maxlength="80" autocomplete="off" /><${Campo} nome="Complemento" ajuda="Pode deixar vazio." valor=${d.complemento} mudar=${poe('complemento')} maxlength="80" autocomplete="off" /></div>
              <div class="instalacao-dois"><${Campo} nome="Cidade" valor=${d.cidade} mudar=${poe('cidade')} maxlength="80" autocomplete="off" /><${Lista} nome="Estado" valor=${d.uf} mudar=${poe('uf')} opcoes=${[['', 'Escolha'], ...ESTADOS.map((e) => [e, e])]} /></div></div>
            <div class="cartao coluna" role="group" aria-label="Tem mais de uma loja?"><div><h3>Tem mais de uma loja?</h3><p class="suave">A matriz vê as vendas de todas. Cada loja continua vendendo mesmo sem internet.</p></div>
              <div class="instalacao-tres">${[['unica', 'Não, só esta'], ['matriz', 'Sim, esta é a matriz'], ['filial', 'Sim, esta é uma filial']].map(([v, nome]) => html`<button type="button" class="escolha" aria-pressed=${d.tipo === v} onClick=${() => poe('tipo')(v)}>${nome}</button>`)}</div>
              ${d.tipo !== 'unica' && html`<${Campo} nome="Nome desta loja" ajuda="Para saber qual é qual. Exemplo: Centro." valor=${d.loja} mudar=${poe('loja')} maxlength="60" autocomplete="off" /><p class="suave">${d.tipo === 'matriz' ? 'Depois de terminar, crie as filiais em Ajustes, Matriz e filiais.' : 'Depois de terminar, cole o código da matriz em Ajustes, Matriz e filiais.'}</p>`}</div>`}
          ${n === 3 && html`<${SenhaAdmin} d=${d} poe=${poe} />`}
          ${n === 4 && html`<${Impressoras} d=${d} poe=${poe} />`}
          ${n === 5 && html`<div class="instalacao-dois"><button type="button" class="escolha instalacao-opcao" aria-pressed=${d.exemplo} onClick=${() => poe('exemplo')(true)}><${Icone} nome="cardapio" t="2" /><span>Cardápio de exemplo<small>Lanches, pratos e bebidas com preços inventados. Bom para conhecer o sistema.</small></span></button>
            <button type="button" class="escolha instalacao-opcao" aria-pressed=${!d.exemplo} onClick=${() => poe('exemplo')(false)}><${Icone} nome="mais" t="2" /><span>Cardápio vazio<small>Você cadastra os seus produtos do zero.</small></span></button></div>`}
        </div></div>
        <div class="tela-pe">${erro && html`<p class="aviso erro" role="alert" style="margin-bottom:.6rem">${erro}</p>`}
          <div class="instalacao-pe">${n > 1 && html`<button type="button" class="botao claro grande" onClick=${voltar}><${Icone} nome="voltar" t="1.15" />Voltar</button>`}<${Acao} tipo="submit" classe="grande" fazer=${continuar}>${n === 5 ? 'Salvar e continuar' : 'Continuar'}<//></div></div>
      </form>`}
    </main>
    ${restaurar && html`<${Restaurar} fechar=${() => abrirRestaurar(false)} />`}</div>`;
}

// Confere o passo antes de seguir. Devolve o problema em português, ou '' se está tudo certo.
function conferir(n, d, termos) {
  if (n === 1 && termos && !d.aceite) return 'Para continuar, marque que você leu e aceita os termos de uso.';
  if (n === 2 && !d.nome.trim()) return 'Escreva o nome do restaurante.';
  if (n === 2 && !(/^\d+$/.test(d.mesas) && +d.mesas >= 1 && +d.mesas <= 300)) return 'Escreva quantas mesas tem, de 1 a 300.';
  if (n === 2 && Formatos.problema('telefone', d.telefone)) return Formatos.problema('telefone', d.telefone) + '.';
  if (n === 2 && !d.rua.trim()) return 'Escreva a rua do restaurante.';
  if (n === 2 && !d.numero.trim()) return 'Escreva o número do restaurante. Se não tem, escreva S/N.';
  if (n === 2 && !d.bairro.trim()) return 'Escreva o bairro do restaurante.';
  if (n === 2 && Formatos.problema('cep', d.cep)) return Formatos.problema('cep', d.cep) + '.';
  if (n === 2 && !d.cidade.trim()) return 'Escreva a cidade do restaurante.';
  if (n === 2 && !d.uf) return 'Escolha o estado.';
  if (n === 2 && d.tipo !== 'unica' && !d.loja.trim()) return 'Escreva o nome desta loja. Exemplo: Centro.';
  if (n === 3) return d.usuario.trim().length < 2 ? 'Escolha o usuário do Admin.' : problemaSenha(d.senha, d.senha2);
  if (n === 4 && d.caixa === NA_REDE && !ipCerto(d.caixaIp)) return 'Confira o endereço da impressora do caixa. Exemplo: 192.168.0.50';
  if (n === 4 && d.cozinha === NA_REDE && !ipCerto(d.cozinhaIp)) return 'Confira o endereço da impressora da cozinha. Exemplo: 192.168.0.50';
  return '';
}
const ipCerto = (ip) => /^\d{1,3}(\.\d{1,3}){3}$/.test(ip.trim()) && ip.trim().split('.').every((x) => +x <= 255);
// O servidor espera o nome da impressora, ou rede:192.168.0.50, ou vazio
const impressora = (escolha, ip) => (escolha === NA_REDE ? 'rede:' + ip.trim() : escolha);

// ---------- Antes do passo 1: principal ou terminal? ----------
function QualComputador({ papel, mudar }) {
  const opcao = (v, icone, nome, ajuda) => html`<button type="button" class="escolha instalacao-opcao" onClick=${() => mudar(v)}><${Icone} nome=${icone} t="2" /><span>${nome}<small>${ajuda}</small></span></button>`;
  return html`<div class="instalacao"><style>${ESTILO}</style>
    <header class="instalacao-lado"><h1>Vamos preparar este computador</h1></header>
    ${papel === 'terminal' ? html`<${Terminal} voltar=${() => mudar('')} />` : html`<main class="tela instalacao-tela"><div class="tela-topo"><h2>O que é este computador?</h2><p class="suave">Cada restaurante tem um computador principal. Os outros são terminais.</p></div>
      <div class="tela-meio"><div class="coluna" style="max-width:44rem">${opcao('principal', 'loja', 'É o principal', 'Guarda as vendas, o cardápio e os clientes. Fica ligado enquanto o restaurante trabalha. Se é o seu primeiro computador, escolha este.')}
        ${opcao('terminal', 'computador', 'É um terminal', 'Usa os dados do computador principal, pela rede. Serve para a gerência, no escritório, ou para um segundo caixa.')}</div></div></main>`}</div>`;
}

// Acha o computador principal na rede e passa a abrir as telas dele
function Terminal({ voltar }) {
  const [lista, porLista] = useState(null), [endereco, mudar] = useState(''), [uso, usar] = useState('retaguarda'), [erro, porErro] = useState(''), [pronto, terminar] = useState(false);
  const procurar = async () => { porErro(''); porLista(null); try { const l = await api('/instalar/principais'); porLista(l); if (l.length === 1) mudar(l[0].endereco); } catch (e) { porLista([]); porErro(e.message); } };
  useEffect(() => { procurar(); }, []);
  const digitado = lista?.some((x) => x.endereco === endereco) ? '' : endereco;
  const ligar = async () => { porErro(''); if (!endereco.trim()) return porErro('Escolha o computador principal, ou digite o endereço dele.'); try { await api('/instalar/terminal', { endereco, uso }); terminar(true); } catch (e) { porErro(e.message); } };
  if (pronto) return html`<main class="tela instalacao-tela"><div class="centro" role="status">Pronto. Abrindo as telas do computador principal...</div></main>`;
  return html`<main class="tela instalacao-tela"><div class="tela-topo"><h2>Ligar no computador principal</h2><p class="suave">Ele precisa estar ligado, com o programa aberto e na mesma rede.</p></div>
    <form class="instalacao-form" onSubmit=${(e) => e.preventDefault()}><div class="tela-meio"><div class="coluna">
      <div class="cartao coluna" role="group" aria-label="Computador principal"><h3>Qual é o principal?</h3>
        ${!lista ? html`<p role="status">Procurando na rede...</p>` : lista.length ? lista.map((x) => html`<button key=${x.endereco} type="button" class="escolha instalacao-opcao" style="padding:.8rem 1rem" aria-pressed=${endereco === x.endereco} onClick=${() => { porErro(''); mudar(x.endereco); }}><${Icone} nome="loja" t="1.6" /><span>${x.nome}${x.loja && `, ${x.loja}`}<small>${x.endereco.replace('http://', '')}</small></span></button>`)
          : html`<p class="aviso">Não achei nenhum. No computador principal, abra Ajustes, Celulares e toque em Liberar no Windows. Depois procure de novo aqui.</p>`}
        ${lista && html`<div><${Acao} classe="claro" fazer=${procurar}>Procurar de novo<//></div>`}
        <${Campo} nome="Ou digite o endereço" ajuda="Aparece no computador principal, em Ajustes, Computadores. Exemplo: 192.168.0.10" valor=${digitado} mudar=${(v) => { porErro(''); mudar(v); }} maxlength="200" autocomplete="off" spellcheck=${false} /></div>
      <div class="cartao coluna" role="group" aria-label="Para que vai servir?"><h3>Para que vai servir?</h3><div class="instalacao-dois">
        ${[['retaguarda', 'grafico', 'Só retaguarda', 'Relatórios, estoque, clientes e ajustes. Sem telas de venda.'], ['completo', 'dinheiro', 'Vendas e gerência', 'Um segundo caixa. Imprime nas impressoras do computador principal.']].map(([v, icone, nome, ajuda]) => html`<button type="button" class="escolha instalacao-opcao" aria-pressed=${uso === v} onClick=${() => usar(v)}><${Icone} nome=${icone} t="1.7" /><span>${nome}<small>${ajuda}</small></span></button>`)}</div></div></div></div>
    <div class="tela-pe">${erro && html`<p class="aviso erro" role="alert" style="margin-bottom:.6rem">${erro}</p>`}<div class="instalacao-pe"><button type="button" class="botao claro grande" onClick=${voltar}><${Icone} nome="voltar" t="1.15" />Voltar</button><${Acao} tipo="submit" classe="grande" fazer=${ligar}>Usar como terminal<//></div></div></form></main>`;
}

// ---------- Passo 1 ----------
const Computador = ({ d, poe, termos }) => html`
  <div class="instalacao-tres">${[['loja', 'Tudo fica aqui', 'Cardápio, vendas e clientes ficam guardados neste computador.'], ['copia', 'Cópia de segurança', 'O programa faz uma por dia, sozinho.'], ['celular', 'Celulares', 'Os garçons usam o Wi-Fi do restaurante.']].map(([icone, a, b]) => html`<div class="cartao"><${Icone} nome=${icone} t="1.7" /><div><h3>${a}</h3><p class="suave">${b}</p></div></div>`)}</div>
  ${termos && html`<div class="cartao linha quebra"><label class="instalacao-aceite"><input type="checkbox" checked=${d.aceite} onChange=${(e) => poe('aceite')(e.target.checked)} />Li e aceito os termos de uso</label>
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
  return html`<${Janela} titulo="Usar uma cópia de segurança" fechar=${fechar} pe=${html`<${Acao} tipo="submit" form="instalacao-copia" classe="grande largo" fazer=${enviar}>Trazer os meus dados<//>`}><form id="instalacao-copia" class="coluna" onSubmit=${(e) => e.preventDefault()}>
    <${Campo} nome="Onde está o arquivo?" ajuda="Clique no arquivo com o botão direito, escolha “Copiar como caminho” e cole aqui." valor=${arquivo} mudar=${mudarArquivo} maxlength="500" autocomplete="off" />
    <${Campo} nome="Senha da cópia" ajuda="Se a cópia não tem senha, deixe vazio." type="password" valor=${senha} mudar=${mudarSenha} maxlength="100" autocomplete="off" />
    ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}</form><//>`;
}

// ---------- Passo 3 ----------
const SenhaAdmin = ({ d, poe }) => html`<div class="cartao coluna"><${CampoUsuario} nome="Usuário do Admin" ajuda="É o que você digita para entrar. Pode ser o seu nome." valor=${d.usuario} mudar=${poe('usuario')} />
  <div class="instalacao-dois"><${CampoSenha} nome="Senha" ajuda=${REGRA_SENHA} valor=${d.senha} mudar=${poe('senha')} /><${CampoSenha} nome="Digite a senha de novo" valor=${d.senha2} mudar=${poe('senha2')} /></div></div>`;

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
    <div class="cartao instalacao-dois">${uma('Impressora do caixa', 'Imprime a conta e o comprovante.', 'caixa')}${uma('Impressora da cozinha', 'Imprime os pedidos.', 'cozinha')}</div>
    <div class="linha quebra"><span class="suave cresce" style="flex-basis:14rem">A impressora não aparece? Ligue o cabo e procure de novo.</span><${Acao} classe="claro" fazer=${recarregar}><${Icone} nome="impressora" t="1.15" />Procurar de novo<//></div>`;
}

// ---------- Passo 6 ----------
function Celulares({ provisorias }) {
  const { ir, recarregarTudo } = useApp();
  const { dados, erro, recarregar } = useDados('/celulares');
  const [liberado, mudarLiberado] = useState(false);
  const concluir = async () => { ir(''); await recarregarTudo(); };
  return html`<div class="tela-meio"><div class="coluna"><div class="instalacao-dois">
    ${provisorias && html`<section class="cartao coluna" aria-label="Senhas provisórias"><h3>Anote estas senhas</h3>
      <div class="linha quebra" style="gap:.6rem 2rem">${provisorias.map((p) => html`<div><div class="suave forte">Usuário: <b>${p.usuario}</b></div><div class="instalacao-pin">${p.senha}</div></div>`)}</div>
      <p>Servem só para entrar a primeira vez. Depois, cada um escolhe o seu usuário e a sua senha.</p>
      <p class="aviso">Elas aparecem só agora. Se perder, o Admin gera outra em Ajustes.</p></section>`}
    <section class="cartao coluna" aria-label="Conectar os celulares">
      ${!dados ? html`<${Espera} erro=${erro} />` : dados.qr ? html`<div class="linha quebra" style="gap:1rem;align-items:flex-start"><img class="instalacao-qr" src=${dados.qr} alt="QR code para abrir o sistema no celular" />
        <ol class="instalacao-meio-lista cresce" style="flex-basis:11rem"><li>Ligue o celular no Wi-Fi do restaurante.</li><li>Aponte a câmera para o quadrado.</li><li>${dados.apk ? 'Baixe o aplicativo e toque em “Já instalei, abrir agora”.' : 'Toque em “Usar no navegador”.'}</li><li>Digite o usuário e a senha.</li></ol></div>
        <p>Ou digite no navegador do celular: <b style="overflow-wrap:anywhere">${dados.enderecos[0]}/baixar</b></p>`
      : html`<p class="aviso">Este computador está sem rede. Ligue o Wi-Fi ou o cabo e procure de novo.</p><${Acao} classe="claro" fazer=${recarregar}>Procurar de novo<//>`}
      ${liberado ? html`<p class="forte" role="status">Pronto, os celulares estão liberados.</p>`
        : html`<div class="linha quebra" style="border-top:1px solid var(--fio);padding-top:.8rem"><span class="cresce" style="flex-basis:15rem">O celular não abriu? Libere aqui. Se o Windows perguntar, responda Sim.</span><${Acao} classe="claro" fazer=${async () => { await api('/celulares/liberar', {}); mudarLiberado(true); }}>Liberar os celulares<//></div>`}
    </section></div></div></div>
    <div class="tela-pe instalacao-pe"><${Acao} classe="grande" fazer=${concluir}>${provisorias ? 'Já anotei, começar a usar' : 'Começar a usar'}<//></div>`;
}
