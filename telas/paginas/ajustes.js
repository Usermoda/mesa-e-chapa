// =====================================================================
// AJUSTES: o menu de assuntos e a parte que todos os assuntos usam.
// Cada assunto fica num arquivo da pasta "ajustes".
// =====================================================================
import { html, useState, useApp, useDados, api, recado, Espera } from '/base.js';
import { Restaurante } from '/paginas/ajustes/restaurante.js';
import { Cardapio } from '/paginas/ajustes/cardapio.js';
import { Bairros, Formas } from '/paginas/ajustes/listas.js';
import { Mapa } from '/paginas/ajustes/mapa.js';
import { AjustesCaixa } from '/paginas/ajustes/caixa.js';
import { Impressoras } from '/paginas/ajustes/impressoras.js';
import { Celulares } from '/paginas/ajustes/celulares.js';
import { Usuarios } from '/paginas/ajustes/usuarios.js';
import { Aplicativos } from '/paginas/ajustes/aplicativos.js';
import { NotaFiscal } from '/paginas/ajustes/nota.js';
import { Copia } from '/paginas/ajustes/copia.js';
import { Sobre } from '/paginas/ajustes/sobre.js';

// [endereço, nome no menu, componente, só o Admin vê?, ajustes gerais que esse assunto muda]
const ASSUNTOS = [
  ['restaurante', 'Restaurante', Restaurante, false, ['nome_restaurante', 'nome_programa', 'logo', 'cor', 'letra', 'palavra_mesa', 'qtd_mesas', 'usa_mesas', 'usa_balcao', 'usa_delivery', 'rodape_cupom']],
  ['cardapio', 'Cardápio', Cardapio, false, []],
  ['bairros', 'Bairros e taxas', Bairros, false, []],
  ['mapa', 'Mapa das entregas', Mapa, false, ['origem_rua', 'origem_numero', 'origem_bairro']],
  ['formas', 'Formas de pagamento', Formas, false, []],
  ['caixa', 'Caixa', AjustesCaixa, false, ['pedir_inicial', 'comprovante_auto', 'abrir_gaveta', 'fechamento_cego', 'servico_pct', 'desconto_max', 'avisar_retirada', 'estoque_bloquear', 'fiscal_pedir_cpf']],
  ['impressoras', 'Impressoras', Impressoras, false, ['rede_sem_acento']],
  ['celulares', 'Celulares', Celulares, false, []],
  ['usuarios', 'Usuários', Usuarios, true, []],
  ['aplicativos', 'Aplicativos', Aplicativos, true, []],
  ['nota', 'Nota fiscal', NotaFiscal, true, ['fiscal_preparar', 'razao_social', 'cnpj', 'inscricao_estadual', 'regime_tributario', 'endereco_fiscal', 'municipio_ibge', 'uf']],
  ['copia', 'Cópia de segurança', Copia, true, []],
  ['sobre', 'Sobre e minha senha', Sobre, false, []],
];

// No computador o menu fica ao lado. No celular aparece uma coisa de cada vez.
const ESTILO = `
.aj { display: grid; grid-template-columns: 15rem minmax(0, 1fr); gap: 1.2rem; align-items: start; }
.aj-menu { display: flex; flex-direction: column; gap: .4rem; }
.aj-menu .escolha { text-align: left; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .2rem .5rem; border-color: transparent; }
.aj-dois { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); gap: 1rem; align-items: start; }
.aj-item { border: 2px solid #C9D2CD; border-radius: var(--raio); padding: .8rem 1rem; }
.aj-linha { border-bottom: 1px solid #D5DBD8; padding: .7rem 0; }
.aj-salvar { position: sticky; bottom: 0; background: #FFF; padding: .7rem 0 0; }
.aj-voltar { display: none; }
.aj summary, .aj-resumo { cursor: pointer; font-weight: 700; min-height: 3rem; display: flex; align-items: center; }
.aj summary::before { content: '+'; font-size: 1.5rem; width: 1.6rem; flex: none; } .aj details[open] > summary::before { content: '−'; }
.aj p, .aj .forte, .aj small { overflow-wrap: anywhere; }
@media (max-width: 860px) {
  .aj { grid-template-columns: minmax(0, 1fr); }
  .aj.com-assunto .aj-menu, .aj.sem-assunto .aj-corpo { display: none; }
  .aj-voltar { display: inline-flex; align-self: flex-start; }
}`;

// O que a pessoa mudou e ainda não salvou. Fica aqui fora para não se perder ao trocar de tela.
let guardado = { de: 0, mudancas: {} };

export function Ajustes() {
  const { eu, ir, recarregarTudo } = useApp();
  const { dados, erro, recarregar } = useDados('/ajustes');
  const [mudancas, por] = useState(() => (guardado.de === eu.id ? guardado.mudancas : {}));
  const guardar = (m) => { guardado = { de: eu.id, mudancas: m }; por(m); };

  if (!dados) return html`<${Espera} erro=${erro} />`;
  const cfg = dados.config;
  const lista = ASSUNTOS.filter(([, , , soAdmin]) => !soAdmin || eu.papel === 'admin');
  const pedido = location.hash.split('/')[1];
  const [id, nome, Assunto, , chaves] = lista.find(([x]) => x === pedido) || lista[0];

  // "a" é o pacote que todo assunto recebe
  const a = {
    dados, cfg, eu, recarregar, recarregarTudo,
    // "salvo" só é preciso quando a tela mostra o valor de outro jeito (dinheiro, por exemplo)
    valor: (k, salvo = cfg[k]) => mudancas[k] ?? salvo,
    mudar: (k, v, salvo = cfg[k]) => { const m = { ...guardado.mudancas, [k]: String(v) }; if (m[k] === salvo) delete m[k]; guardar(m); },
    falta: chaves.some((k) => mudancas[k] !== undefined),
    // Manda para o servidor só o que mudou neste assunto. "converter" troca o texto da tela pelo valor do banco.
    salvar: async (converter = {}) => {
      const enviado = {}, corpo = {};
      for (const k of chaves) if (mudancas[k] !== undefined) { enviado[k] = mudancas[k]; corpo[k] = converter[k] ? converter[k](mudancas[k]) : mudancas[k]; }
      await api('/ajustes', corpo);
      await Promise.all([recarregar(), recarregarTudo()]);
      // O que foi digitado durante o envio continua como "falta salvar"
      guardar(Object.fromEntries(Object.entries(guardado.mudancas).filter(([k, v]) => enviado[k] !== v)));
      recado('Salvo');
    },
  };

  return html`<style>${ESTILO}</style><div class=${'aj ' + (pedido ? 'com-assunto' : 'sem-assunto')}>
    <nav class="aj-menu" aria-label="Assuntos dos ajustes"><h1 style="margin-bottom:.4rem">Ajustes</h1>
      ${lista.map(([x, n, , , ks]) => html`<button type="button" class="escolha" aria-current=${x === id ? 'page' : undefined} onClick=${() => ir('ajustes/' + x)}>${n}${ks.some((k) => mudancas[k] !== undefined) && html`<span class="etiqueta amarela" style="color:var(--texto)">Falta salvar</span>`}</button>`)}</nav>
    <section class="cartao coluna aj-corpo" aria-label=${nome}>
      <button type="button" class="botao claro aj-voltar" onClick=${() => ir('ajustes')}>Voltar aos assuntos</button>
      <${Assunto} key=${id} a=${a} /></section></div>`;
}
