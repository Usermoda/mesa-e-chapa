// AJUSTES > MAPA DAS ENTREGAS: a cidade e de onde o motoboy sai
import { html, useState, useDados, useEffect, api, Acao, Campo, Lista, Espera } from '/base.js';
import { Salvar } from '/paginas/ajustes/comum.js';

export function Mapa({ a }) {
  const { dados, erro, recarregar } = useDados('/mapa');
  const [uf, mudarUf] = useState(a.cfg.mapa_uf || a.cfg.uf || 'RS');
  const [cidades, porCidades] = useState(null), [codigo, escolher] = useState('');
  const baixando = dados?.baixando ?? null;
  // Enquanto baixa, pergunta a cada segundo como está
  useEffect(() => { if (baixando === null) return; const r = setInterval(recarregar, 1000); return () => clearInterval(r); }, [baixando === null]);
  if (!dados) return html`<${Espera} erro=${erro} />`;
  const campo = (k) => ({ valor: a.valor(k), mudar: (v) => a.mudar(k, v) }), m = dados.mapa;
  const buscar = async () => { const l = await api('/mapa/cidades/' + uf); porCidades(l); escolher(l.find((c) => c.nome === a.cfg.mapa_cidade)?.codigo || ''); };
  const baixar = async () => { await api('/mapa/baixar', { uf, codigo }); porCidades(null); await recarregar(); };

  return html`<h2>De onde o motoboy sai?</h2>
    <p>É o endereço do restaurante. A rota começa aqui.</p>
    <div class="aj-dois"><${Campo} nome="Rua" maxlength="120" ...${campo('origem_rua')} /><${Campo} nome="Número" maxlength="20" ...${campo('origem_numero')} /><${Campo} nome="Bairro" maxlength="80" ...${campo('origem_bairro')} /></div>
    ${m && a.cfg.origem_rua && !a.falta && html`<p class=${'aviso' + (dados.restaurante ? '' : ' erro')} role="status">${{ numero: 'Achamos o restaurante no mapa.', rua: 'Achamos a rua do restaurante. A posição é aproximada.', bairro: 'Achamos só o bairro. Confira a rua.' }[dados.restaurante] || 'Não achamos este endereço no mapa. Confira a rua, o bairro e a cidade.'}</p>`}
    <h2>Mapa da cidade</h2>
    ${m ? html`<p><b>${m.cidade} - ${m.uf}</b>, com ${Number(m.enderecos).toLocaleString('pt-BR')} endereços guardados neste computador.</p>` : html`<p>Baixe uma vez, com internet. Depois a rota é montada aqui mesmo, sem mandar o endereço do cliente para ninguém.</p>`}
    ${dados.erro && html`<p class="aviso erro" role="alert">${dados.erro}</p>`}
    ${baixando !== null ? html`<div role="status"><label class="campo">Baixando o mapa: ${baixando}%<progress max="100" value=${baixando} style="width:100%;height:1.4rem"></progress></label><p class="suave">Pode continuar usando o programa.</p></div>`
    : html`<div class="aj-dois"><${Lista} nome="Estado" valor=${uf} mudar=${(v) => { mudarUf(v); porCidades(null); }} opcoes=${dados.estados.map((x) => [x, x])} />
        ${cidades && html`<${Lista} nome="Cidade" valor=${codigo} mudar=${escolher} opcoes=${[['', 'Escolha a cidade'], ...cidades.map((c) => [c.codigo, c.nome])]} />`}</div>
      ${cidades ? html`<${Acao} classe="grande" disabled=${!codigo} fazer=${baixar}>Baixar o mapa desta cidade<//>` : html`<${Acao} classe="claro grande" fazer=${buscar}>${m ? 'Trocar ou atualizar a cidade' : 'Escolher a cidade'}<//>`}`}
    <p class="suave">Fonte: IBGE, Cadastro Nacional de Endereços para Fins Estatísticos (CNEFE), Censo 2022. Ruas novas podem não aparecer: a entrega funciona do mesmo jeito, só fica no fim da rota.</p>
    <${Salvar} a=${a} />`;
}
