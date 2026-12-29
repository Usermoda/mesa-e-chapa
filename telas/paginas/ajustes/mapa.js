// AJUSTES > MAPA DAS ENTREGAS: de onde o motoboy sai e as cidades em que o restaurante entrega
import { html, useState, useDados, useEffect, useRef, api, recado, semAcento, Acao, Campo, Lista, Confirmar, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { Parte, Salvar } from '/paginas/ajustes/comum.js';
import { AcharBairro } from '/paginas/rua.js';

// Mostra como está o download e pergunta de novo a cada segundo. estado = resposta de /mapa ou /mapa/bairros
export function Baixando({ estado, recarregar }) {
  const { baixando, cidade, fila } = estado;
  useEffect(() => { if (baixando === null) return; const r = setInterval(recarregar, 1000); return () => clearInterval(r); }, [baixando === null]);
  if (baixando === null) return null;
  return html`<div role="status"><label class="campo">Baixando ${cidade}: ${baixando}%<progress max="100" value=${baixando} style="width:100%;height:1.4rem;accent-color:var(--cor)"></progress></label><p class="suave">${fila.length > 0 && `Depois: ${fila.join(', ')}. `}Pode continuar usando o programa.</p></div>`;
}

// Escolhe o estado e a cidade e pede o mapa dela
export function EscolherCidade({ estado, pediu }) {
  const [uf, mudarUf] = useState(estado.mapas[0]?.uf || 'RS'), [cidades, porCidades] = useState(null), [codigo, escolher] = useState('');
  const buscar = async () => porCidades((await api('/mapa/cidades/' + uf)).filter((c) => !estado.mapas.some((m) => m.codigo === c.codigo)));
  const baixar = async () => { await api('/mapa/baixar', { uf, codigo }); porCidades(null); escolher(''); await pediu(); };
  return html`<div class="aj-dois"><${Lista} nome="Estado" valor=${uf} mudar=${(v) => { mudarUf(v); porCidades(null); escolher(''); }} opcoes=${estado.estados.map((x) => [x, x])} />
      ${cidades && html`<${Lista} nome="Cidade" valor=${codigo} mudar=${escolher} opcoes=${[['', 'Escolha a cidade'], ...cidades.map((c) => [c.codigo, c.nome])]} />`}</div>
    ${cidades ? html`<${Acao} classe="largo" disabled=${!codigo} fazer=${baixar}><${Icone} nome="baixar" t="1.15" />Baixar o mapa desta cidade<//>` : html`<${Acao} classe="claro largo" fazer=${buscar}>Escolher a cidade<//>`}`;
}

// Rua, número e bairro do restaurante. O bairro vem sozinho pela rua, se o mapa já foi baixado.
export function EnderecoRestaurante({ valor, mudar, temMapa }) {
  const aMao = useRef(!!valor('origem_bairro')); // o bairro foi escrito pela pessoa: o programa não troca sozinho
  const campo = (k) => ({ valor: valor(k), mudar: (v) => mudar(k, v) });
  const doMapa = (o, sozinho) => { if (sozinho && aMao.current) return; if (!sozinho) { aMao.current = true; mudar('origem_rua', o.rua); } if (o || valor('origem_bairro')) mudar('origem_bairro', o?.bairro || ''); };
  const igual = (o) => { const b = semAcento(valor('origem_bairro').trim()), x = semAcento(o.bairro); return b && (x === b || x.startsWith(b + ' ')); };
  return html`<${Campo} nome="Rua" maxlength="120" autocomplete="off" ...${campo('origem_rua')} />
    <div class="aj-dois"><${Campo} nome="Número" maxlength="20" autocomplete="off" ...${campo('origem_numero')} /><${Campo} nome="Bairro" maxlength="80" autocomplete="off" valor=${valor('origem_bairro')} mudar=${(v) => { aMao.current = !!v; mudar('origem_bairro', v); }} /></div>
    ${temMapa && html`<${AcharBairro} rua=${valor('origem_rua')} numero=${valor('origem_numero')} soAqui semTaxa eEste=${igual} escolher=${doMapa} />`}`;
}

export function Mapa({ a }) {
  const { dados, erro, recarregar } = useDados('/mapa');
  const [tirando, tirar] = useState(null);
  if (!dados) return html`<${Espera} erro=${erro} />`;
  const { mapas, principal } = dados;

  return html`<${Parte} a=${a} pe=${html`<${Salvar} a=${a} />`}><div class="aj-blocos">
    <div class="cartao coluna"><h3>De onde o motoboy sai?</h3><p class="suave">É o endereço do restaurante. A rota e a taxa por quilometragem começam aqui.</p>
      <${EnderecoRestaurante} valor=${a.valor} mudar=${a.mudar} temMapa=${mapas.length > 0} />
      ${mapas.length > 0 && a.cfg.origem_rua && !a.falta && html`<p class=${dados.restaurante ? 'linha forte' : 'aviso erro'} role="status">${dados.restaurante && html`<${Icone} nome="lugar" />`}${{ numero: 'Achamos o restaurante no mapa.', rua: 'Achamos a rua do restaurante. A posição é aproximada.', bairro: 'Achamos só o bairro. Confira a rua.' }[dados.restaurante] || 'Não achamos este endereço no mapa. Confira a rua, o bairro e a cidade.'}</p>`}</div>
    <div class="cartao coluna"><h3>Cidades onde você entrega</h3>
      ${!mapas.length && html`<p>Baixe uma vez, com internet. A primeira é a cidade do restaurante. Depois a rota é montada aqui mesmo, sem mandar o endereço do cliente para ninguém.</p>`}
      ${mapas.map((m) => html`<div key=${m.rotulo} role="group" aria-label=${m.rotulo} class="coluna" style="gap:.4rem;border-bottom:1px solid var(--fio);padding-bottom:.8rem">
        <div><b>${m.rotulo}</b>${m.rotulo === principal && html` <span class="etiqueta">Cidade do restaurante</span>`}<div class="suave">${Number(m.enderecos).toLocaleString('pt-BR')} endereços guardados neste computador</div></div>
        <div class="linha quebra">${m.rotulo !== principal && html`<${Acao} classe="claro" fazer=${async () => { await api('/mapa/principal', { cidade: m.rotulo }); await a.recarregar(); await recarregar(); }}>É a do restaurante<//>`}
          ${dados.baixando === null && html`<${Acao} classe="claro" fazer=${async () => { await api('/mapa/baixar', { uf: m.uf, codigo: m.codigo }); await recarregar(); }}>Baixar de novo<//>`}
          ${m.rotulo !== principal && html`<button type="button" class="botao claro" onClick=${() => tirar(m)}>Tirar</button>`}</div></div>`)}
      ${dados.erro && html`<p class="aviso erro" role="alert">${dados.erro}</p>`}
      <${Baixando} estado=${dados} recarregar=${recarregar} />
      ${mapas.length > 0 && html`<div class="forte">Outra cidade</div>`}<${EscolherCidade} estado=${dados} pediu=${recarregar} />
      <p class="suave">Fonte: IBGE, CNEFE, Censo 2022. Rua nova pode não aparecer: a entrega funciona igual, só fica no fim da rota.</p></div></div>
    ${tirando && html`<${Confirmar} titulo=${`Tirar ${tirando.cidade}?`} texto=${`Os bairros e as taxas de ${tirando.cidade} saem da lista. Ficam só os que têm cliente cadastrado.`} botao="Tirar" fechar=${() => tirar(null)}
      fazer=${async () => { await api('/mapa/tirar', { cidade: tirando.rotulo }); await a.recarregar(); await recarregar(); recado(`${tirando.cidade} saiu`); }} />`}<//>`;
}
