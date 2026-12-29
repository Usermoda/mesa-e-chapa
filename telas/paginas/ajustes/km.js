// =====================================================================
// ENTREGA POR QUILOMETRAGEM: as janelas que a tela Bairros e taxas abre
//   OndeFica   = pede a rua do restaurante, se ainda não sabemos de onde medir
//   FaixasKm   = "até 3 km, R$ 5,00", "até 6 km, R$ 8,00"...
//   MudarVarios = põe a mesma taxa, ou a cobrança por km, em vários bairros de uma vez
// A distância é em linha reta e a conta é feita em servidor/taxa.js.
// =====================================================================
import { html, useState, api, reais, centavos, paraCampo, recado, Acao, Campo, CampoDinheiro, Janela } from '/base.js';
import { Icone } from '/icones.js';
import { EnderecoRestaurante } from '/paginas/ajustes/mapa.js';

export const kmTexto = (n) => String(n).replace('.', ',') + ' km';
// "2,5", "2.5" e "2,50" viram 2.5. O que não dá para entender vira null
export const lerKm = (t) => (/^\d{1,3}(,(\d0?)?)?$/.test(t.trim().replace('.', ',')) ? Number(t.trim().replace(',', '.')) || null : null);
// As faixas salvas, ou null: { faixas: [[3, 500], [6, 800]], alem: 1200 }
export const lerFaixas = (cfg) => { try { return JSON.parse(cfg.taxa_km); } catch { return null; } };
export const taxaDoKm = (regra, km) => (regra.faixas.find(([ate]) => km <= ate) || [0, regra.alem])[1];

// Escolha entre os dois jeitos de cobrar
export const ComoCobrar = ({ porKm, mudar }) => html`<div class="km-dois" role="group" aria-label="Como cobrar">${[[false, 'Taxa fixa', 'O mesmo valor no bairro todo'], [true, 'Por quilometragem', 'Depende da distância']].map(([v, nome, ajuda]) => html`<button key=${nome} type="button" class="escolha" aria-pressed=${porKm === v} onClick=${() => mudar(v)}><b>${nome}</b><br /><small>${ajuda}</small></button>`)}</div>`;

// ---------- De onde medir ----------
export function OndeFica({ a, mapa, pronto, fechar }) {
  const [d, mudar] = useState({ origem_rua: a.cfg.origem_rua, origem_numero: a.cfg.origem_numero, origem_bairro: a.cfg.origem_bairro }), [erro, mostrarErro] = useState('');
  const salvar = async () => { mostrarErro(''); try {
    await api('/ajustes', d); await pronto();
    if (['numero', 'rua'].includes((await api('/mapa')).restaurante)) { recado('Endereço salvo'); fechar(); } else mostrarErro('Não achamos esta rua no mapa. Confira a rua, o bairro e a cidade.');
  } catch (e) { mostrarErro(e.message); } };
  return html`<${Janela} titulo="Onde fica o restaurante?" fechar=${fechar} pe=${html`${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}<${Acao} classe="grande largo" disabled=${!d.origem_rua.trim() || !d.origem_numero.trim()} fazer=${salvar}>Salvar o endereço<//>`}>
    <p>A distância de cada entrega é medida a partir daqui.</p>
    <${EnderecoRestaurante} temMapa=${mapa.mapas.length > 0} valor=${(k) => d[k]} mudar=${(k, v) => { mostrarErro(''); mudar((x) => ({ ...x, [k]: v })); }} /><//>`;
}

// ---------- As faixas ----------
export function FaixasKm({ a, pronto, fechar }) {
  const salvas = lerFaixas(a.cfg), [linhas, mudar] = useState(() => (salvas ? salvas.faixas.map(([km, v]) => ({ km: String(km).replace('.', ','), valor: paraCampo(v) })) : [{ km: '3', valor: '' }, { km: '6', valor: '' }]));
  const [alem, mudarAlem] = useState(salvas ? paraCampo(salvas.alem) : ''), [erro, mostrarErro] = useState('');
  const troca = (i, campo) => (v) => mudar((l) => l.map((x, k) => (k === i ? { ...x, [campo]: v } : x)));
  const kms = linhas.map((l) => lerKm(l.km)), fora = kms.findIndex((k, i) => k === null || (i > 0 && kms[i - 1] !== null && k <= kms[i - 1]));
  const falta = fora >= 0 ? (kms[fora] === null ? 'Confira os km' : 'Cada faixa vai mais longe que a anterior') : linhas.some((l) => centavos(l.valor) === null) || centavos(alem) === null ? 'Preencha os valores' : '';
  const salvar = async () => { mostrarErro(''); try {
    await api('/ajustes', { taxa_km: JSON.stringify({ faixas: linhas.map((l, i) => [kms[i], centavos(l.valor)]), alem: centavos(alem) }) });
    await pronto(); recado('Faixas salvas'); fechar(!salvas);
  } catch (e) { mostrarErro(e.message); } };
  return html`<${Janela} titulo="Taxa por quilometragem" fechar=${() => fechar(false)} pe=${html`${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}<${Acao} classe="grande largo" disabled=${!!falta} fazer=${salvar}>${falta || 'Salvar as faixas'}<//>`}>
    <p>Vale só para os bairros que você escolher. Os outros continuam com a taxa fixa.</p>
    ${linhas.map((l, i) => html`<div key=${i} class="km-faixa" role="group" aria-label=${`Faixa ${i + 1}`}><${Campo} nome="Até (km)" inputmode="decimal" maxlength="5" autocomplete="off" valor=${l.km} mudar=${troca(i, 'km')} /><${CampoDinheiro} nome="Taxa (R$)" valor=${l.valor} mudar=${troca(i, 'valor')} />
      ${linhas.length > 1 && html`<button type="button" class="botao claro redondo" aria-label=${`Tirar a faixa ${i + 1}`} onClick=${() => mudar(linhas.filter((_, k) => k !== i))}><${Icone} nome="lixo" t="1.05" /></button>`}</div>`)}
    ${linhas.length < 20 && html`<button type="button" class="botao claro" style="align-self:flex-start" onClick=${() => mudar([...linhas, { km: '', valor: '' }])}><${Icone} nome="mais" t="1.1" />Outra faixa</button>`}
    <${CampoDinheiro} nome="Mais longe que isso (R$)" ajuda="Vale depois da última faixa." valor=${alem} mudar=${mudarAlem} />
    <p class="aviso">A distância é em linha reta, do restaurante até o endereço. Pelas ruas o caminho é maior: 3 km em linha reta costumam dar uns 4 km de moto. Pense nisso ao escolher as faixas.</p><//>`;
}

// ---------- Vários bairros de uma vez ----------
export function MudarVarios({ a, titulo = 'Mudar vários bairros', bairros, comecarPorKm, detalhe, pronto, fechar }) {
  const regra = lerFaixas(a.cfg), [porKm, cobrar] = useState(!!comecarPorKm), [taxa, mudarTaxa] = useState(''), [marcados, marcar] = useState(comecarPorKm ? [] : bairros.map((b) => b.id)), [erro, mostrarErro] = useState('');
  const n = marcados.length, falta = porKm && !regra ? 'Coloque antes as faixas de km' : !n ? 'Escolha os bairros' : !porKm && centavos(taxa) === null ? 'Digite a taxa' : '';
  const salvar = async () => { mostrarErro(''); try {
    await api('/bairros/taxas', { taxas: marcados.map((id) => (porKm ? { id, por_km: true } : { id, taxa: centavos(taxa), por_km: false })) });
    await pronto(marcados); recado(n === 1 ? '1 bairro mudou' : `${n} bairros mudaram`); fechar();
  } catch (e) { mostrarErro(e.message); } };
  return html`<${Janela} titulo=${titulo} fechar=${fechar} pe=${html`${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}<${Acao} classe="grande largo" disabled=${!!falta} fazer=${salvar}>${falta || (n === 1 ? 'Mudar 1 bairro' : `Mudar ${n} bairros`)}<//>`}>
    <${ComoCobrar} porKm=${porKm} mudar=${cobrar} />
    ${porKm ? regra && html`<p class="suave">${resumoFaixas(regra)}</p>` : html`<${CampoDinheiro} nome="Taxa para todos os marcados (R$)" ajuda="Se a entrega é grátis, digite 0." valor=${taxa} mudar=${mudarTaxa} />`}
    <div class="linha entre quebra"><h3>Quais bairros?</h3><button type="button" class="botao claro" onClick=${() => marcar(n ? [] : bairros.map((b) => b.id))}>${n ? 'Desmarcar todos' : 'Marcar todos'}</button></div>
    <div>${bairros.map((b) => html`<label key=${b.id} class="bairro-escolha"><input type="checkbox" checked=${marcados.includes(b.id)} onChange=${() => marcar(marcados.includes(b.id) ? marcados.filter((x) => x !== b.id) : [...marcados, b.id])} /><span class="cresce"><b>${b.nome}</b> <span class="suave">${detalhe(b)}</span></span></label>`)}</div><//>`;
}

export const resumoFaixas = (r) => `${r.faixas.map(([km, v]) => `Até ${kmTexto(km)}, ${reais(v)}`).join('. ')}. Mais longe, ${reais(r.alem)}.`;
