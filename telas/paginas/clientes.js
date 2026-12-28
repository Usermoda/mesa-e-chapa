// =====================================================================
// CLIENTES: procurar, corrigir, mexer nos endereços e atender a LGPD
// Também guarda o formulário de endereço, que o Delivery reaproveita.
// =====================================================================
import { html, useState, useEffect, api, useDados, useApp, pode, reais, centavos, dataHora, telefone, semAcento, recado, Acao, Campo, CampoDinheiro, Lista, Confirmar, Espera } from '/base.js';

// Deixa só os números do telefone. "+55 (51) 90000-0000" e "051 90000-0000" viram "51900000000"
export function soTelefone(t) {
  const n = String(t || '').replace(/\D/g, '').replace(/^0+/, '');
  return n.length >= 12 && n.startsWith('55') ? n.slice(2) : n;
}

// ---------- Formulário de endereço ----------
// salvar(endereco) recebe { apelido, rua, numero, bairro_id, complemento, referencia }
// "antes" são campos extras no começo; "impede" é um texto quando ainda falta algo fora daqui
export function FormEndereco({ salvar, botao = 'Salvar este endereço', antes, impede }) {
  const { dados: bairros, erro, recarregar } = useDados('/bairros');
  const [e, mudarE] = useState({ apelido: '', rua: '', numero: '', bairro_id: '', complemento: '', referencia: '' });
  const [semBairro, mudarSemBairro] = useState(false);
  const campo = (nome) => (valor) => mudarE((x) => ({ ...x, [nome]: valor }));
  const falta = impede || (!e.rua.trim() ? 'Falta a rua' : !e.numero.trim() ? 'Falta o número' : !e.bairro_id ? 'Escolha o bairro' : '');
  if (!bairros) return html`<${Espera} erro=${erro} />`;
  return html`<div class="coluna">${antes}
    <${Campo} nome="Rua" valor=${e.rua} mudar=${campo('rua')} maxlength="120" autocomplete="off" />
    <div class="linha" style="align-items:flex-start"><div style="flex:1 1 0;min-width:0"><${Campo} nome="Número" valor=${e.numero} mudar=${campo('numero')} maxlength="20" autocomplete="off" /></div>
      <div style="flex:1.6 1 0;min-width:0"><${Campo} nome="Complemento" valor=${e.complemento} mudar=${campo('complemento')} maxlength="80" placeholder="Ex.: apto 2" autocomplete="off" /></div></div>
    <${Lista} nome="Bairro" valor=${e.bairro_id} mudar=${campo('bairro_id')} opcoes=${[['', 'Escolha o bairro'], ...bairros.map((b) => [b.id, `${b.nome}: ${reais(b.taxa)}`])]} />
    <button type="button" class="botao claro" aria-expanded=${semBairro} onClick=${() => mudarSemBairro(!semBairro)}>O bairro não está na lista</button>
    ${semBairro && html`<${NovoBairro} bairros=${bairros} pronto=${async (id) => { await recarregar(); campo('bairro_id')(id); mudarSemBairro(false); }} />`}
    <${Campo} nome="Ponto de referência" valor=${e.referencia} mudar=${campo('referencia')} maxlength="120" placeholder="Ex.: casa azul" autocomplete="off" />
    <${Campo} nome="Nome deste endereço" valor=${e.apelido} mudar=${campo('apelido')} maxlength="30" placeholder="Casa" ajuda="Ex.: Casa, Trabalho" autocomplete="off" />
    <${Acao} classe="grande largo" disabled=${!!falta} fazer=${() => salvar({ ...e, bairro_id: Number(e.bairro_id) })}>${falta || botao}<//>
  </div>`;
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
  return html`<div class="coluna" role="group" aria-label="Bairro novo" style="border:2px solid var(--linha);border-radius:var(--raio);padding:.8rem">
    <${Campo} nome="Nome do bairro novo" valor=${nome} mudar=${mudarNome} maxlength="80" autocomplete="off" />
    <${CampoDinheiro} nome="Taxa de entrega" ajuda="Se a entrega é grátis, digite 0" valor=${taxa} mudar=${mudarTaxa} />
    <${Acao} disabled=${!nome.trim() || centavos(taxa) === null} fazer=${criar}>Salvar bairro<//>
  </div>`;
}

// Endereço escrito em uma linha só
export const enderecoEmLinha = (e) => [`${e.rua}, ${e.numero}`, e.complemento, e.bairro].filter(Boolean).join(' - ');

// ---------- Tela ----------
export function Clientes() {
  const [aberto, abrir] = useState(null); // id do cliente que está na tela
  const [texto, mudarTexto] = useState('');
  return aberto ? html`<${Ficha} key=${aberto} id=${aberto} voltar=${() => abrir(null)} />` : html`<${Busca} texto=${texto} mudarTexto=${mudarTexto} abrir=${abrir} />`;
}

function Busca({ texto, mudarTexto, abrir }) {
  // Espera a pessoa parar de digitar antes de procurar
  const [q, mudarQ] = useState(texto);
  useEffect(() => { const t = setTimeout(() => mudarQ(texto.trim()), 300); return () => clearTimeout(t); }, [texto]);
  const { dados, erro } = useDados('/clientes?q=' + encodeURIComponent(q));
  return html`<div class="coluna" style="max-width:50rem;margin:0 auto">
    <h1>Clientes</h1>
    <${Campo} nome="Procurar cliente" type="search" valor=${texto} mudar=${mudarTexto} placeholder="Nome ou telefone" autocomplete="off" />
    ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
    ${!dados && !erro && html`<${Espera} />`}
    ${dados?.length === 0 && html`<p class="cartao centro">${q ? 'Ninguém encontrado. Confira o nome ou o telefone.' : 'Nenhum cliente ainda. O cadastro é feito no primeiro pedido de Delivery.'}</p>`}
    ${dados?.map((c) => html`<button key=${c.id} type="button" class="escolha linha entre quebra" style="text-align:left;min-height:4rem;gap:.1rem .8rem" onClick=${() => abrir(c.id)}>
      <span style="font-size:1.15rem;overflow-wrap:anywhere">${c.nome}</span><span class="valor" style="font-weight:400">${telefone(c.telefone)}</span></button>`)}
    ${dados?.length === 50 && html`<p class="suave">Mostrando os 50 primeiros. Digite o nome para achar os outros.</p>`}
  </div>`;
}

function Ficha({ id, voltar }) {
  const { eu } = useApp();
  const { dados: c, erro, recarregar } = useDados('/clientes/' + id);
  const [edicao, editar] = useState(null);   // o que a pessoa está digitando; null = ainda não mexeu
  const [novoEndereco, mostrarNovo] = useState(false);
  const [apagarEnd, pedirApagarEnd] = useState(null);
  const [apagar, pedirApagar] = useState(false);
  const botaoVoltar = html`<button type="button" class="botao claro" onClick=${voltar}>Voltar para a busca</button>`;
  if (!c) return html`<div class="coluna">${botaoVoltar}<${Espera} erro=${erro} /></div>`;

  const v = edicao || { nome: c.nome, telefone: telefone(c.telefone) };
  const salvar = async () => { await api('/clientes/' + id, { nome: v.nome, telefone: soTelefone(v.telefone) }); await recarregar(); editar(null); recado('Cadastro salvo.'); };
  const guardarEndereco = async (e) => { await api(`/clientes/${id}/enderecos`, e); await recarregar(); mostrarNovo(false); recado('Endereço salvo.'); };
  // Mostra o erro com a pergunta já fechada: por trás dela, o recado ficaria escondido
  const tentar = (fn) => async () => { try { await fn(); } catch (e) { recado(e.message, true); } };
  // Monta o arquivo aqui mesmo no aparelho e manda o navegador salvar
  const baixar = async () => {
    const dados = await api(`/clientes/${id}/exportar`);
    const endereco = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = endereco; a.download = `dados-do-cliente-${id}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(endereco), 10_000);
    recado('Arquivo salvo.');
  };

  return html`<div class="coluna">
    <style>.clientes-colunas { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 21rem), 1fr)); gap: 1rem; align-items: start; }</style>
    <div class="linha quebra">${botaoVoltar}<h1 style="overflow-wrap:anywhere">${c.nome}</h1></div>
    ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
    <div class="clientes-colunas">
      <section class="cartao coluna"><h2>Nome e telefone</h2>
        <${Campo} nome="Nome" valor=${v.nome} mudar=${(x) => editar({ ...v, nome: x })} maxlength="80" autocomplete="off" />
        <${Campo} nome="Telefone com DDD" type="tel" valor=${v.telefone} mudar=${(x) => editar({ ...v, telefone: x })} autocomplete="off" />
        <${Acao} classe="grande largo" disabled=${!edicao || !v.nome.trim()} fazer=${salvar}>Salvar<//>
        <p class="suave">Cliente desde ${dataHora(c.criado_em).slice(0, 10)}</p>
      </section>
      <section class="cartao coluna"><h2>Endereços</h2>
        ${c.enderecos.length === 0 && html`<p class="suave">Nenhum endereço salvo.</p>`}
        ${c.enderecos.map((e) => html`<div key=${e.id} class="linha entre" style="border-bottom:1px solid #D5DBD8;padding-bottom:.8rem"><div class="cresce" style="overflow-wrap:anywhere"><b>${e.apelido}</b><br />${enderecoEmLinha(e)}${e.referencia && html`<div class="suave">${e.referencia}</div>`}</div>
          <button type="button" class="botao perigo" aria-label=${'Apagar endereço ' + e.apelido} onClick=${() => pedirApagarEnd(e)}>Apagar</button></div>`)}
        <button type="button" class="botao claro" aria-expanded=${novoEndereco} onClick=${() => mostrarNovo(!novoEndereco)}>${novoEndereco ? 'Desistir do endereço novo' : 'Colocar outro endereço'}</button>
        ${novoEndereco && html`<${FormEndereco} salvar=${guardarEndereco} />`}
      </section>
      ${pode(eu, 'gestor') && html`<section class="cartao coluna"><h2>Se o cliente pedir os dados dele</h2>
        <p>A lei de proteção de dados (LGPD) diz que os dados são do cliente. Ele pode pedir uma cópia ou pedir para apagar. O restaurante precisa atender.</p>
        <${Acao} classe="claro largo" fazer=${baixar}>Baixar os dados do cliente<//>
        <p class="suave">Salva um arquivo com nome, telefone, endereços e pedidos. Entregue só para o próprio cliente.</p>
        <button type="button" class="botao perigo largo" onClick=${() => pedirApagar(true)}>Apagar cadastro</button>
        <p class="suave">Apaga nome, telefone e endereços. As vendas continuam nos relatórios, sem o nome.</p>
      </section>`}
    </div>
    ${apagarEnd && html`<${Confirmar} titulo="Apagar este endereço?" texto=${`${apagarEnd.apelido}: ${enderecoEmLinha(apagarEnd)}`} botao="Apagar endereço" fechar=${() => pedirApagarEnd(null)}
      fazer=${tentar(async () => { await api(`/clientes/${id}/enderecos/${apagarEnd.id}`, null, 'DELETE'); await recarregar(); recado('Endereço apagado.'); })} />`}
    ${apagar && html`<${Confirmar} titulo="Apagar este cadastro?" texto=${`O nome, o telefone e os endereços de ${c.nome} serão apagados. Não dá para desfazer. As vendas continuam nos relatórios, sem o nome.`} botao="Apagar para sempre" fechar=${() => pedirApagar(false)}
      fazer=${tentar(async () => { await api('/clientes/' + id, null, 'DELETE'); recado('Cadastro apagado.'); voltar(); })} />`}
  </div>`;
}
