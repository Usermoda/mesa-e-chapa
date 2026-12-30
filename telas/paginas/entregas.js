// =====================================================================
// ENTREGAS: onde está cada pedido, do aplicativo até a casa do cliente
// =====================================================================
import { html, useState, useEffect, api, useDados, useApp, pode, reais, hora, telefone, recado, Acao, Campo, Confirmar, Janela, Espera, NaoEsqueca } from '/base.js';
import { Icone } from '/icones.js';
import { Receber } from '/paginas/receber.js';
import { BotaoNota } from '/paginas/papel-na-tela.js';

// Colunas da tela: [etapa, nome, nome curto para o celular, ícone, cor]. "Novos" são os que chegaram do aplicativo
const COLUNAS = [
  ['novo', 'Novos', 'Novos', 'celular', 'var(--laranja)'],
  ['cozinha', 'Na cozinha', 'Cozinha', 'cozinha', '#8A5A00'],
  ['rua', 'Na rua', 'Na rua', 'moto', 'var(--azul)'],
  ['entregue', 'Entregues', 'Entregues', 'certo', 'var(--cor-escura)'],
];

// Cada coluna rola por dentro. No celular só aparece a coluna da aba escolhida.
const ESTILO = `
.entregas-quadro { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); grid-template-rows: minmax(0, 1fr); gap: .5rem; padding: .2rem .8rem .8rem; } .entregas-quadro.sem-novos { grid-template-columns: minmax(0, .62fr) repeat(3, minmax(0, 1fr)); }
.entregas-coluna { min-height: 0; min-width: 0; display: flex; flex-direction: column; background: #E7EDE9; border-radius: 16px; }
.entregas-coluna > h2 { flex: none; display: flex; align-items: center; gap: .5rem; padding: .7rem .8rem; font-size: 1.05rem; line-height: 1.15; } .entregas-coluna > h2 .bolha { margin-left: auto; background: #FFF; }
.entregas-lista { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 .45rem .6rem; display: flex; flex-direction: column; gap: .6rem; }
.entregas-pedido { flex: none; padding: .75rem .7rem; display: flex; flex-direction: column; gap: .55rem; overflow-wrap: anywhere; line-height: 1.3; }
.entregas-linha { display: flex; gap: .5rem; align-items: flex-start; } .entregas-linha .icone { margin-top: .12rem; color: var(--suave); }
@media (max-height: 620px) { .entregas-pedido > :first-child { order: -2; } .entregas-pedido > .botao { order: -1; } } /* tela baixa: o botão principal sobe */
html.letra-enorme .entregas-linha .icone { display: none; } /* letra enorme: sobra mais lugar para o texto */
.entregas-itens { border-top: 1px solid var(--fio); border-bottom: 1px solid var(--fio); padding: .5rem 0; }
.entregas-motoboy { display: flex; gap: .45rem; align-items: center; border-radius: 10px; padding: .4rem .6rem; font-size: .92rem; font-weight: 600; line-height: 1.2; background: var(--azul-claro); color: #173F7A; } .entregas-motoboy.entregue { background: var(--cor-clara); color: var(--cor-escura); } .entregas-motoboy.voltou { background: var(--vermelho-claro); color: #7E1712; }
.entregas-mais { display: flex; flex-wrap: wrap; gap: .5rem; } .entregas-mais > .botao { flex: 1 1 8rem; font-size: .95rem; padding: .3rem .5rem; min-height: 48px; }
.entregas-online .botao { min-height: 2.6rem; padding: .25rem .8rem; }
.entregas-abas { display: none; }
@media (max-width: 760px) {
  .entregas-quadro, .entregas-quadro.sem-novos { grid-template-columns: minmax(0, 1fr); padding: 0; } .entregas-coluna { display: none; background: none; border-radius: 0; } .entregas-coluna.vendo { display: flex; } .entregas-coluna > h2 { display: none; } .entregas-lista { padding: .2rem .9rem 1rem; }
  .entregas-abas { display: flex; width: 100%; } .entregas-abas button { flex: 1 1 auto; min-width: 0; flex-direction: column; justify-content: center; gap: .1rem; padding: .3rem .1rem; font-size: .88rem; min-height: 3.1rem; } .entregas-abas .bolha { background: #FFF; } .entregas-abas .tem .bolha { background: var(--amarelo); }
}`;

// O motoboy já entregou, mas o caixa ainda não recebeu o dinheiro que está com ele
const faltaAcertar = (v) => v.entrega_status === 'rua' && v.motoboy?.resultado === 'entregue';
const ondeEsta = (v) => (faltaAcertar(v) ? 'entregue' : v.entrega_status);

export function Entregas() {
  const { dados, erro, recarregar } = useDados('/entregas');
  const [receber, abrirReceber] = useState(null);   // { venda, entregar } entregar = marcar como entregue depois de receber
  const [cancelar, abrirCancelar] = useState(null), [recusar, abrirRecusar] = useState(null);
  const { dados: online, recarregar: verOnline } = useDados('/cardapio-online');
  // Celular: começa pelos pedidos novos, se houver. Depois disso, só muda quando a pessoa toca.
  const [aba, mudarAba] = useState('');
  useEffect(() => { if (dados && !aba) mudarAba(dados.some((v) => v.entrega_status === 'novo') ? 'novo' : 'cozinha'); }, [dados, aba]);
  if (!dados) return html`<${Espera} erro=${erro} />`;

  const andar = async (v, para) => { await api('/entregas/' + v.id, { para }); await recarregar(); };
  // Só marca como entregue quando está tudo pago. Se falta, abre o Receber antes.
  const entregar = async (v) => { if (v.falta > 0) abrirReceber({ venda: v, entregar: true }); else { await andar(v, 'entregue'); recado(`Pedido ${v.rotulo} entregue.`); } };
  const recebeu = async () => {
    const { venda, entregar: marcar } = receber; abrirReceber(null);
    try {
      const v = await api('/vendas/' + venda.id); // confere no servidor quanto ainda falta
      if (marcar && v.falta === 0 && v.entrega_status !== 'entregue') { await andar(v, 'entregue'); recado(`Pedido ${v.rotulo} entregue.`); } else await recarregar();
    } catch (e) { recado(e.message, true); }
  };
  const acoes = { andar, entregar, receber: (venda) => abrirReceber({ venda, entregar: false }), cancelar: abrirCancelar, recusar: abrirRecusar };
  const pausar = async (sim) => { await api('/cardapio-online/pausar', { pausar: sim }); await verOnline(); recado(sim ? 'Pausado. Volta sozinho na próxima abertura.' : 'Recebendo pedidos de novo'); };

  const daEtapa = (etapa) => dados.filter((v) => ondeEsta(v) === etapa);
  return html`<div class="tela"><style>${ESTILO}</style>
    <div class="tela-topo"><h1>Entregas</h1>
      ${online?.ligado && html`<div class="linha entregas-online" role="group" aria-label="Cardápio online"><span class=${'etiqueta ' + (online.pausado ? 'amarela' : online.aberto ? 'verde' : '')}>${online.pausado ? 'Cardápio online pausado' : online.aberto ? 'Recebendo pedidos online' : `Cardápio online fechado${online.abre ? `. Abre ${online.abre}` : ''}`}</span>
        ${(online.aberto || online.pausado) && html`<${Acao} classe="claro" fazer=${() => pausar(!online.pausado)}>${online.pausado ? 'Voltar a receber' : 'Pausar'}<//>`}</div>`}
      <div class="abas entregas-abas" role="group" aria-label="Onde está o pedido">${COLUNAS.map(([etapa, , curto]) => html`<button key=${etapa} type="button" class=${etapa !== 'entregue' && daEtapa(etapa).length ? 'tem' : ''} aria-pressed=${aba === etapa} onClick=${() => mudarAba(etapa)}><span class="bolha">${daEtapa(etapa).length}</span>${curto}</button>`)}</div>
      ${erro && html`<p class="aviso erro" role="alert" style="flex:1 0 100%">${erro}</p>`}</div>
    <div class=${'entregas-quadro' + (daEtapa('novo').length ? '' : ' sem-novos')}>${COLUNAS.map(([etapa, nome, , icone, cor]) => {
      // O pedido mais antigo fica em cima; nos entregues, o mais novo
      const lista = daEtapa(etapa); if (etapa !== 'entregue') lista.reverse(); else lista.sort((a, b) => faltaAcertar(b) - faltaAcertar(a)); // primeiro os que ainda precisam de alguém
      return html`<section key=${etapa} class=${'entregas-coluna' + (aba === etapa ? ' vendo' : '')} aria-label=${nome}><h2 style=${`color:${cor}`}><${Icone} nome=${icone} t="1.25" />${nome}<span class="bolha">${lista.length}</span></h2>
        <div class="entregas-lista">${lista.length === 0 && html`<p class="suave" style="text-align:center;padding:1.2rem .3rem">${etapa === 'novo' ? 'Os pedidos do cardápio online e dos aplicativos aparecem aqui.' : 'Nenhum pedido.'}</p>`}
        ${lista.map((v) => html`<${Pedido} key=${v.id} v=${v} acoes=${acoes} />`)}</div></section>`;
    })}</div>
    ${receber && html`<${Receber} venda=${receber.venda} fechar=${() => { abrirReceber(null); recarregar(); }} pronto=${recebeu} />`}
    ${recusar && html`<${Recusar} v=${recusar} fechar=${() => abrirRecusar(null)} pronto=${recarregar} />`}
    ${cancelar && html`<${Confirmar} titulo=${`Cancelar o pedido ${cancelar.rotulo}?`} texto=${cancelar.pago > 0 ? `O cliente já pagou ${reais(cancelar.pago)}. Devolva o dinheiro para ele.` : 'A cozinha recebe o aviso do cancelamento.'} botao="Cancelar pedido" pedirMotivo fechar=${() => abrirCancelar(null)}
      fazer=${async (motivo) => { try { await api(`/vendas/${cancelar.id}/cancelar`, { motivo }); await recarregar(); recado('Pedido cancelado.'); } catch (e) { recado(e.message, true); } }} />`}
  </div>`;
}

// Recusar um pedido do cardápio online. O motivo aparece na página do cliente, então já deixamos os mais comuns prontos.
const MOTIVOS = ['Muitos pedidos agora', 'Acabou um dos itens', 'Não entregamos neste endereço', 'Já estamos fechando'];
export function Recusar({ v, fechar, pronto }) {
  const [motivo, mudar] = useState('');
  const recusar = async () => { await api(`/entregas/${v.id}/recusar`, { motivo: motivo.trim() }); await pronto(); recado(`Pedido ${v.rotulo} recusado.`); fechar(); };
  return html`<${Janela} titulo=${`Recusar o pedido ${v.rotulo}?`} fechar=${fechar} pe=${html`<${Acao} classe="perigo grande largo" disabled=${!motivo.trim()} fazer=${recusar}>Recusar o pedido<//>`}>
    <p>O cliente vê o motivo na página dele.</p><div class="coluna" style="gap:.5rem">${MOTIVOS.map((m) => html`<button key=${m} type="button" class="escolha" style="text-align:left" aria-pressed=${motivo === m} onClick=${() => mudar(m)}>${m}</button>`)}</div>
    <${Campo} nome="Ou escreva outro motivo" valor=${MOTIVOS.includes(motivo) ? '' : motivo} mudar=${mudar} maxlength="100" /><//>`;
}

// Quanto cobrar e quanto troco levar
function Pagamento({ v }) {
  if (v.falta === 0) return html`<div class="entregas-linha forte" style="color:var(--cor-escura)"><${Icone} nome="certo" t="1.15" />${v.pago_online > 0 ? 'Já pagou no aplicativo' : 'Já está pago'}</div>`;
  const troco = v.troco_para - v.falta;
  return html`<div class="entregas-linha"><${Icone} nome="dinheiro" t="1.15" /><div><b style="color:var(--laranja)">Cobrar ${reais(v.falta)}</b><br />${v.pagamento_previsto}
    ${troco > 0 && html`<br />Levar ${reais(troco)} de troco (para ${reais(v.troco_para)})`}${/cart/i.test(v.pagamento_previsto) && v.tipo === 'entrega' && html`<br />Levar a máquina de cartão`}</div></div>`;
}

// Com quem está o pedido. Só aparece quando um motoboy pegou a entrega no aplicativo dele.
function Motoboy({ m }) {
  if (!m?.nome) return null;
  const chegou = m.chegou_em ? ` Chegou no cliente às ${hora(m.chegou_em)}.` : '';
  const texto = m.resultado === 'entregue' ? `${m.nome} entregou às ${hora(m.resultado_em)}`
    : m.resultado === 'voltou' ? `${m.nome} não conseguiu entregar${m.motivo ? `: ${m.motivo}` : ''}` : `Com ${m.nome} desde ${hora(m.saiu_em)}`;
  const horas = m.resultado ? ` Saiu às ${hora(m.saiu_em)}.${chegou}` : chegou;
  return html`<div class=${'entregas-motoboy ' + (m.resultado || '')}><${Icone} nome=${m.resultado === 'voltou' ? 'alerta' : 'moto'} t="1.15" /><span>${texto}${horas && html`<br /><small>${horas.trim()}</small>`}</span></div>`;
}

function Pedido({ v, acoes }) {
  const { eu } = useApp();
  const etapa = v.entrega_status, retirada = v.tipo === 'retirada', itens = v.itens.filter((i) => !i.cancelado_em);
  const nome = html`<div class="linha entre quebra" style="gap:0 .6rem"><h3>Pedido ${v.rotulo}</h3><span class="valor forte">${reais(v.total)}</span></div>
    ${v.canal && html`<div><span class="etiqueta amarela">${v.canal}: pedido ${v.externo_numero}</span></div>`}
    ${v.online && html`<div class="linha quebra" style="gap:.35rem"><span class="etiqueta azul">Cardápio online</span>${v.online.primeiro && html`<span class="etiqueta amarela">Primeiro pedido</span>`}</div>`}`;
  if (faltaAcertar(v)) return html`<article class="cartao entregas-pedido" aria-label=${'Pedido ' + v.rotulo} style="border:2px solid var(--amarelo)">${nome}<div>${v.cliente?.nome || 'Cliente'}</div><${Motoboy} m=${v.motoboy} />
    <div class="entregas-linha"><${Icone} nome="dinheiro" t="1.15" /><div>${v.falta > 0 ? html`<b style="color:var(--laranja)">Falta receber ${reais(v.falta)} do motoboy</b><br />${v.motoboy.forma || v.pagamento_previsto}` : html`<b>Já está pago</b>`}</div></div>
    <${Acao} classe="largo" style="min-height:48px" fazer=${() => acoes.entregar(v)}>${v.falta > 0 ? 'Receber do motoboy' : 'Fechar o pedido'}<//></article>`;
  if (etapa === 'entregue') return html`<article class="cartao entregas-pedido" aria-label=${'Pedido ' + v.rotulo} style="gap:.3rem">${nome}<div>${v.cliente?.nome || 'Cliente'}</div><div class="suave">${retirada ? 'Veio buscar' : v.bairro}</div><${Motoboy} m=${v.motoboy} /></article>`;
  const entregaAgora = etapa === 'rua' || (etapa === 'cozinha' && retirada);
  const receberJa = etapa === 'cozinha' && !retirada && v.falta > 0, novoOnline = !!v.online && etapa === 'novo', podeCancelar = !v.canal && !novoOnline && pode(eu, 'gestor');
  return html`<article class="cartao entregas-pedido" aria-label=${'Pedido ' + v.rotulo}>${nome}
    ${etapa === 'cozinha' && v.cozinha_pronta && html`<div><span class="etiqueta verde">Pronto na cozinha</span></div>`}
    <${Motoboy} m=${v.motoboy} />
    <div class="entregas-linha"><${Icone} nome="pessoa" t="1.15" /><div><b>${v.cliente?.nome || 'Cliente'}</b>${v.cliente?.telefone && html`<br /><span class="valor">${telefone(v.cliente.telefone)}</span>`}${v.online?.cadastro && v.online.cadastro !== v.cliente?.nome && html`<br /><span class="suave">Telefone já cadastrado: ${v.online.cadastro}</span>`}<br /><span class="suave">Pediu às ${hora(v.aberta_em)}</span></div></div>
    <div class="entregas-linha"><${Icone} nome=${retirada ? 'sacola' : 'lugar'} t="1.15" /><div>${retirada ? html`<b>O cliente vem buscar</b>` : html`<b>${v.bairro}</b><br />${v.endereco}`}</div></div>
    <div class="entregas-itens">${itens.map((i) => html`<div key=${i.id}><b>${i.qtd}x</b> ${i.nome}${i.detalhes && html`<div style="padding-left:1.6rem;color:var(--laranja);font-weight:600;font-size:.95rem">${i.detalhes}</div>`}</div>`)}
      ${v.recado && html`<div style="padding-top:.3rem"><b>Recado:</b> ${v.recado}</div>`}</div>
    <${NaoEsqueca} d=${v.destaque} />
    <${Pagamento} v=${v} />
    ${etapa === 'novo' && html`<${Acao} classe="largo" style="min-height:48px" fazer=${() => acoes.andar(v, 'cozinha')}>Aceitar pedido<//>`}
    ${novoOnline && html`<div class="entregas-mais"><a class="botao claro" href=${`https://wa.me/55${v.cliente.telefone}`} target="_blank" rel="noopener"><${Icone} nome="telefone" t="1.05" />WhatsApp</a><button type="button" class="botao perigo" onClick=${() => acoes.recusar(v)}>Recusar</button></div>`}
    ${etapa === 'cozinha' && !retirada && html`<${Acao} classe="largo" style="min-height:48px" fazer=${() => acoes.andar(v, 'rua')}>Saiu para entrega<//>`}
    ${entregaAgora && html`<${Acao} classe="largo" style="min-height:48px" fazer=${() => acoes.entregar(v)}>${v.falta > 0 ? 'Receber e entregar' : retirada ? 'Cliente buscou' : 'Foi entregue'}<//>`}
    ${v.online && etapa !== 'novo' && v.cliente?.telefone && html`<div class="entregas-mais"><a class="botao claro" href=${`https://wa.me/55${v.cliente.telefone}?text=${encodeURIComponent(v.online.mensagem)}`} target="_blank" rel="noopener"><${Icone} nome="telefone" t="1.05" />${retirada ? 'Avisar que está pronto' : 'Avisar no WhatsApp'}</a></div>
      ${v.online.avisos && html`<p class="suave" style="font-size:.92rem">Este cliente já recebe os avisos ${retirada ? 'de aceito e entregue ' : ''}no celular.</p>`}`}
    ${(etapa !== 'novo' || podeCancelar) && html`<div class="entregas-mais">
      ${etapa !== 'novo' && html`<${BotaoNota} vendaId=${v.id} nome="Imprimir a nota" />`}
      ${receberJa && html`<button type="button" class="botao claro" onClick=${() => acoes.receber(v)}>Já pagou? Receber agora</button>`}
      ${podeCancelar && html`<button type="button" class="botao perigo" onClick=${() => acoes.cancelar(v)}>Cancelar pedido</button>`}</div>`}
    ${v.canal && html`<p class="suave" style="font-size:.92rem">Para cancelar, use o aplicativo ${v.canal}.</p>`}
  </article>`;
}
