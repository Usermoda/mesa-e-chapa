// AJUSTES > BAIRROS E TAXAS: traz os bairros das cidades e ajusta as taxas direto na lista
import { html, useState, useEffect, useRef, useDados, api, reais, centavos, paraCampo, recado, semAcento, Acao, Campo, CampoDinheiro, Lista, Janela, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { Ficha, Parte, Novo } from '/paginas/ajustes/comum.js';
import { EscolherCidade, Baixando } from '/paginas/ajustes/mapa.js';
import { OndeFica, FaixasKm, MudarVarios, ComoCobrar, lerFaixas, lerKm, taxaDoKm, kmTexto, resumoFaixas } from '/paginas/ajustes/km.js';

const ESTILO = `
.bairro { display: flex; align-items: center; gap: .7rem; padding: .55rem .8rem; } .bairro > .cresce { min-width: 0; overflow-wrap: anywhere; line-height: 1.25; }
.bairro input { width: 5.6rem; min-height: 2.9rem; text-align: right; font: inherit; color: inherit; background: #FFF; border: 1.5px solid var(--campo); border-radius: 10px; padding: 0 .6rem; } .bairro.mudou { border-color: var(--cor); box-shadow: inset 0 0 0 1px var(--cor); } .bairro.errado input { border-color: var(--vermelho); }
.bairro-filtros { display: flex; gap: .7rem; align-items: flex-end; flex-wrap: wrap; width: 100%; } .bairro-filtros > .campo { flex: 1 1 9rem; } .bairro-filtros > .abas { flex: 0 1 auto; }
.bairro-de-ate { display: flex; gap: .4rem; flex: 0 1 11rem; } .bairro-de-ate .campo { flex: 1 1 0; min-width: 0; }
.bairro-lista { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 23rem), 1fr)); gap: .55rem; align-content: start; }
.bairro-escolha { display: flex; gap: .7rem; align-items: center; min-height: 2.8rem; padding: .2rem .3rem; cursor: pointer; } .bairro-escolha input { width: 1.4rem; height: 1.4rem; accent-color: var(--cor); flex: none; }
/* Taxa por quilometragem */
.bairro-km { text-align: right; line-height: 1.2; flex: none; max-width: 8.5rem; } .bairro-km small { display: block; color: var(--suave); }
.km-dois { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr)); gap: .6rem; } .km-dois .escolha { text-align: left; font-weight: 450; padding: .6rem .8rem; } .km-dois small { color: var(--suave); font-size: .92rem; }
.km-faixa { display: flex; gap: .6rem; align-items: flex-end; } .km-faixa .campo { flex: 1 1 0; min-width: 0; }
.bairro-lugar { background: none; border: 0; padding: .2rem 0; font: inherit; font-size: .92rem; color: var(--suave); text-align: left; text-decoration: underline; cursor: pointer; min-height: 1.8rem; }
@media (max-width: 640px) { .bairro-botoes { width: 100%; flex-wrap: nowrap; gap: .5rem; } .bairro-botoes .botao { flex: 1 1 auto; padding: .4rem .5rem; } .bairro-botoes .icone { display: none; } .bairro-filtros { gap: .4rem; } .bairro-filtros > .campo { flex: 1 1 40%; min-width: 0; } .bairro-filtros > .abas { flex: 1 1 11rem; } .bairro-filtros > .bairro-de-ate { flex: 1 1 40%; min-width: 0; } .bairro-filtros > .abas button { padding: .3rem .4rem; } .bairro-filtros > .botao { padding: .3rem .6rem; } }`;

const detalhe = (m) => [m.km !== null && kmTexto(m.km), m.ruas === 1 ? '1 rua' : `${m.ruas} ruas`].filter(Boolean).join(', ');

const doRestaurante = (dados) => dados?.principal || 'Cidade do restaurante';

export function Bairros({ a }) {
  const { dados: mapa, recarregar } = useDados('/mapa/bairros'), principal = mapa?.principal || '';
  const [aberto, abrir] = useState(null), item = aberto === 'novo' ? null : aberto;
  const [trazendo, trazer] = useState(false), [vendo, ver] = useState(null);
  const [busca, buscar] = useState(''), [porPerto, ordenar] = useState(false), [filtro, filtrar] = useState('todas'), [de, mudarDe] = useState(''), [ate, mudarAte] = useState('');
  const [janela, abrirJanela] = useState(''); // 'onde' | 'faixas' | 'varios' | 'varios-km'
  const [taxas, mudarTaxas] = useState({}); // o que foi digitado e ainda não foi salvo: { id do bairro: '8,00' }
  const todos = a.dados.bairros, doMapa = (id) => mapa?.bairros.find((m) => m.id === id), kmDe = (b) => mapa?.km[b.id] ?? null; // km até o meio do bairro
  // No cadastro, cidade vazia = a do restaurante. O filtro só aparece quando há mais de uma
  const outras = [...new Set([...todos.map((b) => b.cidade), ...(mapa?.mapas || []).map((m) => m.rotulo).filter((r) => r !== principal)])].filter(Boolean).sort((x, y) => x.localeCompare(y, 'pt-BR'));
  const cidade = filtro !== 'todas' && (filtro === '' || outras.includes(filtro)) ? filtro : 'todas', quantos = (c) => todos.filter((b) => b.cidade === c).length;
  // Procura rua no mapa, um instante depois de a pessoa parar de digitar
  const [textoRua, procurarRua] = useState('');
  useEffect(() => { const r = setTimeout(() => procurarRua(busca.trim().length > 2 ? busca.trim() : ''), 300); return () => clearTimeout(r); }, [busca]);
  const { dados: todasRuas } = useDados(textoRua ? '/mapa/ruas?q=' + encodeURIComponent(textoRua) : null);
  const ruas = todasRuas?.filter((r) => cidade === 'todas' || r.cidade === (cidade || principal)).slice(0, 80);

  // Filtro de distância: a pessoa digita os km. "Até 2,5" e depois "De 2,5 até 5" não repetem o mesmo bairro
  const regra = lerFaixas(a.cfg), temDistancia = todos.some((b) => kmDe(b) !== null), porDistancia = temDistancia && !!(de.trim() || ate.trim());
  const ler = (t, vazio) => (!t.trim() ? vazio : /^0(,0?)?$/.test(t.trim().replace('.', ',')) ? 0 : lerKm(t)), kmDeste = ler(de, 0), kmAte = ler(ate, Infinity), kmErrado = porDistancia && (kmDeste === null || kmAte === null);
  const noKm = (b) => { if (!porDistancia) return true; const km = kmDe(b); return km !== null && !kmErrado && (km > kmDeste || kmDeste === 0) && km <= kmAte; };
  const quais = kmAte === Infinity ? `Bairros a mais de ${kmTexto(kmDeste)}` : kmDeste ? `Bairros de ${kmTexto(kmDeste).replace(' km', '')} a ${kmTexto(kmAte)}` : `Bairros até ${kmTexto(kmAte)}`;

  const lista = todos.filter((b) => noKm(b) && (cidade === 'todas' || b.cidade === cidade) && semAcento(b.nome).includes(semAcento(busca.trim())))
    .sort((x, y) => (porPerto ? (kmDe(x) ?? 1e6) - (kmDe(y) ?? 1e6) : 0) || x.nome.localeCompare(y.nome, 'pt-BR') || x.cidade.localeCompare(y.cidade));
  const mudadas = todos.filter((b) => taxas[b.id] !== undefined && centavos(taxas[b.id]) !== b.taxa), errada = mudadas.some((b) => centavos(taxas[b.id]) === null);
  const salvar = async () => {
    await api('/bairros/taxas', { taxas: mudadas.map((b) => ({ id: b.id, taxa: centavos(taxas[b.id]) })) });
    await a.recarregar(); mudarTaxas({}); recado(mudadas.length === 1 ? 'Taxa salva' : `${mudadas.length} taxas salvas`);
  };
  const pronto = async () => { await a.recarregar(); await recarregar(); };
  const deRua = (r) => { const m = mapa?.bairros.find((x) => x.chave === r.chave && x.cidade === r.cidade), b = todos.find((x) => x.id === m?.id); return b ? (b.por_km ? 'por km' : reais(b.taxa)) : 'sem taxa'; };
  // Para cobrar por km é preciso saber de onde medir. Sem o endereço do restaurante no mapa, ele vem antes
  const seiOnde = ['numero', 'rua'].includes(mapa?.restaurante), abrirKm = () => abrirJanela(!mapa?.mapas.length ? 'sem-mapa' : seiOnde ? 'faixas' : 'onde');
  const nomeCidade = (c) => c || doRestaurante(mapa);

  return html`<${Parte} a=${{ ...a, recarregar: pronto }} botao=${html`<div class="linha bairro-botoes"><button type="button" class="botao claro" onClick=${() => trazer(true)}><${Icone} nome="baixar" t="1.1" />Trazer da cidade</button><button type="button" class="botao claro" onClick=${abrirKm}><${Icone} nome="lugar" t="1.1" />Taxa por km</button><${Novo} abrir=${() => abrir('novo')}>Novo bairro<//></div>`}
    barra=${todos.length > 0 && html`<div class="bairro-filtros"><${Campo} nome="Procurar bairro ou rua" type="search" valor=${busca} mudar=${buscar} />
      ${outras.length > 0 && html`<${Lista} nome="Cidade" valor=${cidade} mudar=${filtrar} opcoes=${[['todas', `Todas (${todos.length})`], ['', `${nomeCidade('')} (${quantos('')})`], ...outras.map((c) => [c, `${c} (${quantos(c)})`])]} />`}
      ${temDistancia && html`<div class="bairro-de-ate" role="group" aria-label="Distância do restaurante">${[['De (km)', de, mudarDe], ['Até (km)', ate, mudarAte]].map(([nome, valor, mudar]) => html`<${Campo} key=${nome} nome=${nome} inputmode="decimal" maxlength="5" autocomplete="off" valor=${valor} mudar=${mudar} />`)}</div>`}
      ${temDistancia && html`<div class="abas" role="group" aria-label="Ordem"><button type="button" aria-pressed=${!porPerto} onClick=${() => ordenar(false)}>De A a Z</button><button type="button" aria-pressed=${porPerto} onClick=${() => ordenar(true)}>Mais perto</button></div>`}
      ${lista.length > (porDistancia ? 0 : 1) && html`<button type="button" class=${porDistancia ? 'botao' : 'botao claro'} onClick=${() => abrirJanela('varios')}>${porDistancia ? 'Pôr taxa' : 'Mudar vários'} (${lista.length})</button>`}</div>`}
    pe=${mudadas.length > 0 && html`<div class="aj-pe"><${Acao} classe="grande" disabled=${errada} fazer=${salvar}>${errada ? 'Confira os valores' : mudadas.length === 1 ? 'Salvar 1 taxa' : `Salvar ${mudadas.length} taxas`}<//></div>`}>
    <style>${ESTILO}</style>
    ${!todos.length && html`<div class="vazio"><${Icone} nome="bairro" t="3" /><p>Nenhum bairro ainda. Sem bairro não dá para fazer entregas.</p></div>`}
    ${todos.length > 0 && mapa?.mapas.length > 0 && !seiOnde && html`<div class="aviso linha quebra"><span class="cresce" style="flex-basis:14rem">Para ver a distância de cada bairro, e pôr a taxa por distância, diga onde fica o restaurante.</span><button type="button" class="botao claro" onClick=${() => abrirJanela('onde')}>Colocar o endereço</button></div>`}
    <div class="bairro-lista">${lista.map((b) => { const m = doMapa(b.id), t = taxas[b.id] ?? paraCampo(b.taxa), mudou = mudadas.includes(b), nome = b.cidade ? `${b.nome}, ${b.cidade}` : b.nome; return html`<div key=${b.id} class=${'cartao bairro' + (mudou ? ' mudou' : '') + (centavos(t) === null ? ' errado' : '')}>
      <div class="cresce"><div class="forte">${b.nome}</div>${outras.length > 0 && cidade === 'todas' && html`<div class="suave">${nomeCidade(b.cidade)}</div>`}${m ? html`<button type="button" class="bairro-lugar" aria-label=${`Ver as ruas de ${nome}`} onClick=${() => ver(m)}>${detalhe({ ...m, km: kmDe(b) })}</button>` : kmDe(b) !== null ? html`<div class="suave">${kmTexto(kmDe(b))}</div>` : ''}${!b.por_km && centavos(t) === 0 && html`<div class="suave">Entrega grátis</div>`}</div>
      ${b.por_km ? html`<div class="bairro-km"><b>Por km</b><small>${regra && seiOnde && kmDe(b) !== null ? `cerca de ${reais(taxaDoKm(regra, kmDe(b)))}` : `sem medir, ${reais(b.taxa)}`}</small></div>` : html`<label class="linha" style="gap:.35rem;font-weight:650">R$<input inputmode="decimal" autocomplete="off" aria-label=${`Taxa de ${nome}`} value=${t} onFocus=${(e) => e.target.select()} onInput=${(e) => { const v = e.target.value; mudarTaxas((x) => ({ ...x, [b.id]: v })); }} /></label>`}
      <button type="button" class="botao claro redondo" aria-label=${'Mudar ' + nome} onClick=${() => abrir(b)}><${Icone} nome="lapis" t="1.05" /></button></div>`; })}</div>
    ${todos.length > 0 && !lista.length && !ruas?.length && html`<p class="suave">${busca ? 'Nenhum bairro com esse nome.' : kmErrado ? 'Confira os km. Exemplo: 2,5.' : porDistancia ? 'Nenhum bairro nesta distância.' : 'Nenhum bairro desta cidade ainda. Toque em Trazer da cidade.'}</p>`}
    ${ruas?.length > 0 && html`<h3 style="margin:1rem 0 .4rem">Ruas</h3><div class="cartao">${ruas.map((r) => html`<div class="linha entre" style="padding:.3rem 0"><span>${r.nome}</span><span class="suave" style="text-align:right">${r.bairro}${r.cidade !== principal && `, ${r.cidade}`}, ${deRua(r)}</span></div>`)}</div>`}
    ${trazendo && html`<${Trazer} mapa=${mapa} inicial=${cidade === 'todas' ? '' : cidade} recarregar=${recarregar} pronto=${pronto} fechar=${() => trazer(false)} />`}
    ${janela === 'sem-mapa' && html`<${Janela} titulo="Taxa por quilometragem" fechar=${() => abrirJanela('')}><p>Para medir a distância, baixe antes o mapa da cidade. É uma vez só, com internet.</p><button type="button" class="botao grande largo" onClick=${() => { abrirJanela(''); trazer(true); }}>Escolher a cidade</button><//>`}
    ${janela === 'onde' && html`<${OndeFica} a=${a} mapa=${mapa} pronto=${pronto} fechar=${() => abrirJanela('')} />`}
    ${janela === 'faixas' && html`<${FaixasKm} a=${a} pronto=${pronto} fechar=${(primeira) => abrirJanela(primeira && todos.length ? 'varios-km' : '')} />`}
    ${janela.startsWith('varios') && html`<${MudarVarios} a=${a} titulo=${janela === 'varios' && porDistancia ? quais : undefined} bairros=${janela === 'varios' ? lista : [...todos].sort((x, y) => (kmDe(y) ?? -1) - (kmDe(x) ?? -1))} comecarPorKm=${janela === 'varios-km'} detalhe=${(b) => [b.cidade, kmDe(b) !== null && kmTexto(kmDe(b)), b.por_km ? 'por km' : reais(b.taxa)].filter(Boolean).join(', ')}
      pronto=${async (ids) => { await pronto(); mudarTaxas((x) => Object.fromEntries(Object.entries(x).filter(([id]) => !ids.includes(Number(id))))); }} fechar=${() => abrirJanela('')} />`}
    ${vendo && html`<${Ruas} bairro=${vendo} fechar=${() => ver(null)} />`}
    ${aberto && html`<${Ficha} a=${{ ...a, recarregar: pronto }} tabela="bairros" item=${item} titulo=${item ? 'Mudar bairro' : 'Novo bairro'} fechar=${() => abrir(null)} apagar=${`Não vai mais dar para entregar em ${item?.nome}.`}
      inicial=${{ nome: item?.nome || '', taxa: item ? paraCampo(item.taxa) : '', cidade: item ? item.cidade : cidade === 'todas' ? '' : cidade, por_km: item ? item.por_km : 0 }}
      montar=${(f) => { const taxa = centavos(f.taxa); if (taxa === null) throw new Error('Taxa: digite um valor, como 8,00.'); return { nome: f.nome.trim(), taxa, cidade: f.cidade, por_km: f.por_km }; }}
      depois=${async (id) => mudarTaxas((x) => { const { [id]: _, ...resto } = x; return resto; })}
      campos=${(f, m) => html`<${Campo} nome="Nome do bairro" valor=${f.nome} mudar=${m('nome')} maxlength="80" />
        ${outras.length > 0 && html`<${Lista} nome="Cidade" valor=${f.cidade} mudar=${m('cidade')} opcoes=${['', ...outras].map((c) => [c, nomeCidade(c)])} />`}
        <${ComoCobrar} porKm=${!!f.por_km} mudar=${(v) => m('por_km')(v ? 1 : 0)} />
        ${!!f.por_km && html`<p class="suave">${regra ? resumoFaixas(regra) : 'Coloque antes as faixas, no botão Taxa por km.'}</p>`}
        <${CampoDinheiro} nome=${f.por_km ? 'Taxa quando não der para medir (R$)' : 'Taxa de entrega (R$)'} ajuda=${f.por_km ? 'Vale se o endereço não estiver no mapa.' : 'Se a entrega é grátis, digite 0.'} valor=${f.taxa} mudar=${m('taxa')} />`} />`}<//>`;
}

function Ruas({ bairro, fechar }) {
  const { dados, erro } = useDados(`/mapa/ruas?cidade=${encodeURIComponent(bairro.cidade)}&bairro=${encodeURIComponent(bairro.chave)}`);
  return html`<${Janela} titulo=${bairro.nome} fechar=${fechar}>${!dados ? html`<${Espera} erro=${erro} />` : html`<p class="suave">${bairro.cidade}, ${detalhe(bairro)}. Fonte: IBGE, Censo 2022.</p><div>${dados.map((r) => html`<div style="padding:.25rem 0;border-bottom:1px solid var(--fio)">${r.nome}</div>`)}</div>`}<//>`;
}

// Escolhe a cidade e quais bairros dela entram na lista, todos com a mesma taxa para começar
function Trazer({ mapa, inicial, recarregar, pronto, fechar }) {
  const [qual, mudarQual] = useState(inicial), [maisUma, porMaisUma] = useState(false), [escolha, escolher] = useState(null); // escolha = { bairros, taxa }
  const [erro, mostrarErro] = useState('');
  // Terminou de baixar outra cidade: já mostra ela
  const antes = useRef(null), nomes = mapa?.mapas.map((m) => m.rotulo);
  useEffect(() => { if (!nomes) return; const nova = antes.current && nomes.find((r) => !antes.current.includes(r)); antes.current = nomes; if (nova) mudarQual(nova); }, [nomes?.join()]);
  if (!mapa) return html`<${Janela} titulo="Trazer da cidade" fechar=${fechar}><${Espera} /><//>`;
  const m = mapa.mapas.find((x) => x.rotulo === (qual || mapa.principal)) || mapa.mapas[0], valor = centavos(escolha?.taxa || '');
  const baixando = html`<${Baixando} estado=${mapa} recarregar=${recarregar} />${mapa.erro && html`<p class="aviso erro" role="alert">${mapa.erro}</p>`}`;
  if (!m) return html`<${Janela} titulo="Trazer da cidade" fechar=${fechar}>${baixando}${mapa.baixando === null && html`<p>Escolha a cidade do restaurante e baixe o mapa dela, com internet. Depois dá para trazer outras.</p>`}<${EscolherCidade} estado=${mapa} pediu=${recarregar} /><//>`;
  const gravar = async () => {
    mostrarErro('');
    try { const r = await api('/mapa/bairros', { cidade: m.rotulo, taxa: valor, bairros: escolha.bairros }); await pronto(); recado(r.novos === 1 ? '1 bairro novo' : `${r.novos} bairros novos`); if (mapa.mapas.length === 1) fechar(); } catch (e) { mostrarErro(e.message); }
  };
  const n = escolha?.bairros.length || 0;
  return html`<${Janela} titulo=${mapa.mapas.length === 1 ? `Bairros de ${m.cidade}` : 'Trazer da cidade'} fechar=${fechar} pe=${escolha && html`${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}<${Acao} classe="grande largo" disabled=${!n || valor === null} fazer=${gravar}>${!n ? 'Escolha os bairros' : valor === null ? 'Digite a taxa para começar' : n === 1 ? 'Trazer 1 bairro' : `Trazer ${n} bairros`}<//>`}>
    ${baixando}
    ${mapa.mapas.length > 1 && html`<${Lista} nome="Cidade" valor=${m.rotulo} mudar=${mudarQual} opcoes=${mapa.mapas.map((x) => [x.rotulo, x.rotulo])} />`}
    ${maisUma ? html`<div class="cartao coluna" role="group" aria-label="Outra cidade"><${EscolherCidade} estado=${mapa} pediu=${async () => { porMaisUma(false); await recarregar(); }} /></div>` : html`<button type="button" class="botao claro" style="align-self:flex-start" onClick=${() => porMaisUma(true)}><${Icone} nome="mais" t="1.1" />Outra cidade</button>`}
    ${m.antigo ? html`<p>O mapa de ${m.cidade} foi baixado antes da versão 0.6 e não tem os nomes dos bairros. Baixe de novo, com internet.</p>
      ${mapa.baixando === null && html`<${Acao} classe="grande largo" fazer=${async () => { await api('/mapa/baixar', { uf: m.uf, codigo: m.codigo }); await recarregar(); }}>Baixar de novo<//>`}`
    : html`<${DaCidade} key=${m.rotulo} bairros=${mapa.bairros.filter((b) => b.cidade === m.rotulo)} mudou=${escolher} />`}<//>`;
}

function DaCidade({ bairros, mudou }) {
  const [taxa, mudarTaxa] = useState(''), [tirados, tirar] = useState([]), [postos, por] = useState([]);
  const novos = bairros.filter((b) => !b.id), comuns = novos.filter((b) => b.comum), outros = novos.filter((b) => !b.comum), ja = bairros.length - novos.length;
  const escolhidos = [...comuns.filter((b) => !tirados.includes(b.chave)), ...outros.filter((b) => postos.includes(b.chave))].map((b) => b.chave);
  useEffect(() => { mudou(novos.length ? { bairros: escolhidos, taxa } : null); }, [escolhidos.join(), taxa, novos.length]);
  useEffect(() => () => mudou(null), []);
  const troca = (lista, mudar, chave) => mudar(lista.includes(chave) ? lista.filter((x) => x !== chave) : [...lista, chave]);
  const linha = (b, sim, trocar) => html`<label key=${b.chave} class="bairro-escolha"><input type="checkbox" checked=${sim} onChange=${trocar} /><span class="cresce"><b>${b.nome}</b> <span class="suave">${detalhe(b)}</span></span></label>`;
  return html`${ja > 0 && html`<p class="aviso">${ja === 1 ? '1 bairro já está cadastrado' : `${ja} bairros já estão cadastrados`}. O nome e a taxa deles não mudam.</p>`}
    ${novos.length ? html`<${CampoDinheiro} nome="Taxa para começar (R$)" ajuda="Vale para todos os que entrarem agora. Depois você ajusta um por um na lista." valor=${taxa} mudar=${mudarTaxa} />
      <div class="linha entre quebra"><h3>Desmarque onde você não entrega</h3><button type="button" class="botao claro" onClick=${() => tirar(tirados.length ? [] : comuns.map((b) => b.chave))}>${tirados.length ? 'Marcar todos' : 'Desmarcar todos'}</button></div>
      <div>${comuns.map((b) => linha(b, !tirados.includes(b.chave), () => troca(tirados, tirar, b.chave)))}</div>
      ${outros.length > 0 && html`<details><summary class="forte" style="padding:.6rem 0;cursor:pointer">Outros nomes do cadastro do IBGE (${outros.length})</summary><p class="suave">Lugares com poucos endereços, condomínios e estradas.</p>${outros.map((b) => linha(b, postos.includes(b.chave), () => troca(postos, por, b.chave)))}</details>`}` : html`<p>Todos os bairros desta cidade já estão na sua lista.</p>`}`;
}
