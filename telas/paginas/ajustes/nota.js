// AJUSTES > NOTA FISCAL (só o Admin): guarda os dados, ainda não emite
import { html, Campo, Lista } from '/base.js';
import { Parte, Salvar, Liga } from '/paginas/ajustes/comum.js';

const REGIMES = ['MEI', 'Simples Nacional', 'Lucro Presumido', 'Lucro Real'];
const ESTADOS = 'AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO'.split(' ');

export function NotaFiscal({ a }) {
  const campo = (k) => ({ valor: a.valor(k), mudar: (v) => a.mudar(k, v) }), regime = a.valor('regime_tributario'), n = a.dados.notas.guardadas;
  return html`<${Parte} a=${a} pe=${html`<${Salvar} a=${a} />`}>
    <div class="aviso">O programa ainda não emite nota fiscal. Nada é enviado para a Receita.<div style="font-weight:450">Os dados de cada venda ficam guardados para quando a emissão existir. Até lá, continue emitindo como o seu contador orienta.</div></div>
    <div class="cartao coluna aj-ligas"><p><b>${n === 1 ? '1 venda guardada' : `${n} vendas guardadas`}</b> para a nota.</p>
    <${Liga} a=${a} chave="fiscal_preparar" nome="Guardar os dados de cada venda" ajuda="Recomendado. Não muda nada na hora de vender." /></div>
    <div class="cartao coluna"><h3>Dados da empresa</h3><p class="suave">Peça para o seu contador conferir tudo desta tela.</p>
    <div class="aj-dois">
      <${Campo} nome="CNPJ" inputmode="numeric" maxlength="20" placeholder="00.000.000/0000-00" ...${campo('cnpj')} />
      <${Campo} nome="Razão social" ajuda="O nome da empresa no CNPJ." maxlength="120" ...${campo('razao_social')} />
      <${Campo} nome="Inscrição estadual" maxlength="20" ...${campo('inscricao_estadual')} />
      <${Lista} nome="Regime tributário" ...${campo('regime_tributario')} opcoes=${[['', 'Não sei, vou perguntar'], ...[...new Set([...REGIMES, ...(regime ? [regime] : [])])].map((r) => [r, r])]} />
      <${Campo} nome="Endereço da empresa" maxlength="200" ...${campo('endereco_fiscal')} />
      <${Lista} nome="Estado" ...${campo('uf')} opcoes=${[['', 'Escolha'], ...ESTADOS.map((e) => [e, e])]} />
      <${Campo} nome="Código da cidade no IBGE" ajuda="São 7 números. O contador sabe." inputmode="numeric" maxlength="7" ...${campo('municipio_ibge')} />
    </div></div><//>`;
}
