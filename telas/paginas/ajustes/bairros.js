// AJUSTES > BAIRROS E TAXAS: traz os bairros da cidade e ajusta as taxas direto na lista
import { html, useState, useEffect, useApp, useDados, api, reais, centavos, paraCampo, recado, semAcento, Acao, Campo, CampoDinheiro, Janela, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { Ficha, Parte, Novo } from '/paginas/ajustes/comum.js';

const ESTILO = `
.bairro { display: flex; align-items: center; gap: .7rem; padding: .55rem .8rem; } .bairro > .cresce { min-width: 0; overflow-wrap: anywhere; line-height: 1.25; }
.bairro input { width: 5.6rem; min-height: 2.9rem; text-align: right; font: inherit; color: inherit; background: #FFF; border: 1.5px solid var(--campo); border-radius: 10px; padding: 0 .6rem; } .bairro.mudou { border-color: var(--cor); box-shadow: inset 0 0 0 1px var(--cor); } .bairro.errado input { border-color: var(--vermelho); }
.bairro-lista { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 23rem), 1fr)); gap: .55rem; align-content: start; }
.bairro-escolha { display: flex; gap: .7rem; align-items: center; min-height: 2.8rem; padding: .2rem .3rem; cursor: pointer; } .bairro-escolha input { width: 1.4rem; height: 1.4rem; accent-color: var(--cor); flex: none; }
.bairro-lugar { background: none; border: 0; padding: .2rem 0; font: inherit; font-size: .92rem; color: var(--suave); text-align: left; text-decoration: underline; cursor: pointer; min-height: 1.8rem; }
@media (max-width: 640px) { .bairro-botoes { width: 100%; flex-wrap: nowrap; gap: .5rem; } .bairro-botoes .botao { flex: 1 1 auto; padding: .4rem .5rem; } .bairro-botoes .icone { display: none; } }`;

const detalhe = (m) => [m.km !== null && `${String(m.km).replace('.', ',')} km`, m.ruas === 1 ? '1 rua' : `${m.ruas} ruas`].filter(Boolean).join(', ');

export function Bairros({ a }) {
  const { dados: cidade, recarregar } = useDados('/mapa/bairros');
  const [aberto, abrir] = useState(null), item = aberto === 'novo' ? null : aberto;
  const [trazendo, trazer] = useState(false), [vendo, ver] = useState(null);
  const [busca, buscar] = useState(''), [porPerto, ordenar] = useState(false);
  const [taxas, mudarTaxas] = useState({}); // o que foi digitado e ainda não foi salvo: { id do bairro: '8,00' }
  const doMapa = (id) => cidade?.bairros.find((m) => m.id === id);
  // Procura rua no mapa da cidade, um instante depois de a pessoa parar de digitar
  const [textoRua, procurarRua] = useState('');
  useEffect(() => { const r = setTimeout(() => procurarRua(busca.trim().length > 2 ? busca.trim() : ''), 300); return () => clearTimeout(r); }, [busca]);
  const { dados: ruas } = useDados(textoRua ? '/mapa/ruas?q=' + encodeURIComponent(textoRua) : null);

  const lista = a.dados.bairros.filter((b) => semAcento(b.nome).includes(semAcento(busca.trim())))
    .sort((x, y) => (porPerto ? (doMapa(x.id)?.km ?? 1e6) - (doMapa(y.id)?.km ?? 1e6) : 0) || x.nome.localeCompare(y.nome, 'pt-BR'));
  const mudadas = a.dados.bairros.filter((b) => taxas[b.id] !== undefined && centavos(taxas[b.id]) !== b.taxa), errada = mudadas.some((b) => centavos(taxas[b.id]) === null);
  const salvar = async () => {
    await api('/bairros/taxas', { taxas: mudadas.map((b) => ({ id: b.id, taxa: centavos(taxas[b.id]) })) });
    await a.recarregar(); mudarTaxas({}); recado(mudadas.length === 1 ? 'Taxa salva' : `${mudadas.length} taxas salvas`);
  };
  const pronto = async () => { await a.recarregar(); await recarregar(); };
  const temDistancia = cidade?.bairros.some((m) => m.id && m.km !== null);
  const deRua = (r) => { const m = cidade?.bairros.find((x) => x.chave === r.chave), b = a.dados.bairros.find((x) => x.id === m?.id); return b ? reais(b.taxa) : 'sem taxa'; };

  return html`<${Parte} a=${{ ...a, recarregar: pronto }} botao=${html`<div class="linha bairro-botoes"><button type="button" class="botao claro" onClick=${() => trazer(true)}><${Icone} nome="baixar" t="1.1" />Trazer da cidade</button><${Novo} abrir=${() => abrir('novo')}>Novo bairro<//></div>`}
    barra=${a.dados.bairros.length > 0 && html`<${Campo} nome="Procurar bairro ou rua" type="search" valor=${busca} mudar=${buscar} />${temDistancia && html`<div class="abas" role="group" aria-label="Ordem"><button type="button" aria-pressed=${!porPerto} onClick=${() => ordenar(false)}>De A a Z</button><button type="button" aria-pressed=${porPerto} onClick=${() => ordenar(true)}>Mais perto</button></div>`}`}
    pe=${mudadas.length > 0 && html`<div class="aj-pe"><${Acao} classe="grande" disabled=${errada} fazer=${salvar}>${errada ? 'Confira os valores' : mudadas.length === 1 ? 'Salvar 1 taxa' : `Salvar ${mudadas.length} taxas`}<//></div>`}>
    <style>${ESTILO}</style>
    ${!a.dados.bairros.length && html`<div class="vazio"><${Icone} nome="bairro" t="3" /><p>Nenhum bairro ainda. Sem bairro não dá para fazer entregas.</p></div>`}
    <div class="bairro-lista">${lista.map((b) => { const m = doMapa(b.id), t = taxas[b.id] ?? paraCampo(b.taxa), mudou = mudadas.includes(b); return html`<div key=${b.id} class=${'cartao bairro' + (mudou ? ' mudou' : '') + (centavos(t) === null ? ' errado' : '')}>
      <div class="cresce"><div class="forte">${b.nome}</div>${m ? html`<button type="button" class="bairro-lugar" aria-label=${`Ver as ruas de ${b.nome}`} onClick=${() => ver(m)}>${detalhe(m)}</button>` : ''}${centavos(t) === 0 && html`<div class="suave">Entrega grátis</div>`}</div>
      <label class="linha" style="gap:.35rem;font-weight:650">R$<input inputmode="decimal" autocomplete="off" aria-label=${`Taxa de ${b.nome}`} value=${t} onFocus=${(e) => e.target.select()} onInput=${(e) => { const v = e.target.value; mudarTaxas((x) => ({ ...x, [b.id]: v })); }} /></label>
      <button type="button" class="botao claro redondo" aria-label=${'Mudar ' + b.nome} onClick=${() => abrir(b)}><${Icone} nome="lapis" t="1.05" /></button></div>`; })}</div>
    ${busca && !lista.length && !ruas?.length && html`<p class="suave">Nenhum bairro com esse nome.</p>`}
    ${ruas?.length > 0 && html`<h3 style="margin:1rem 0 .4rem">Ruas</h3><div class="cartao">${ruas.map((r) => html`<div class="linha entre" style="padding:.3rem 0"><span>${r.nome}</span><span class="suave" style="text-align:right">${r.bairro}, ${deRua(r)}</span></div>`)}</div>`}
    ${trazendo && html`<${Trazer} cidade=${cidade} recarregar=${recarregar} pronto=${pronto} fechar=${() => trazer(false)} />`}
    ${vendo && html`<${Ruas} bairro=${vendo} fechar=${() => ver(null)} />`}
    ${aberto && html`<${Ficha} a=${{ ...a, recarregar: pronto }} tabela="bairros" item=${item} titulo=${item ? 'Mudar bairro' : 'Novo bairro'} fechar=${() => abrir(null)} apagar=${`Não vai mais dar para entregar em ${item?.nome}.`}
      inicial=${{ nome: item?.nome || '', taxa: item ? paraCampo(item.taxa) : '' }}
      montar=${(f) => { const taxa = centavos(f.taxa); if (taxa === null) throw new Error('Taxa: digite um valor, como 8,00.'); return { nome: f.nome.trim(), taxa }; }}
      depois=${async (id) => mudarTaxas((x) => { const { [id]: _, ...resto } = x; return resto; })}
      campos=${(f, m) => html`<${Campo} nome="Nome do bairro" valor=${f.nome} mudar=${m('nome')} maxlength="80" />
        <${CampoDinheiro} nome="Taxa de entrega (R$)" ajuda="Se a entrega é grátis, digite 0." valor=${f.taxa} mudar=${m('taxa')} />`} />`}<//>`;
}

function Ruas({ bairro, fechar }) {
  const { dados, erro } = useDados('/mapa/ruas?bairro=' + encodeURIComponent(bairro.chave));
  return html`<${Janela} titulo=${bairro.nome} fechar=${fechar}>${!dados ? html`<${Espera} erro=${erro} />` : html`<p class="suave">${detalhe(bairro)}. Fonte: IBGE, Censo 2022.</p><div>${dados.map((r) => html`<div style="padding:.25rem 0;border-bottom:1px solid var(--fio)">${r.nome}</div>`)}</div>`}<//>`;
}

// Escolhe quais bairros da cidade entram na lista, todos com a mesma taxa para começar
function Trazer({ cidade, recarregar, pronto, fechar }) {
  const { ir } = useApp();
  const [taxa, mudarTaxa] = useState(''), [tirados, tirar] = useState([]), [postos, por] = useState([]), [erro, mostrarErro] = useState('');
  const baixando = cidade?.baixando ?? null;
  useEffect(() => { if (baixando === null) return; const r = setInterval(recarregar, 1000); return () => clearInterval(r); }, [baixando === null]);
  if (!cidade) return html`<${Janela} titulo="Trazer da cidade" fechar=${fechar}><${Espera} /><//>`;
  if (baixando !== null) return html`<${Janela} titulo="Trazer da cidade" fechar=${fechar}><label class="campo" role="status">Baixando os bairros: ${baixando}%<progress max="100" value=${baixando} style="width:100%;height:1.4rem;accent-color:var(--cor)"></progress></label><p class="suave">Pode continuar usando o programa.</p><//>`;
  if (!cidade.mapa) return html`<${Janela} titulo="Trazer da cidade" fechar=${fechar}><p>Primeiro escolha a cidade em Mapa das entregas e baixe o mapa. Depois volte aqui.</p><button type="button" class="botao grande largo" onClick=${() => ir('ajustes/mapa')}>Escolher a cidade</button><//>`;
  if (cidade.antigo) return html`<${Janela} titulo="Trazer da cidade" fechar=${fechar}><p>O mapa de ${cidade.mapa.cidade} foi baixado antes desta versão e não tem os nomes dos bairros. Baixe de novo, com internet.</p>${(cidade.erro || erro) && html`<p class="aviso erro" role="alert">${erro || cidade.erro}</p>`}
    <${Acao} classe="grande largo" fazer=${async () => { mostrarErro(''); try { await api('/mapa/baixar', { uf: cidade.mapa.uf, codigo: cidade.mapa.codigo }); await recarregar(); } catch (e) { mostrarErro(e.message); } }}>Baixar de novo<//><//>`;

  const novos = cidade.bairros.filter((b) => !b.id), comuns = novos.filter((b) => b.comum), outros = novos.filter((b) => !b.comum), ja = cidade.bairros.length - novos.length;
  const escolhidos = [...comuns.filter((b) => !tirados.includes(b.chave)), ...outros.filter((b) => postos.includes(b.chave))], valor = centavos(taxa);
  const troca = (lista, mudar, chave) => mudar(lista.includes(chave) ? lista.filter((x) => x !== chave) : [...lista, chave]);
  const linha = (b, sim, trocar) => html`<label key=${b.chave} class="bairro-escolha"><input type="checkbox" checked=${sim} onChange=${trocar} /><span class="cresce"><b>${b.nome}</b> <span class="suave">${detalhe(b)}</span></span></label>`;
  const gravar = async () => {
    mostrarErro('');
    try { const r = await api('/mapa/bairros', { taxa: valor, bairros: escolhidos.map((b) => b.chave) }); await pronto(); recado(r.novos === 1 ? '1 bairro novo' : `${r.novos} bairros novos`); fechar(); } catch (e) { mostrarErro(e.message); }
  };
  return html`<${Janela} titulo=${`Bairros de ${cidade.mapa.cidade}`} fechar=${fechar} pe=${html`${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}<${Acao} classe="grande largo" disabled=${!escolhidos.length || valor === null} fazer=${gravar}>${!escolhidos.length ? 'Escolha os bairros' : valor === null ? 'Digite a taxa para começar' : escolhidos.length === 1 ? 'Trazer 1 bairro' : `Trazer ${escolhidos.length} bairros`}<//>`}>
    ${ja > 0 && html`<p class="aviso">${ja === 1 ? '1 bairro já está cadastrado' : `${ja} bairros já estão cadastrados`}. O nome e a taxa deles não mudam.</p>`}
    ${novos.length ? html`<${CampoDinheiro} nome="Taxa para começar (R$)" ajuda="Vale para todos os que entrarem agora. Depois você ajusta um por um na lista." valor=${taxa} mudar=${mudarTaxa} />
      <div class="linha entre quebra"><h3>Desmarque onde você não entrega</h3><button type="button" class="botao claro" onClick=${() => tirar(tirados.length ? [] : comuns.map((b) => b.chave))}>${tirados.length ? 'Marcar todos' : 'Desmarcar todos'}</button></div>
      <div>${comuns.map((b) => linha(b, !tirados.includes(b.chave), () => troca(tirados, tirar, b.chave)))}</div>
      ${outros.length > 0 && html`<details><summary class="forte" style="padding:.6rem 0;cursor:pointer">Outros nomes do cadastro do IBGE (${outros.length})</summary><p class="suave">Lugares com poucos endereços, condomínios e estradas.</p>${outros.map((b) => linha(b, postos.includes(b.chave), () => troca(postos, por, b.chave)))}</details>`}` : html`<p>Todos os bairros da cidade já estão na sua lista.</p>`}<//>`;
}
