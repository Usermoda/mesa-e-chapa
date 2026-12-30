// =====================================================================
// AJUSTES: o menu de assuntos e a parte que todos os assuntos usam.
// Cada assunto fica num arquivo da pasta "ajustes".
// =====================================================================
import { html, useState, useApp, useDados, api, recado, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { Restaurante } from '/paginas/ajustes/restaurante.js';
import { Loja } from '/paginas/ajustes/loja.js';
import { MatrizEFiliais } from '/paginas/ajustes/lojas.js';
import { Computadores } from '/paginas/ajustes/computadores.js';
import { Cardapio } from '/paginas/ajustes/cardapio.js';
import { CardapioOnline } from '/paginas/ajustes/online.js';
import { WhatsApp } from '/paginas/ajustes/whatsapp.js';
import { Bairros } from '/paginas/ajustes/bairros.js';
import { Formas } from '/paginas/ajustes/listas.js';
import { Mapa } from '/paginas/ajustes/mapa.js';
import { AjustesCaixa } from '/paginas/ajustes/caixa.js';
import { Impressoras } from '/paginas/ajustes/impressoras.js';
import { Modelos } from '/paginas/ajustes/modelos.js';
import { Celulares } from '/paginas/ajustes/celulares.js';
import { Usuarios } from '/paginas/ajustes/usuarios.js';
import { Aplicativos } from '/paginas/ajustes/aplicativos.js';
import { NotaFiscal } from '/paginas/ajustes/nota.js';
import { Licenca } from '/paginas/ajustes/licenca.js';
import { Copia } from '/paginas/ajustes/copia.js';
import { Sobre } from '/paginas/ajustes/sobre.js';

// [endereço, nome no menu, componente, só o Admin vê?, ajustes gerais que esse assunto muda, ícone (telas/icones.js)]
// Para criar um assunto: acrescente uma linha aqui e monte a tela dele com a peça Parte (ajustes/comum.js).
const ASSUNTOS = [
  ['restaurante', 'Restaurante', Restaurante, false, ['nome_restaurante', 'nome_programa', 'logo', 'logo_papel', 'cor', 'letra', 'palavra_mesa', 'qtd_mesas', 'usa_mesas', 'usa_balcao', 'usa_delivery', 'rodape_cupom'], 'loja'],
  ['loja', 'Cadastro da loja', Loja, false, ['origem_rua', 'origem_numero', 'origem_bairro', 'loja_telefone', 'loja_cep', 'loja_complemento', 'loja_cidade', 'loja_uf', 'cnpj', 'razao_social'], 'lugar'],
  ['lojas', 'Matriz e filiais', MatrizEFiliais, true, ['tipo_loja', 'nome_loja'], 'lojas'],
  ['cardapio', 'Cardápio', Cardapio, false, [], 'cardapio'],
  ['online', 'Cardápio online', CardapioOnline, false, ['online_ligado', 'online_aceitar', 'online_buscar', 'online_som', 'online_horarios', 'online_prazo', 'online_prazo_buscar', 'online_minimo', 'online_whatsapp', 'online_chamada', 'online_mensagem'], 'sacola'],
  ['whatsapp', 'WhatsApp', WhatsApp, false, [], 'recado'],
  ['bairros', 'Bairros e taxas', Bairros, false, [], 'bairro'],
  ['mapa', 'Mapa das entregas', Mapa, false, ['origem_rua', 'origem_numero', 'origem_bairro'], 'lugar'],
  ['formas', 'Formas de pagamento', Formas, false, [], 'cartao'],
  ['caixa', 'Caixa', AjustesCaixa, false, ['pedir_inicial', 'comprovante_auto', 'ver_nota', 'abrir_gaveta', 'fechamento_cego', 'servico_pct', 'desconto_max', 'avisar_retirada', 'estoque_bloquear', 'fiscal_pedir_cpf', 'zerar_pedidos', 'zerar_hora'], 'dinheiro'],
  ['impressoras', 'Impressoras', Impressoras, false, ['rede_sem_acento'], 'impressora'],
  ['modelos', 'Modelos de impressão', Modelos, false, ['modelo_balcao', 'modelo_cozinha', 'modelo_motoboy', 'rodape_cupom', 'logo_papel'], 'conta'],
  ['celulares', 'Celulares', Celulares, false, [], 'celular'],
  ['computadores', 'Computadores', Computadores, false, [], 'computador'],
  ['usuarios', 'Usuários', Usuarios, true, [], 'clientes'],
  ['aplicativos', 'Aplicativos', Aplicativos, true, [], 'ligado'],
  ['nota', 'Nota fiscal', NotaFiscal, true, ['fiscal_preparar', 'razao_social', 'cnpj', 'inscricao_estadual', 'regime_tributario', 'endereco_fiscal', 'municipio_ibge', 'uf'], 'nota'],
  ['copia', 'Cópia de segurança', Copia, true, [], 'copia'],
  ['licenca', 'Licença', Licenca, true, [], 'cadeado'],
  ['sobre', 'Sobre e minha senha', Sobre, false, [], 'info'],
];

// No computador o menu de assuntos fica ao lado. No celular aparece uma coisa de cada vez.
const ESTILO = `
.aj { height: 100%; display: grid; grid-template-columns: 15rem minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); }
.aj-menu { background: #FFF; border-right: 1px solid var(--fio); } .aj-menu .tela-topo { padding: .9rem 1.1rem .5rem; } .aj-menu .tela-meio { padding: .2rem .6rem .8rem; display: flex; flex-direction: column; gap: .15rem; }
.aj-assunto { font: inherit; font-weight: 600; color: var(--texto); background: none; border: 0; border-radius: 10px; flex: none; min-height: 2.75rem; padding: .3rem .6rem; display: flex; align-items: center; gap: .7rem; text-align: left; line-height: 1.15; cursor: pointer; }
.aj-assunto .icone { color: var(--suave); } .aj-assunto:hover { background: var(--fundo); }
.aj-assunto[aria-current] { background: var(--cor-clara); color: var(--cor-escura); font-weight: 750; } .aj-assunto[aria-current] .icone { color: var(--cor); }
.aj-assunto .aj-seta { display: none; margin-left: auto; }
.aj-titulo { flex: 1 1 auto; }
.aj-corpo { overflow-y: auto; } .aj-corpo > .tela-topo { min-height: 4.2rem; } .aj-corpo > .tela-meio { display: flex; flex-direction: column; gap: 1rem; } .aj-corpo > .tela-meio > * { flex: none; }
.aj-barra { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; padding: 0 1.2rem .7rem; } .aj-barra .campo { flex: 1 1 7rem; }
.aj-janela-pe .botao { padding: .4rem .7rem; }
.aj-pe { display: flex; justify-content: flex-end; } .aj-pe .botao { min-width: min(100%, 18rem); }
.aj-blocos { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 21rem), 1fr)); gap: 1rem; align-items: start; }
.aj-cartoes { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr)); gap: .75rem; }
.aj-cartoes > .cartao { padding: .8rem; display: flex; flex-direction: column; justify-content: space-between; gap: .7rem; }
.aj-dois { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 10.5rem), 1fr)); gap: .9rem; align-items: start; }
.aj-ligas > .linha > .cresce { flex-basis: 9rem !important; } .aj-ligas > * + * { border-top: 1px solid var(--fio); padding-top: .8rem; }
.aj-botoes { display: flex; gap: .5rem; } .aj-botoes .botao { flex: 1 1 0; padding: .3rem .5rem; }
.aj-simbolo { width: 2.7rem; height: 2.7rem; border-radius: 10px; flex: none; display: grid; place-items: center; background: var(--cor-clara); color: var(--cor-escura); }
.aj .abas { flex-wrap: wrap; } .aj-voltar { display: none; }
.aj-resumo { cursor: pointer; font-weight: 700; min-height: 3rem; display: flex; align-items: center; }
.aj-resumo::before { content: '+'; font-size: 1.5rem; width: 1.6rem; flex: none; } .aj details[open] > summary::before { content: '−'; }
.aj p, .aj .forte, .aj small, .aj h2 { overflow-wrap: anywhere; }
/* Modelos de impressão usa a tela toda: o menu de assuntos some e aparece o Voltar */
.aj.aj-cheio { grid-template-columns: minmax(0, 1fr); } .aj-cheio > .aj-menu { display: none; } .aj-cheio .aj-voltar { display: inline-flex; }
@media (max-height: 620px) { .aj .tela-topo { padding-top: .55rem; padding-bottom: .5rem; } .aj-corpo > .tela-topo { min-height: 0; } .aj-assunto { min-height: 2.45rem; } .aj .tela-pe { padding: .55rem 1.2rem; } }
@media (max-width: 400px) { .aj-janela-pe .perigo .icone { display: none; } }
@media (max-width: 860px) {
  .aj { grid-template-columns: minmax(0, 1fr); } .aj.com-assunto > .aj-menu, .aj.sem-assunto > .aj-corpo { display: none; }
  .aj-menu { border-right: 0; } .aj-assunto { min-height: 3.1rem; } .aj-assunto .aj-seta { display: block; } .aj.sem-assunto .aj-assunto[aria-current] { background: none; color: inherit; font-weight: 600; }
  .aj-voltar { display: inline-flex; } .aj-corpo > .tela-topo > .botao { flex: 0 1 auto; } .aj-topo-botoes { width: 100%; gap: .5rem; } .aj-topo-botoes .botao { flex: 1 1 0; padding: .3rem .5rem; } .aj-corpo > .tela-topo { flex-wrap: wrap; } .aj-pe .botao { flex: 1; } .aj-barra { padding: 0 .9rem .6rem; } .aj-barra .abas { width: 100%; } .aj-barra .abas button { flex: 1 1 auto; justify-content: center; padding: .3rem .5rem; }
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
  const lista = ASSUNTOS.filter(([, , , soAdmin]) => !soAdmin || eu.papel === 'admin').filter(([x]) => x !== 'licenca' || dados.tem_licenca);
  const pedido = location.hash.split('/')[1];
  const [id, nome, Assunto, , chaves] = lista.find(([x]) => x === pedido) || lista[0];

  // "a" é o pacote que todo assunto recebe
  const a = {
    nome, dados, cfg, eu, recarregar, recarregarTudo,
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

  return html`<div class=${'aj ' + (pedido ? 'com-assunto' : 'sem-assunto') + (id === 'modelos' ? ' aj-cheio' : '')}><style>${ESTILO}</style>
    <nav class="tela aj-menu" aria-label="Assuntos dos ajustes"><div class="tela-topo"><h1>Ajustes</h1></div>
      <div class="tela-meio">${lista.map(([x, n, , , ks, icone]) => html`<button key=${x} type="button" class="aj-assunto" aria-current=${x === id ? 'page' : undefined} onClick=${() => ir('ajustes/' + x)}><${Icone} nome=${icone || 'ajustes'} />${n}${ks.some((k) => mudancas[k] !== undefined && lista.find((l) => l[4].includes(k))[0] === x) && html`<span class="etiqueta amarela">Falta salvar</span>`}<span class="aj-seta"><${Icone} nome="avancar" t="1.1" /></span></button>`)}</div></nav>
    <section class="tela aj-corpo" aria-label=${nome}><${Assunto} key=${id} a=${a} /></section></div>`;
}
