// =====================================================================
// TROCAR OU JUNTAR MESAS. Usado pelo garçom e pelo caixa.
//   Trocar   a conta vai para uma mesa livre
//   Juntar   as mesas escolhidas, livres ou ocupadas, passam a usar esta conta.
//            Elas ficam livres sozinhas quando a conta é paga.
// aoMudar(venda) recebe a conta já com a mesa certa
// =====================================================================
import { html, useState, useApp, useDados, api, reais, recado, Acao, Janela, Espera } from '/base.js';
import { comErro, Erro } from '/paginas/receber.js';

export const nomeMesa = (config, mesa, juntas = []) => `${config.palavra_mesa} ${[mesa, ...juntas].join(' + ')}`;

export function TrocarOuJuntar({ mesa, juntas = [], fechar, aoMudar }) {
  const { config } = useApp(), palavra = config.palavra_mesa, plural = palavra.toLowerCase() + 's';
  const { dados: mesas, erro: erroMesas } = useDados('/mesas');
  const [modo, mudarModo] = useState('trocar');
  const [escolhidas, escolher] = useState([]);
  const [erro, mudarErro] = useState('');
  const trocando = modo === 'trocar', outras = mesas?.filter((m) => m.mesa !== mesa && !m.junta_com) || [];
  const lista = trocando ? outras.filter((m) => !m.venda_id) : outras, ocupadas = outras.filter((m) => escolhidas.includes(m.mesa) && m.venda_id);
  const mudar = (m) => { mudarModo(m); escolher([]); mudarErro(''); };
  const tocar = (n) => escolher(trocando ? [n] : escolhidas.includes(n) ? escolhidas.filter((x) => x !== n) : [...escolhidas, n].sort((a, b) => a - b));
  const emTexto = escolhidas.join(', ').replace(/, (\d+)$/, ' e $1');

  const salvar = comErro(mudarErro, async () => {
    const v = trocando ? await api(`/mesas/${mesa}/trocar`, { para: escolhidas[0] }) : await api(`/mesas/${mesa}/juntar`, { mesas: escolhidas });
    recado(trocando ? `A conta está na ${palavra} ${v.mesa}.` : `Juntas: ${nomeMesa(config, v.mesa, v.juntas)}.`); fechar(); await aoMudar(v);
  });
  const separar = (n) => comErro(mudarErro, async () => { const v = await api(`/mesas/${n}/separar`, {}); recado(`A ${palavra} ${n} está livre.`); fechar(); await aoMudar(v); });

  return html`<${Janela} titulo=${nomeMesa(config, mesa, juntas)} largura="44rem" fechar=${fechar} pe=${html`<${Erro} texto=${erro} />
      <${Acao} classe="grande largo" disabled=${!escolhidas.length} fazer=${salvar}>${!escolhidas.length ? 'Escolha acima' : trocando ? `Levar para a ${palavra} ${escolhidas[0]}` : `Juntar com ${emTexto}`}<//>`}>
    <div class="abas" role="group" aria-label="O que fazer"><button type="button" aria-pressed=${trocando} data-tecla="T" onClick=${() => mudar('trocar')}>Trocar de ${palavra.toLowerCase()}</button><button type="button" aria-pressed=${!trocando} data-tecla="J" onClick=${() => mudar('juntar')}>Juntar ${plural}</button></div>
    ${!trocando && juntas.length > 0 && html`<div class="linha quebra">${juntas.map((n) => html`<${Acao} key=${n} classe="claro" fazer=${separar(n)}>Separar a ${n}<//>`)}</div>`}
    <p>${trocando ? 'Para qual a conta vai? Aqui aparecem só as livres.' : `Toque em todas que vão ficar junto com a ${mesa}, livres ou ocupadas.`}</p>
    ${!mesas ? html`<${Espera} erro=${erroMesas} />` : !lista.length ? html`<p class="aviso">Nenhuma ${palavra.toLowerCase()} ${trocando ? 'livre' : 'para juntar'}.</p>` : html`
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(5.6rem,1fr));gap:.6rem">${lista.map((m) => html`<button type="button" class="escolha" key=${m.mesa} aria-pressed=${escolhidas.includes(m.mesa)} aria-label=${`${palavra} ${m.mesa}, ${m.venda_id ? 'ocupada' : 'livre'}`} onClick=${() => tocar(m.mesa)}>
        <div style="font-size:1.3rem">${m.mesa}</div><div class="valor" style="font-size:.85rem;font-weight:450">${m.venda_id ? reais(m.total) : 'Livre'}</div></button>`)}</div>`}
    ${!trocando && ocupadas.length > 0 && html`<p class="aviso">As contas viram uma só, na ${palavra} ${mesa}. Não dá para separar os itens depois.</p>`}<//>`;
}
