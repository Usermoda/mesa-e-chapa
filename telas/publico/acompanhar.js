// =====================================================================
// DEPOIS DE PEDIR: acompanhar o pedido, ver os anteriores e apagar os dados
// =====================================================================
import { html, useState, useEffect, reais, recado, Acao, Confirmar, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { useAvisos, Avisos, desligarAvisos } from '/publico/avisos.js';
import { pedir, apagarTudo, usePagina, Topo, Linha, WhatsApp, Empresa } from '/publico/base.js';
import { noApp } from '/publico/lugar.js';

const FRASES = { novo: 'Esperando o restaurante aceitar', cozinha: 'Sua comida está sendo feita', rua: 'Seu pedido está a caminho', entregue: 'Pedido entregue. Bom apetite!', cancelado: 'Este pedido foi cancelado' };

export function Acompanhar({ numero: codigo }) {
  const { pedidos, mudarPedidos } = usePagina();
  const [p, mudar] = useState(null), [erro, porErro] = useState(''), [pergunta, perguntar] = useState(false);
  const acabou = p && ['entregue', 'cancelado'].includes(p.etapa);
  const avisos = useAvisos(codigo, p && FRASES[p.etapa], p?.etapa, acabou);
  // Pergunta de novo a cada 8 segundos até o pedido acabar. Com a página escondida, só a cada 40, para o som ainda tocar
  useEffect(() => {
    if (acabou) return;
    let vivo = true, escondida = 0;
    const ver = async () => { if (document.visibilityState !== 'visible' && ++escondida % 5) return; try { const x = await pedir('/pedidos/' + codigo); if (vivo) { mudar(x); porErro(''); } } catch (e) { if (vivo) porErro(e.message); } };
    ver(); const cada = setInterval(ver, 8000);
    // Voltou para a página ou a internet voltou: pergunta na hora
    const volta = [[document, 'visibilitychange'], [window, 'pageshow'], [window, 'online']]; volta.forEach(([o, e]) => o.addEventListener(e, ver));
    return () => { vivo = false; clearInterval(cada); volta.forEach(([o, e]) => o.removeEventListener(e, ver)); };
  }, [codigo, acabou]);
  useEffect(() => { if (acabou && pedidos.some((x) => x.codigo === codigo && x.andando)) mudarPedidos(pedidos.map((x) => (x.codigo === codigo ? { ...x, andando: false } : x))); }, [acabou]);

  if (!p) return html`<div class="tela"><${Topo} titulo="Seu pedido" volta="" /><div class="tela-meio"><${Espera} erro=${erro} /></div></div>`;
  const retirada = p.tipo === 'retirada', ordem = retirada ? ['novo', 'cozinha', 'entregue'] : ['novo', 'cozinha', 'rua', 'entregue'], agora = ordem.indexOf(p.etapa);
  const nomes = { novo: 'Pedido enviado', cozinha: 'Aceito, na cozinha', rua: 'Saiu para entrega', entregue: retirada ? 'Você buscou' : 'Entregue' }, icones = { novo: 'relogio', cozinha: 'cozinha', rua: 'moto', entregue: 'certo' };
  const desistir = async () => { mudar(await pedir(`/pedidos/${codigo}/desistir`, {})); recado('Pedido cancelado'); };
  return html`<div class="tela"><${Topo} titulo=${'Pedido ' + p.numero} volta="" />
    <div class="tela-meio coluna" style="gap:.9rem">${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
      <div class=${'loja-situacao' + (p.etapa === 'cancelado' ? ' cancelado' : '')} role="status"><h2>${FRASES[p.etapa]}</h2>
        ${p.etapa === 'novo' && html`<span>Esta página muda sozinha.</span>`}${p.previsao && html`<span>${retirada ? 'Pronto para buscar entre' : 'Deve chegar entre'} ${p.previsao}</span>`}${p.motivo && html`<span>Motivo: ${p.motivo}</span>`}</div>
      ${!acabou && html`<${Avisos} avisos=${avisos} codigo=${codigo} />`}
      ${p.etapa !== 'cancelado' && html`<ol class="cartao loja-passos">${ordem.map((e, i) => { const feito = i < agora || p.etapa === 'entregue', atual = i === agora && !feito; return html`<li key=${e} class=${feito ? 'feito' : atual ? 'atual' : ''} aria-current=${atual ? 'step' : undefined}><span class="loja-passo">${(feito || atual) && html`<${Icone} nome=${feito ? 'certo' : icones[e]} t="1" />`}</span><span class="cresce">${nomes[e]}</span><span class="suave">${p.horas[e]}</span></li>`; })}</ol>`}
      <div class="cartao coluna" style="gap:.4rem">${p.itens.map((i, k) => html`<${Linha} key=${k} nome=${`${i.qtd} ${i.nome}${i.detalhes ? `, ${i.detalhes}` : ''}`} valor=${i.valor} />`)}
        ${p.taxa > 0 && html`<${Linha} nome="Entrega" valor=${p.taxa} />`}${p.desconto > 0 && html`<${Linha} nome="Desconto" valor=${'- ' + reais(p.desconto)} />`}
        ${p.cupom?.desconto > 0 && html`<${Linha} nome=${p.cupom.nome} valor=${'- ' + reais(p.cupom.desconto)} />`}
        <${Linha} nome="Total" valor=${p.total} classe="forte loja-soma" /><span class="suave">${p.falta && p.etapa === 'entregue' ? `Pagamento: ${p.pagamento}` : p.falta ? `Pagar ${retirada ? 'ao buscar' : 'na entrega'}: ${p.pagamento}${p.troco_para ? `, troco para ${reais(p.troco_para).replace(' ', '\u00a0')}` : ''}` : 'Já está pago'}</span></div></div>
    <div class="tela-pe coluna" style="gap:.5rem"><${WhatsApp} />${p.etapa === 'novo' && html`<button type="button" class="botao perigo largo" onClick=${() => perguntar(true)}>Cancelar o pedido</button>`}</div>
    ${pergunta && html`<${Confirmar} titulo="Cancelar o pedido?" texto="O restaurante ainda não aceitou, então não há nada para pagar." botao="Cancelar o pedido" fechar=${() => perguntar(false)} fazer=${desistir} />`}</div>`;
}

// ---------- Meus pedidos e meus dados ----------
export function MeusPedidos() {
  const { pedidos, dados, mudarDados, limparDados, loja, ir } = usePagina();
  const [pergunta, perguntar] = useState(false), [ficou, mudarFicou] = useState(false), [erro, porErro] = useState('');
  const apagar = async () => { porErro(''); let r; try { r = await pedir('/esquecer', {}); } catch (e) { return porErro(e.message); } apagarTudo(); limparDados(); desligarAvisos(); mudarFicou(r.ficou); recado('Dados apagados'); };
  const dia = (x) => new Date(x).toLocaleDateString('pt-BR'), vazio = !pedidos.length && !dados.nome && !dados.enderecos.length;
  return html`<div class="tela"><${Topo} titulo="Meus pedidos" volta="" /><div class="tela-meio coluna" style="gap:.9rem">
    ${!pedidos.length && html`<p class="suave">Nenhum pedido feito neste celular ainda.</p>`}
    ${pedidos.map((p) => html`<button key=${p.codigo} type="button" class="cartao linha loja-antigo" onClick=${() => ir('pedido/' + p.codigo)}><span class="cresce"><b>Pedido ${p.numero}</b><br /><span class="suave">${dia(p.em)}${p.andando ? ', em andamento' : ''}</span></span><span class="valor forte">${reais(p.total)}</span><${Icone} nome="avancar" /></button>`)}
    ${dados.enderecos.length > 0 && html`<h2>Endereços guardados</h2>${dados.enderecos.map((e, i) => html`<div key=${i} class="cartao linha"><span class="cresce" style="overflow-wrap:anywhere"><b>${e.rua}, ${e.numero}</b><br /><span class="suave">${loja.bairros.find((b) => b.id === e.bairro_id)?.nome || 'Bairro sem entrega'}</span></span><button type="button" class="botao claro" aria-label=${`Apagar ${e.rua}, ${e.numero}`} onClick=${() => mudarDados({ enderecos: dados.enderecos.filter((_, k) => k !== i), atual: 0 })}><${Icone} nome="lixo" t="1.1" /></button></div>`)}`}
    ${ficou && html`<p class="aviso">Apagamos os dados deste celular. O restaurante já tinha um cadastro com o seu telefone. Para apagar esse também, fale com ele.</p>`}
    <p><a href="#privacidade">Como usamos seus dados</a></p></div>
    ${!vazio && html`<div class="tela-pe coluna">${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}<button type="button" class="botao perigo largo" onClick=${() => perguntar(true)}>Apagar meus dados</button></div>`}
    ${pergunta && html`<${Confirmar} titulo="Apagar meus dados?" texto="Nome, telefone, endereços e a lista de pedidos saem deste celular. No restaurante, seus pedidos ficam sem o seu nome e sem o endereço." botao="Apagar" fechar=${() => perguntar(false)} fazer=${apagar} />`}</div>`;
}

export function Privacidade() {
  const { loja } = usePagina();
  return html`<div class="tela"><${Topo} titulo="Privacidade" volta="meus" /><div class="tela-meio coluna" style="gap:.9rem">
    <h2>Quem cuida dos seus dados</h2><p><b>${loja.nome}</b> é o responsável pelos seus dados neste cardápio.</p><${Empresa} semLink />
    <h2>O que guardamos</h2><p>Nome, celular, endereço e os pedidos que você fez. Servem para preparar, entregar e falar com você sobre o pedido.${loja.cupons ? ' Também contamos os seus pedidos para dar prêmios e descontos.' : ''}</p>
    <h2>Ofertas</h2><p>Só mandamos ofertas pelo WhatsApp se você marcou que quer receber. Para parar, é só responder NÃO ou pedir ao restaurante.</p>
    <h2>Onde ficam</h2><p>No computador do restaurante e, se você quiser, neste celular. ${noApp || location.protocol === 'https:' ? 'Entre os dois, os dados passam protegidos pela rede da empresa Cloudflare.' : 'Agora você está no Wi-Fi do restaurante: os dados vão direto para o computador dele, sem passar pela internet e sem a proteção extra (o cadeado) do endereço da internet.'}</p>
    <h2>Quem mais recebe</h2><p>O entregador vê o necessário para chegar até você, e o aplicativo de mapa dele recebe só o endereço. Se o restaurante falar com você pelo WhatsApp, ele também recebe a mensagem. Não vendemos os seus dados.</p>
    <h2>Por quanto tempo</h2><p>O seu cadastro fica enquanto você for cliente ou até pedir para apagar. Se o seu primeiro pedido não for aceito, apagamos nome, telefone e endereço depois de 7 dias.</p>
    ${!noApp && html`<h2>Avisos do pedido</h2><p>Só se você tocar em Quero receber avisos. Eles passam pelo serviço do seu navegador (Google, Apple, Mozilla ou Microsoft), fechados: só o seu celular lê o texto. Dizem o número do pedido e se ele saiu, sem o seu nome nem o endereço. Quando o pedido acaba, apagamos o endereço que usamos para avisar.</p>`}
    <h2>Neste celular</h2><p>Guardamos um código${noApp ? '' : ' (cookie)'} que só serve para reconhecer os seus pedidos. Ele vale por até 1 ano. Não há propaganda nem rastreio de outros sites.</p>
    <h2>Seus direitos</h2><p>De graça, você pode:</p>
    <ul style="margin:0;padding-left:1.3rem;display:grid;gap:.35rem"><li>saber se temos dados seus e receber uma cópia, também para levar a outro serviço;</li><li>corrigir o que estiver errado;</li><li>apagar os dados ou pedir para parar de usar, se não concordar;</li><li>saber com quem eles foram divididos;</li><li>deixar de receber ofertas a qualquer momento.</li></ul>
    <p>Em <a href="#meus">Meus pedidos</a> há o botão para apagar. Para o resto, fale com o restaurante. Os valores das vendas continuam guardados, sem o seu nome, porque a lei exige. Se ele não resolver, você pode reclamar à ANPD, em gov.br/anpd.</p></div>
    <div class="tela-pe"><${WhatsApp} /></div></div>`;
}
