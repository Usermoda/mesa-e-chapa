// =====================================================================
// CLIENTES: procurar, corrigir, mexer nos endereços e atender a LGPD
// Em tela larga: a lista à esquerda e a ficha à direita. No celular, uma de cada vez.
// Também guarda a busca e a janela de cadastro, que o Delivery reaproveita.
// =====================================================================
import { html, useLayoutEffect, useState, useEffect, useRef, temTeclado, api, useDados, useApp, pode, reais, centavos, dataHora, telefone, semAcento, recado, Acao, Campo, CampoFormato, CampoDinheiro, Lista, Confirmar, SimNao, Janela, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { AcharBairro, TaxaPorKm } from '/paginas/rua.js';

const ESTILO = `
.clientes { height: 100%; display: grid; grid-template-columns: clamp(17rem, 32vw, 25rem) minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); }
.clientes-lado { border-right: 1px solid var(--fio); }
.clientes-ficha .tela-meio { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr)); gap: 1rem; align-content: start; padding-top: .5rem; }
.clientes-ficha .tela-topo { justify-content: flex-start; flex-wrap: nowrap; min-height: 4.2rem; }
.clientes-endereco { display: flex; gap: .7rem; align-items: flex-start; border-bottom: 1px solid var(--fio); padding-bottom: .8rem; overflow-wrap: anywhere; }
.clientes-so-pequena { display: none; }
@media (max-width: 760px) { .clientes { grid-template-columns: minmax(0, 1fr); } .clientes-lado { border-right: 0; } .clientes.com-ficha > .clientes-lado, .clientes.sem-ficha > .clientes-ficha { display: none; } .clientes-so-pequena { display: flex; } }`;

// Estilo da lista de clientes, que aparece aqui e no Delivery
const ESTILO_LISTA = html`<style>
.clientes-lista { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 15.5rem), 1fr)); gap: .6rem; align-content: start; }
.clientes-cartao { font: inherit; color: inherit; text-align: left; cursor: pointer; background: #FFF; border: 1.5px solid var(--fio); border-radius: 14px; box-shadow: var(--sombra); padding: .7rem .9rem; display: flex; flex-direction: column; gap: .1rem; overflow-wrap: anywhere; line-height: 1.25; }
.clientes-cartao:hover { border-color: var(--cor); } .clientes-cartao[aria-pressed="true"] { border-color: var(--cor); background: var(--cor-clara); }
.clientes-cartao small { font-size: .92rem; color: var(--suave); }</style>`;

// Deixa só os números do telefone. "+55 (51) 90000-0000" e "051 90000-0000" viram "51900000000"
export const soTelefone = (t) => Formatos.limpar('telefone', t);
// '' = telefone certo. Vazio também é um problema aqui
export const problemaTelefone = (t) => (soTelefone(t) ? Formatos.problema('telefone', t) : 'Falta o telefone com DDD');
// O que foi digitado na busca é um telefone? (só números e sinais, nenhuma letra)
export const pareceTelefone = (t) => /\d/.test(t) && /^[\d\s()+.-]+$/.test(t);

// Endereço escrito em uma linha só
export const enderecoEmLinha = (e) => [`${e.rua}, ${e.numero}`, e.complemento, e.bairro].filter(Boolean).join(' - ');

// ---------- Procurar por nome ou telefone, num campo só ----------
// const busca = useBuscaClientes();   busca.texto, busca.lista (undefined enquanto carrega), busca.ninguem
export function useBuscaClientes() {
  const [texto, mudarTexto] = useState('');
  const [q, mudarQ] = useState(''); // o que já foi procurado: espera a pessoa parar de digitar
  const limpo = pareceTelefone(texto) ? soTelefone(texto) : texto.trim();
  useEffect(() => { const t = setTimeout(() => mudarQ(limpo), 250); return () => clearTimeout(t); }, [limpo]);
  const { dados, erro } = useDados('/clientes?q=' + encodeURIComponent(q));
  // Enquanto a busca nova não chega, a lista anterior continua na tela, sem piscar
  const anterior = useRef(); if (dados) anterior.current = dados;
  return { texto, mudarTexto, erro, lista: dados || anterior.current, pronta: q === limpo && !!dados, ninguem: !!limpo && q === limpo && dados?.length === 0 };
}
// Quem procurou um telefone ou um nome sem cadastro não precisa digitar de novo
export function pessoaDaBusca(busca) {
  const digitado = busca.ninguem ? busca.texto.trim() : '';
  return pareceTelefone(digitado) ? { nome: '', telefone: Formatos.digitar('telefone', digitado).texto } : { nome: digitado, telefone: '' };
}
// Enter escolhe o cliente quando só um foi encontrado. Com mais de um, vai para o primeiro da lista: as setas andam e Enter escolhe.
export function CampoBusca({ busca, escolher }) {
  const campo = useRef(), [esperando, esperar] = useState(false); // apertou Enter antes de a busca terminar
  useLayoutEffect(() => { if (temTeclado()) campo.current?.focus(); }, []);
  useEffect(() => {
    if (!esperando || !busca.pronta) return; esperar(false);
    if (busca.lista.length === 1) escolher(busca.lista[0].id); else document.querySelector('.clientes-cartao')?.focus();
  }, [esperando, busca.pronta]);
  return html`<div class="campo procurar"><${Icone} nome="busca" /><input ref=${campo} type="search" onKeyDown=${(e) => { if (e.key === 'Enter' && busca.texto.trim()) { e.preventDefault(); esperar(true); } }} aria-label="Procurar cliente" placeholder="Nome ou telefone" autocomplete="off" value=${busca.texto} onInput=${(e) => busca.mudarTexto(e.target.value)} /></div>`;
}

export function ListaClientes({ busca, escolhido, escolher }) {
  const { lista, erro, ninguem, texto } = busca;
  return html`${ESTILO_LISTA}${erro && html`<p class="aviso erro" role="alert" style="margin-bottom:.6rem">${erro}</p>`}
    ${!lista ? !erro && html`<${Espera} />`
      : !lista.length ? html`<div class="vazio" role="status"><${Icone} nome="clientes" t="3" /><p>${ninguem ? `Ninguém encontrado com “${texto.trim()}”.` : 'Nenhum cliente ainda.'}</p></div>`
      : html`<div class="clientes-lista">${lista.map((c) => html`<button key=${c.id} type="button" class="clientes-cartao" aria-pressed=${c.id === escolhido} onClick=${() => escolher(c.id)}>
          <span class="forte">${c.nome}</span><span class="valor">${telefone(c.telefone)}</span>${c.endereco && html`<small>${c.endereco}</small>`}</button>`)}</div>`}
    ${lista?.length === 50 && html`<p class="suave" style="padding-top:.8rem">Aqui estão os 50 primeiros. Para achar os outros, digite o nome ou o telefone.</p>`}`;
}

// ---------- Janela de cadastro: cliente novo, endereço novo ou os dois ----------
// pessoa = { nome, telefone } mostra os campos do cliente; comEndereco mostra os do endereço.
// semPressa deixa o endereço para depois: ou preenche tudo, ou deixa a rua, o número e o bairro vazios.
// salvar({ nome, telefone, endereco }) grava; se der certo, quem chamou fecha a janela.
export function JanelaCadastro({ titulo, pessoa, comEndereco, semPressa, botao, salvar, fechar }) {
  const { dados: bairros, erro, recarregar } = useDados(comEndereco ? '/bairros' : null);
  const [p, mudarP] = useState({ nome: '', telefone: '', ofertas: false, ...pessoa });
  const [e, mudarE] = useState({ apelido: '', rua: '', numero: '', bairro_id: '', complemento: '', referencia: '' });
  const [semBairro, mudarSemBairro] = useState(null); // null = fechado; { nome, cidade } = cadastrar um bairro na hora
  const aMao = useRef(false), foiAMao = (sim) => { aMao.current = sim; }; // a pessoa escolheu o bairro: o programa não troca mais sozinho
  const campoP = (nome) => (valor) => mudarP((x) => ({ ...x, [nome]: valor }));
  const campo = (nome) => (valor) => mudarE((x) => ({ ...x, [nome]: valor }));
  // O mapa achou o bairro da rua. Bairro sem cadastro: já abre o cadastro dele, para pôr a taxa
  const doMapa = (o, sozinho) => {
    if (sozinho && aMao.current) return;
    if (!sozinho) { foiAMao(true); campo('rua')(o.rua); }
    campo('bairro_id')(o?.id || ''); mudarSemBairro((x) => (o && !o.id ? { nome: o.bairro, cidade: o.cidade, doMapa: true } : x?.doMapa || !sozinho ? null : x));
  };
  const semEndereco = !comEndereco || (semPressa && !Object.values(e).some((x) => String(x).trim()));
  const escolhido = bairros?.find((b) => String(b.id) === String(e.bairro_id));
  const falta = pessoa && !p.nome.trim() ? 'Falta o nome' : pessoa && problemaTelefone(p.telefone) ? problemaTelefone(p.telefone)
    : semEndereco ? '' : !e.rua.trim() ? 'Falta a rua' : !e.numero.trim() ? 'Falta o número' : !e.bairro_id ? 'Escolha o bairro' : '';
  const gravar = () => salvar({ nome: p.nome, telefone: soTelefone(p.telefone), ofertas: p.ofertas, ...(!semEndereco ? { endereco: { ...e, bairro_id: Number(e.bairro_id) } } : {}) });
  return html`<${Janela} titulo=${titulo} fechar=${fechar} largura="42rem" pe=${html`<${Acao} classe="grande largo" disabled=${!!falta} fazer=${gravar}>${falta || botao}<//>`}>
    <style>.cadastro-campos { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); gap: .8rem; align-items: start; }</style>
    ${pessoa && html`<div class="cadastro-campos">
      <${Campo} nome="Nome do cliente" valor=${p.nome} mudar=${campoP('nome')} maxlength="80" autocomplete="off" autofocus=${!pessoa.nome} />
      <${CampoFormato} formato="telefone" nome="Telefone com DDD" valor=${p.telefone} mudar=${campoP('telefone')} autofocus=${!!pessoa.nome} /></div>
      <${SimNao} nome="Aceita receber ofertas?" ajuda="Pergunte ao cliente. Só marque Sim se ele aceitar receber mensagens no WhatsApp." valor=${p.ofertas} mudar=${campoP('ofertas')} />`}
    ${semPressa && html`<h3 style="padding-top:.4rem">Endereço <span class="suave" style="font-weight:500">(pode deixar para depois)</span></h3>`}
    ${comEndereco && (!bairros ? html`<${Espera} erro=${erro} />` : html`<div class="cadastro-campos">
      <${Campo} nome="Rua" valor=${e.rua} mudar=${campo('rua')} maxlength="120" autocomplete="off" />
      <${Campo} nome="Número" valor=${e.numero} mudar=${campo('numero')} maxlength="20" autocomplete="off" />
      <${Lista} nome="Bairro" valor=${e.bairro_id} mudar=${(v) => { foiAMao(!!v); campo('bairro_id')(v); }} opcoes=${[['', 'Escolha o bairro'], ...bairros.map((b) => [b.id, `${b.rotulo}: ${b.por_km ? 'taxa por km' : reais(b.taxa)}`])]} />
      <button type="button" class="botao claro" style="align-self:end" aria-expanded=${!!semBairro} onClick=${() => mudarSemBairro(semBairro ? null : { nome: '', cidade: '' })}>O bairro não está na lista</button>
      <${AcharBairro} rua=${e.rua} numero=${e.numero} eEste=${(o) => o.id && String(o.id) === String(e.bairro_id)} escolher=${doMapa} /></div>
      ${escolhido?.por_km ? html`<${TaxaPorKm} bairro=${escolhido} rua=${e.rua} numero=${e.numero} />` : ''}
      ${semBairro && html`<${NovoBairro} key=${semBairro.nome + semBairro.cidade} inicial=${semBairro} bairros=${bairros} pronto=${async (id) => { await recarregar(); foiAMao(true); campo('bairro_id')(id); mudarSemBairro(null); }} />`}
      <div class="cadastro-campos">
      <${Campo} nome="Complemento" valor=${e.complemento} mudar=${campo('complemento')} maxlength="80" placeholder="Ex.: apto 2" autocomplete="off" />
      <${Campo} nome="Ponto de referência" valor=${e.referencia} mudar=${campo('referencia')} maxlength="120" placeholder="Ex.: casa azul" autocomplete="off" />
      <${Campo} nome="Nome deste endereço" valor=${e.apelido} mudar=${campo('apelido')} maxlength="30" placeholder="Ex.: Casa, Trabalho" autocomplete="off" /></div>`)}<//>`;
}

// Criar um bairro na hora. Só gestor e admin podem: o atendente vê um aviso.
function NovoBairro({ inicial, bairros, pronto }) {
  const { eu } = useApp();
  const [nome, mudarNome] = useState(inicial.nome), [taxa, mudarTaxa] = useState(''), [cidade, mudarCidade] = useState(inicial.cidade);
  const cidades = [...new Set([...bairros.map((b) => b.cidade), inicial.cidade])].filter(Boolean).sort();
  if (!pode(eu, 'gestor')) return html`<p class="aviso" role="status">${inicial.nome && `${inicial.nome} ainda não tem taxa. `}Chame o gestor. Só ele pode colocar um bairro novo e a taxa de entrega.</p>`;
  const criar = async () => {
    const igual = bairros.find((b) => b.cidade === cidade && semAcento(b.nome) === semAcento(nome.trim()));
    if (igual) { recado(`${igual.nome} já está na lista. A taxa é ${igual.por_km ? 'por km' : reais(igual.taxa)}.`); return pronto(igual.id); }
    const { id } = await api('/cadastro/bairros', { nome, taxa: centavos(taxa), cidade });
    await pronto(id);
  };
  return html`<div class="coluna" role="group" aria-label="Bairro novo" style="background:var(--fundo);border-radius:var(--raio);padding:.9rem">
    <div class="cadastro-campos"><${Campo} nome="Nome do bairro novo" valor=${nome} mudar=${mudarNome} maxlength="80" autocomplete="off" />
    ${cidades.length > 0 && html`<${Lista} nome="Cidade" valor=${cidade} mudar=${mudarCidade} opcoes=${[['', 'Cidade do restaurante'], ...cidades.map((c) => [c, c])]} />`}
    <${CampoDinheiro} nome="Taxa de entrega" ajuda="Se a entrega é grátis, digite 0" valor=${taxa} mudar=${mudarTaxa} /></div>
    <${Acao} classe="claro" disabled=${!nome.trim() || centavos(taxa) === null} fazer=${criar}>Salvar bairro<//>
  </div>`;
}

// ---------- Tela ----------
export function Clientes() {
  const [aberto, abrir] = useState(null); // id do cliente que está na ficha
  const [novo, mostrarNovo] = useState(false);
  const busca = useBuscaClientes();
  // Se o telefone já tem cadastro, abre o cadastro dele em vez de criar outro
  const adicionar = async (dados) => {
    const jaTem = await api('/clientes?telefone=1&q=' + encodeURIComponent(dados.telefone));
    const { id } = jaTem || await api('/clientes', dados);
    mostrarNovo(false); busca.mudarTexto(''); abrir(id);
    recado(jaTem ? `Este telefone já tem cadastro: ${jaTem.nome}. Confira a ficha.` : 'Cliente salvo.');
  };
  return html`<div class=${'clientes ' + (aberto ? 'com-ficha' : 'sem-ficha')}><style>${ESTILO}</style>
    <section class="tela clientes-lado" aria-label="Lista de clientes">
      <div class="tela-topo"><h1 style="flex:1 0 100%">Clientes</h1>
        <button type="button" class="botao largo" data-tecla="Alt+N" onClick=${() => mostrarNovo(true)}><${Icone} nome="novo-cliente" t="1.15" />Adicionar cliente</button>
        <${CampoBusca} busca=${busca} escolher=${abrir} /></div>
      <div class="tela-meio"><${ListaClientes} busca=${busca} escolhido=${aberto} escolher=${abrir} /></div>
    </section>
    <section class="tela clientes-ficha" aria-label="Ficha do cliente">
      ${aberto ? html`<${Ficha} key=${aberto} id=${aberto} voltar=${() => abrir(null)} />`
        : html`<div class="vazio" style="height:100%"><${Icone} nome="pessoa" t="3" /><p>Toque em um cliente para ver o cadastro e os endereços.</p></div>`}
    </section>
    ${novo && html`<${JanelaCadastro} titulo="Cliente novo" pessoa=${pessoaDaBusca(busca)} comEndereco semPressa botao="Salvar cliente" salvar=${adicionar} fechar=${() => mostrarNovo(false)} />`}</div>`;
}

function Ficha({ id, voltar }) {
  const { eu } = useApp();
  const { dados: c, erro, recarregar } = useDados('/clientes/' + id);
  const { dados: fid } = useDados('/fidelidade/cliente/' + id);
  const [edicao, editar] = useState(null);   // o que a pessoa está digitando; null = ainda não mexeu
  const [novoEndereco, mostrarNovo] = useState(false);
  const [apagarEnd, pedirApagarEnd] = useState(null);
  const [apagar, pedirApagar] = useState(false);
  const topo = (titulo) => html`<div class="tela-topo"><button type="button" class="botao claro redondo clientes-so-pequena" aria-label="Voltar para a lista" onClick=${voltar}><${Icone} nome="voltar" /></button><h2 class="cresce" style="font-size:1.4rem;overflow-wrap:anywhere">${titulo}</h2></div>`;
  if (!c) return html`${topo('Cliente')}<div class="tela-meio"><${Espera} erro=${erro} /></div>`;

  const v = edicao || { nome: c.nome, telefone: telefone(c.telefone) };
  // Cadastro antigo com o telefone em outro formato continua valendo: só confere se a pessoa mexer nele
  const falta = v.telefone !== telefone(c.telefone) && problemaTelefone(v.telefone);
  const salvar = async () => { await api('/clientes/' + id, { nome: v.nome, telefone: soTelefone(v.telefone) }); await recarregar(); editar(null); recado('Cadastro salvo.'); };
  const guardarEndereco = async ({ endereco }) => { await api(`/clientes/${id}/enderecos`, endereco); await recarregar(); mostrarNovo(false); recado('Endereço salvo.'); };
  // Mostra o erro com a pergunta já fechada
  const tentar = (fn) => async () => { try { await fn(); } catch (e) { recado(e.message, true); } };
  // Monta o arquivo aqui mesmo no aparelho e manda o navegador salvar
  const baixar = async () => {
    const dados = await api(`/clientes/${id}/exportar`);
    const endereco = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = endereco; a.download = `dados-do-cliente-${id}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(endereco), 10_000);
    recado('Arquivo salvo.');
  };

  return html`${topo(c.nome)}
    <div class="tela-meio">
      ${erro && html`<p class="aviso erro" role="alert" style="grid-column:1/-1">${erro}</p>`}
      <section class="cartao coluna"><h3>Nome e telefone</h3>
        <${Campo} nome="Nome" valor=${v.nome} mudar=${(x) => editar({ ...v, nome: x })} maxlength="80" autocomplete="off" />
        <${CampoFormato} formato="telefone" nome="Telefone com DDD" valor=${v.telefone} mudar=${(x) => editar({ ...v, telefone: x })} />
        <p class="suave">Cliente desde ${dataHora(c.criado_em).slice(0, 10)}</p>
      </section>
      <section class="cartao coluna"><h3>Endereços</h3>
        ${c.enderecos.length === 0 && html`<p class="suave">Nenhum endereço salvo.</p>`}
        ${c.enderecos.map((e) => html`<div key=${e.id} class="clientes-endereco"><${Icone} nome="lugar" /><div class="cresce"><b>${e.apelido}</b><br />${enderecoEmLinha(e)}${e.referencia && html`<div class="suave">${e.referencia}</div>`}</div>
          <button type="button" class="botao perigo redondo" aria-label=${'Apagar endereço ' + e.apelido} onClick=${() => pedirApagarEnd(e)}><${Icone} nome="lixo" t="1.15" /></button></div>`)}
        <button type="button" class="botao claro" onClick=${() => mostrarNovo(true)}><${Icone} nome="mais" t="1.15" />Colocar outro endereço</button>
      </section>
      ${fid && html`<section class="cartao coluna"><h3>Fidelidade</h3>
        ${fid.campanhas.map((x) => html`<p key=${x.id}>Fez <b>${x.feitos} de ${x.precisa}</b> pedidos. ${x.faltam === 1 ? 'Falta 1' : `Faltam ${x.faltam}`} para ganhar ${x.ganha}.</p>`)}
        ${fid.premios.map((x) => html`<div key=${x.codigo} class="linha"><${Icone} nome="presente" /><span class="cresce"><b>${x.texto}</b><br /><span class="suave">Código ${x.codigo}${x.vale_ate ? `, até ${dataHora(x.vale_ate).slice(0, 10)}` : ''}</span></span></div>`)}
        <${SimNao} nome="Aceita receber ofertas?" ajuda="Só marque Sim se ele aceitou. Se não, ele nunca aparece em Quem chamar." valor=${!!c.ofertas} mudar=${tentar(async () => { await api(`/clientes/${id}/ofertas`, { quer: !c.ofertas }); await recarregar(); })} />
      </section>`}
      ${pode(eu, 'gestor') && html`<section class="cartao coluna"><h3>Se o cliente pedir os dados dele</h3>
        <p class="suave">Pela lei (LGPD), o cliente pode pedir uma cópia dos dados ou pedir para apagar. Entregue o arquivo só para ele.</p>
        <${Acao} classe="claro largo" fazer=${baixar}><${Icone} nome="baixar" t="1.15" />Baixar os dados do cliente<//>
        <button type="button" class="botao perigo largo" onClick=${() => pedirApagar(true)}><${Icone} nome="lixo" t="1.15" />Apagar cadastro</button>
      </section>`}
    </div>
    <div class="tela-pe"><${Acao} classe="grande largo" disabled=${!edicao || !v.nome.trim() || !!falta} fazer=${salvar}>${falta || 'Salvar'}<//></div>
    ${novoEndereco && html`<${JanelaCadastro} titulo="Endereço novo" comEndereco botao="Salvar este endereço" salvar=${guardarEndereco} fechar=${() => mostrarNovo(false)} />`}
    ${apagarEnd && html`<${Confirmar} titulo="Apagar este endereço?" texto=${`${apagarEnd.apelido}: ${enderecoEmLinha(apagarEnd)}`} botao="Apagar endereço" fechar=${() => pedirApagarEnd(null)}
      fazer=${tentar(async () => { await api(`/clientes/${id}/enderecos/${apagarEnd.id}`, null, 'DELETE'); await recarregar(); recado('Endereço apagado.'); })} />`}
    ${apagar && html`<${Confirmar} titulo="Apagar este cadastro?" texto=${`O nome, o telefone e os endereços de ${c.nome} serão apagados. Não dá para desfazer. As vendas continuam nos relatórios, sem o nome.`} botao="Apagar para sempre" fechar=${() => pedirApagar(false)}
      fazer=${tentar(async () => { await api('/clientes/' + id, null, 'DELETE'); recado('Cadastro apagado.'); voltar(); })} />`}`;
}
