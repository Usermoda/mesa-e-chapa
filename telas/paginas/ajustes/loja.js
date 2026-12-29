// AJUSTES > CADASTRO DA LOJA: endereço, telefone e CNPJ
import { html, useDados, Campo, CampoFormato, Lista } from '/base.js';
import { Parte, Salvar } from '/paginas/ajustes/comum.js';
import { EnderecoRestaurante } from '/paginas/ajustes/mapa.js';

export const ESTADOS = 'AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO'.split(' ');

export function Loja({ a }) {
  const { dados: mapa } = useDados('/mapa'), campo = (k) => ({ valor: a.valor(k), mudar: (v) => a.mudar(k, v) });
  return html`<${Parte} a=${a} pe=${html`<${Salvar} a=${a} />`}><div class="aj-blocos">
    <div class="cartao coluna"><h3>Onde fica</h3><p class="suave">É daqui que saem as entregas. A rota e a taxa por quilometragem usam este endereço.</p>
      <${CampoFormato} formato="cep" nome="CEP" ...${campo('loja_cep')} />
      <${EnderecoRestaurante} valor=${a.valor} mudar=${a.mudar} temMapa=${mapa?.mapas.length > 0} />
      <${Campo} nome="Complemento" placeholder="Loja 2, fundos" maxlength="80" autocomplete="off" ...${campo('loja_complemento')} />
      <div class="aj-dois"><${Campo} nome="Cidade" maxlength="80" autocomplete="off" ...${campo('loja_cidade')} /><${Lista} nome="Estado" ...${campo('loja_uf')} opcoes=${[['', 'Escolha'], ...ESTADOS.map((e) => [e, e])]} /></div></div>
    <div class="cartao coluna"><h3>Contato e empresa</h3>
      <${CampoFormato} formato="telefone" nome="Telefone da loja" ...${campo('loja_telefone')} />
      ${a.eu.papel === 'admin' ? html`<${CampoFormato} formato="cnpj" nome="CNPJ" inputmode="text" ...${campo('cnpj')} /><${Campo} nome="Razão social" ajuda="O nome da empresa no CNPJ." maxlength="120" ...${campo('razao_social')} />`
        : html`<p class="suave">O CNPJ é mudado só pelo Admin.</p>`}
      <p class="suave">O nome e o logo ficam em <b>Restaurante</b>.</p></div></div><//>`;
}
