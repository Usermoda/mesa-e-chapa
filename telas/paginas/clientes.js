// =====================================================================
// CLIENTES: procurar, corrigir, mexer nos endereços e atender a LGPD
// Em tela larga: a lista à esquerda e a ficha à direita. No celular, uma de cada vez.
// Também guarda a busca e a janela de cadastro, que o Delivery reaproveita.
// =====================================================================
import { html, useLayoutEffect, useState, useEffect, useRef, temTeclado, api, useDados, useApp, pode, reais, centavos, dataHora, telefone, semAcento, recado, Acao, Campo, CampoDinheiro, Lista, Confirmar, SimNao, Janela, Espera } from '/base.js';
import { Icone } from '/icones.js';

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
export function soTelefone(t) {
  const n = String(t || '').replace(/\D/g, '').replace(/^0+/, '');
  return n.length >= 12 && n.startsWith('55') ? n.slice(2) : n;
}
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
      : !lista.length ? html`<div class="vazio" role="status"><${Icone} nome="clientes" t="3" /><p>${ninguem ? `Ninguém encontrado com “${texto.trim()}”.` : 'Nenhum cliente ainda. O cadastro é feito no primeiro pedido de Delivery.'}</p></div>`
      : html`<div class="clientes-lista">${lista.map((c) => html`<button key=${c.id} type="button" class="clientes-cartao" aria-pressed=${c.id === escolhido} onClick=${() => escolher(c.id)}>
          <span class="forte">${c.nome}</span><span class="valor">${telefone(c.telefone)}</span>${c.endereco && html`<small>${c.endereco}</small>`}</button>`)}</div>`}
    ${lista?.length === 50 && html`<p class="suave" style="padding-top:.8rem">Aqui estão os 50 primeiros. Para achar os outros, digite o nome ou o telefone.</p>`}`;
}

// ---------- Janela de cadastro: cliente novo, endereço novo ou os dois ----------
// pessoa = { nome, telefone } mostra os campos do cliente; comEndereco mostra os do endereço.
// salvar({ nome, telefone, endereco }) grava; se der certo, quem chamou fecha a janela.
export function JanelaCadastro({ titulo, pessoa, comEndereco, botao, salvar, fechar }) {
  const { dados: bairros, erro, recarregar } = useDados(comEndereco ? '/bairros' : null);
  const [p, mudarP] = useState(pessoa || { nome: '', telefone: '' });
  const [e, mudarE] = useState({ apelido: '', rua: '', numero: '', bairro_id: '', complemento: '', referencia: '' });
  const [semBairro, mudarSemBairro] = useState(false);
  const campoP = (nome) => (valor) => mudarP((x) => ({ ...x, [nome]: valor }));
  const campo = (nome) => (valor) => mudarE((x) => ({ ...x, [nome]: valor }));
  const falta = pessoa && !p.nome.trim() ? 'Falta o nome' : pessoa && soTelefone(p.telefone).length < 10 ? 'Falta o telefone com DDD'
    : !comEndereco ? '' : !e.rua.trim() ? 'Falta a rua' : !e.numero.trim() ? 'Falta o número' : !e.bairro_id ? 'Escolha o bairro' : '';
  const gravar = () => salvar({ nome: p.nome, telefone: soTelefone(p.telefone), ...(comEndereco ? { endereco: { ...e, bairro_id: Number(e.bairro_id) } } : {}) });
  return html`<${Janela} titulo=${titulo} fechar=${fechar} largura="42rem" pe=${html`<${Acao} classe="grande largo" disabled=${!!falta} fazer=${gravar}>${falta || botao}<//>`}>
    <style>.cadastro-campos { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); gap: .8rem; align-items: start; }</style>
    ${pessoa && html`<div class="cadastro-campos">
      <${Campo} nome="Nome do cliente" valor=${p.nome} mudar=${campoP('nome')} maxlength="80" autocomplete="off" autofocus=${!pessoa.nome} />
      <${Campo} nome="Telefone com DDD" type="tel" valor=${p.telefone} mudar=${campoP('telefone')} placeholder="51 90000-0000" autocomplete="off" autofocus=${!!pessoa.nome} /></div>`}
    ${comEndereco && (!bairros ? html`<${Espera} erro=${erro} />` : html`<div class="cadastro-campos">
      <${Campo} nome="Rua" valor=${e.rua} mudar=${campo('rua')} maxlength="120" autocomplete="off" />
      <${Campo} nome="Número" valor=${e.numero} mudar=${campo('numero')} maxlength="20" autocomplete="off" />
      <${Lista} nome="Bairro" valor=${e.bairro_id} mudar=${campo('bairro_id')} opcoes=${[['', 'Escolha o bairro'], ...bairros.map((b) => [b.id, `${b.nome}: ${reais(b.taxa)}`])]} />
      <button type="button" class="botao claro" style="align-self:end" aria-expanded=${semBairro} onClick=${() => mudarSemBairro(!semBairro)}>O bairro não está na lista</button></div>
      ${semBairro && html`<${NovoBairro} bairros=${bairros} pronto=${async (id) => { await recarregar(); campo('bairro_id')(id); mudarSemBairro(false); }} />`}
      <div class="cadastro-campos">
      <${Campo} nome="Complemento" valor=${e.complemento} mudar=${campo('complemento')} maxlength="80" placeholder="Ex.: apto 2" autocomplete="off" />
      <${Campo} nome="Ponto de referência" valor=${e.referencia} mudar=${campo('referencia')} maxlength="120" placeholder="Ex.: casa azul" autocomplete="off" />
      <${Campo} nome="Nome deste endereço" valor=${e.apelido} mudar=${campo('apelido')} maxlength="30" placeholder="Ex.: Casa, Trabalho" autocomplete="off" /></div>`)}<//>`;
}

// Criar um bairro na hora. Só gestor e admin podem: o atendente vê um aviso.
function NovoBairro({ bairros, pronto }) {
  const { eu } = useApp();
  const [nome, mudarNome] = useState(''); const [taxa, mudarTaxa] = useState('');
  if (!pode(eu, 'gestor')) return html`<p class="aviso" role="status">Chame o gestor. Só ele pode colocar um bairro novo e a taxa de entrega.</p>`;
  const criar = async () => {
    const igual = bairros.find((b) => semAcento(b.nome) === semAcento(nome.trim()));
    if (igual) { recado(`${igual.nome} já está na lista. A taxa é ${reais(igual.taxa)}.`); return pronto(igual.id); }
    const { id } = await api('/cadastro/bairros', { nome, taxa: centavos(taxa) });
    await pronto(id);
  };
  return html`<div class="coluna" role="group" aria-label="Bairro novo" style="background:var(--fundo);border-radius:var(--raio);padding:.9rem">
    <div class="cadastro-campos"><${Campo} nome="Nome do bairro novo" valor=${nome} mudar=${mudarNome} maxlength="80" autocomplete="off" />
    <${CampoDinheiro} nome="Taxa de entrega" ajuda="Se a entrega é grátis, digite 0" valor=${taxa} mudar=${mudarTaxa} /></div>
    <${Acao} classe="claro" disabled=${!nome.trim() || centavos(taxa) === null} fazer=${criar}>Salvar bairro<//>
  </div>`;
}

// ---------- Tela ----------
export function Clientes() {
  const [aberto, abrir] = useState(null); // id do cliente que está na ficha
  const busca = useBuscaClientes();
  return html`<div class=${'clientes ' + (aberto ? 'com-ficha' : 'sem-ficha')}><style>${ESTILO}</style>
    <section class="tela clientes-lado" aria-label="Lista de clientes">
      <div class="tela-topo"><h1 style="flex:1 0 100%">Clientes</h1><${CampoBusca} busca=${busca} escolher=${abrir} /></div>
      <div class="tela-meio"><${ListaClientes} busca=${busca} escolhido=${aberto} escolher=${abrir} /></div>
    </section>
    <section class="tela clientes-ficha" aria-label="Ficha do cliente">
      ${aberto ? html`<${Ficha} key=${aberto} id=${aberto} voltar=${() => abrir(null)} />`
        : html`<div class="vazio" style="height:100%"><${Icone} nome="pessoa" t="3" /><p>Toque em um cliente para ver o cadastro e os endereços.</p></div>`}
    </section></div>`;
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
        <${Campo} nome="Telefone com DDD" type="tel" valor=${v.telefone} mudar=${(x) => editar({ ...v, telefone: x })} autocomplete="off" />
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
        <${SimNao} nome="Aceita receber ofertas?" ajuda="Se não, ele nunca aparece em Quem chamar." valor=${!!c.ofertas} mudar=${tentar(async () => { await api(`/clientes/${id}/ofertas`, { quer: !c.ofertas }); await recarregar(); })} />
      </section>`}
      ${pode(eu, 'gestor') && html`<section class="cartao coluna"><h3>Se o cliente pedir os dados dele</h3>
        <p class="suave">Pela lei (LGPD), o cliente pode pedir uma cópia dos dados ou pedir para apagar. Entregue o arquivo só para ele.</p>
        <${Acao} classe="claro largo" fazer=${baixar}><${Icone} nome="baixar" t="1.15" />Baixar os dados do cliente<//>
        <button type="button" class="botao perigo largo" onClick=${() => pedirApagar(true)}><${Icone} nome="lixo" t="1.15" />Apagar cadastro</button>
      </section>`}
    </div>
    <div class="tela-pe"><${Acao} classe="grande largo" disabled=${!edicao || !v.nome.trim()} fazer=${salvar}>Salvar<//></div>
    ${novoEndereco && html`<${JanelaCadastro} titulo="Endereço novo" comEndereco botao="Salvar este endereço" salvar=${guardarEndereco} fechar=${() => mostrarNovo(false)} />`}
    ${apagarEnd && html`<${Confirmar} titulo="Apagar este endereço?" texto=${`${apagarEnd.apelido}: ${enderecoEmLinha(apagarEnd)}`} botao="Apagar endereço" fechar=${() => pedirApagarEnd(null)}
      fazer=${tentar(async () => { await api(`/clientes/${id}/enderecos/${apagarEnd.id}`, null, 'DELETE'); await recarregar(); recado('Endereço apagado.'); })} />`}
    ${apagar && html`<${Confirmar} titulo="Apagar este cadastro?" texto=${`O nome, o telefone e os endereços de ${c.nome} serão apagados. Não dá para desfazer. As vendas continuam nos relatórios, sem o nome.`} botao="Apagar para sempre" fechar=${() => pedirApagar(false)}
      fazer=${tentar(async () => { await api('/clientes/' + id, null, 'DELETE'); recado('Cadastro apagado.'); voltar(); })} />`}`;
}
