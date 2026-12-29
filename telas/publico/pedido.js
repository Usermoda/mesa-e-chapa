// =====================================================================
// ONDE ENTREGAR e CONFIRA O PEDIDO: os dois últimos passos antes de enviar
// =====================================================================
import { html, useState, useRef, reais, centavos, telefone, novaChave, Acao, Campo, CampoDinheiro, Quantidade } from '/base.js';
import { Icone } from '/icones.js';
import { Foto } from '/comida.js';
import { pedir, lerGuardado, guardar, usePagina, Topo, Linha, WhatsApp } from '/publico/base.js';

const VAZIO = { rua: '', numero: '', bairro_id: '', complemento: '', referencia: '' };
const foneCerto = (t) => /^[1-9]{2}(9\d{8}|[2-5]\d{7})$/.test(t.replace(/\D/g, '').replace(/^0+/, '').replace(/^55(?=\d{10,11}$)/, ''));

// ---------- Quem é e onde entregar ----------
export function Onde() {
  const { loja, dados, mudarDados, ir } = usePagina();
  const entrega = loja.bairros.length > 0, [tipo, mudarTipo] = useState(loja.buscar && (dados.tipo === 'retirada' || !entrega) ? 'retirada' : 'entrega');
  const [nome, mudarNome] = useState(dados.nome), [fone, mudarFone] = useState(dados.telefone), [lembrar, mudarLembrar] = useState(dados.lembrar), [erro, porErro] = useState('');
  // Os endereços já usados aparecem para escolher. "novo" abre os campos
  const usaveis = dados.enderecos.map((e, i) => ({ ...e, i, bairro: loja.bairros.find((b) => b.id === e.bairro_id) })).filter((e) => e.bairro);
  const [escolhido, escolher] = useState(usaveis.some((e) => e.i === dados.atual) ? dados.atual : usaveis[0]?.i ?? 'novo'), [e, mudarE] = useState(VAZIO);
  const m = (k) => ({ valor: e[k], mudar: (v) => mudarE((x) => ({ ...x, [k]: v })) }), caixa = useRef();

  const continuar = () => {
    // Avisa a primeira coisa que falta e já leva o dedo da pessoa até lá
    const novo = tipo === 'entrega' && escolhido === 'novo';
    const falta = !nome.trim() ? ['nome', 'Escreva o seu nome.'] : !foneCerto(fone) ? ['fone', 'Confira o celular. Escreva com o DDD, assim: (51) 90000-0000.']
      : novo && !e.rua.trim() ? ['rua', 'Escreva a rua.'] : novo && !e.numero.trim() ? ['numero', 'Escreva o número da casa.'] : novo && !e.bairro_id ? ['bairro', 'Escolha o bairro.'] : null;
    if (falta) { porErro(falta[1]); caixa.current.querySelector(`[name=${falta[0]}]`)?.focus(); return; }
    const mudou = { tipo, nome: nome.trim(), telefone: fone.trim(), lembrar };
    if (novo) { mudou.enderecos = [...dados.enderecos, { ...e, bairro_id: Number(e.bairro_id) }].slice(-5); mudou.atual = mudou.enderecos.length - 1; } else if (tipo === 'entrega') mudou.atual = escolhido;
    mudarDados(mudou); ir('conferir');
  };
  return html`<div class="tela" ref=${caixa}><${Topo} titulo=${tipo === 'entrega' ? 'Onde entregar?' : 'Quem vai buscar?'} volta="" />
    <div class="tela-meio coluna" style="gap:.9rem" onInput=${() => porErro('')} onClick=${() => porErro('')}>
      ${loja.buscar && entrega && html`<div class="loja-dois" role="group" aria-label="Entregar ou buscar">${[['entrega', 'Entregar', 'moto'], ['retirada', 'Vou buscar', 'sacola']].map(([v, t, i]) => html`<button key=${v} type="button" class="escolha linha" aria-pressed=${tipo === v} onClick=${() => mudarTipo(v)}><${Icone} nome=${i} t="1.2" />${t}</button>`)}</div>`}
      <${Campo} nome="Seu nome" name="nome" autocomplete="name" maxlength="80" valor=${nome} mudar=${mudarNome} />
      <${Campo} nome="Celular com DDD" name="fone" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="20" placeholder="(51) 90000-0000" valor=${fone} mudar=${mudarFone} />
      ${tipo === 'entrega' && html`
        ${usaveis.length > 0 && html`<div class="coluna" style="gap:.5rem" role="group" aria-label="Endereço">${usaveis.map((x) => html`<button key=${x.i} type="button" class="escolha loja-endereco" aria-pressed=${escolhido === x.i} onClick=${() => escolher(x.i)}><b>${x.rua}, ${x.numero}</b><br />${[x.complemento, x.bairro.nome].filter(Boolean).join(', ')}. Entrega ${reais(x.bairro.taxa)}</button>`)}
          <button type="button" class="escolha loja-endereco" aria-pressed=${escolhido === 'novo'} onClick=${() => escolher('novo')}><b>Outro endereço</b></button></div>`}
        ${escolhido === 'novo' && html`<div class="loja-rua"><${Campo} nome="Rua" name="rua" autocomplete="address-line1" maxlength="120" ...${m('rua')} /><${Campo} nome="Número" name="numero" autocomplete="off" maxlength="20" ...${m('numero')} /></div>
          <label class="campo">Bairro<select name="bairro" value=${e.bairro_id} onChange=${(x) => m('bairro_id').mudar(x.target.value)}><option value="">Escolha</option>${loja.bairros.map((b) => html`<option key=${b.id} value=${b.id}>${b.nome}, entrega ${reais(b.taxa)}</option>`)}</select><small>Não achou o seu? ${loja.buscar ? 'Por enquanto só dá para buscar no restaurante.' : 'Ainda não entregamos aí.'}</small></label>
          <div class="loja-dois"><${Campo} nome="Complemento" placeholder="Apto, bloco" autocomplete="address-line2" maxlength="80" ...${m('complemento')} /><${Campo} nome="Referência" placeholder="Casa azul" autocomplete="off" maxlength="120" ...${m('referencia')} /></div>`}`}
      <label class="loja-opcao" style="border:0"><input type="checkbox" checked=${lembrar} onChange=${(x) => mudarLembrar(x.target.checked)} /><span>Guardar neste celular para a próxima vez</span></label>
      <p class="suave">Usamos seus dados só para fazer e entregar o pedido. <a href="#privacidade">Ver privacidade</a></p></div>
    <div class="tela-pe coluna">${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}<button type="button" class="botao grande largo" onClick=${continuar}>Continuar</button></div></div>`;
}

// ---------- Conferir, escolher o pagamento e enviar ----------
export function Conferir({ conta }) {
  const { loja, sacola, mudarSacola, dados, pedidos, mudarPedidos, recarregar, ir } = usePagina();
  const [formaId, mudarForma] = useState(() => lerGuardado('forma', null)), [troco, mudarTroco] = useState(''), [obs, mudarObs] = useState(''), [erro, porErro] = useState(''), meio = useRef();
  const forma = loja.formas.find((f) => f.id === formaId), dinheiro = forma?.tipo === 'dinheiro', para = dinheiro && troco.trim() ? centavos(troco) : 0;
  const erroTroco = para === null ? 'Escreva o valor assim: 50,00' : para && para < conta.total ? `Precisa ser ${reais(conta.total)} ou mais.` : '';
  if (!sacola.length) return html`<div class="tela"><${Topo} titulo="Seu pedido" volta="" /><div class="vazio"><${Icone} nome="sacola" t="3" /><p>Seu pedido está vazio.</p><button type="button" class="botao" onClick=${() => ir('')}>Ver o cardápio</button></div></div>`;
  const falta = conta.acabou.length ? 'Tire do pedido o que acabou' : !conta.sei_onde ? 'Dizer onde entregar' : conta.falta_minimo ? `Faltam ${reais(conta.falta_minimo)} para o mínimo` : !forma ? 'Escolha como vai pagar' : erroTroco ? 'Corrija o troco' : '';
  const irAoQueFalta = () => { if (!conta.sei_onde) ir('onde'); else if (conta.falta_minimo && !conta.acabou.length) ir(''); else meio.current.querySelector(conta.acabou.length ? '.etiqueta.vermelha' : '.loja-formas').scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  const mudarQtd = (i, qtd) => mudarSacola(sacola.map((x, k) => (k === i ? { ...x, qtd } : x)).filter((x) => x.qtd > 0));

  const enviar = async () => {
    porErro('');
    const { bairro_id, rua, numero, complemento, referencia } = conta.endereco || {};
    const pedido = { tipo: dados.tipo, nome: dados.nome, telefone: dados.telefone, endereco: conta.endereco ? { bairro_id, rua, numero, complemento, referencia } : null, forma_id: forma.id, troco_para: para, recado: obs.trim(), total: conta.total,
      itens: conta.itens.map((i) => ({ produto_id: i.produto.id, qtd: i.qtd, opcoes: i.opcoes, obs: i.obs })) };
    // Mesmo pedido, mesma chave, até se a página for fechada no meio: tentar de novo não faz dois pedidos
    const conteudo = JSON.stringify(pedido); let envio = lerGuardado('envio', null);
    if (envio?.conteudo !== conteudo) { envio = { conteudo, chave: novaChave() }; guardar('envio', envio, false); }
    try {
      const p = await pedir('/pedidos', { chave: envio.chave, ...pedido });
      guardar('forma', forma.id); guardar('envio', null, false);
      mudarPedidos([{ codigo: p.codigo, numero: p.numero, em: new Date().toISOString(), total: p.total, andando: true }, ...pedidos.filter((x) => x.codigo !== p.codigo)].slice(0, 20));
      mudarSacola([]); ir('pedido/' + p.codigo);
    } catch (e) {
      porErro(e.message);
      if (e.status === 409) await recarregar().catch(() => {}); // preço, estoque ou horário mudou: mostra o de agora
    }
  };

  return html`<div class="tela"><${Topo} titulo="Confira o pedido" volta="" />
    <div class="tela-meio coluna" ref=${meio} style="gap:.9rem">
      <div class="cartao loja-itens">${conta.itens.map((i, k) => html`<div key=${k} class="loja-item" role="group" aria-label=${i.produto?.nome || 'Produto que acabou'}>
        ${i.produto && html`<span class="foto-caixa"><${Foto} produto=${i.produto} categoria=${loja.categorias.find((c) => c.id === i.produto.categoria_id)?.nome} /></span>`}
        <div class="cresce">${i.produto ? html`<a href=${`#produto/${i.produto.id}/${k}`} aria-label=${'Mudar ' + i.produto.nome}><b>${i.produto.nome}</b></a>${i.detalhes && html`<div class="suave">${i.detalhes}</div>`}` : html`<span class="etiqueta vermelha">Acabou ou saiu do cardápio</span>`}</div>
        <div class="coluna" style="align-items:flex-end;gap:.3rem">${i.produto && html`<span class="valor forte">${reais(i.valor)}</span>`}${i.produto ? html`<${Quantidade} valor=${i.qtd} max=${50} nome=${i.produto.nome} mudar=${(n) => mudarQtd(k, n)} />` : html`<button type="button" class="botao perigo" onClick=${() => mudarQtd(k, 0)}>Tirar</button>`}</div></div>`)}
        <button type="button" class="botao claro largo" onClick=${() => ir('')}><${Icone} nome="mais" t="1.1" />Colocar mais coisas</button></div>
      <div class="cartao linha"><${Icone} nome=${dados.tipo === 'entrega' ? 'lugar' : 'sacola'} /><span class="cresce" style="overflow-wrap:anywhere">${!conta.sei_onde ? html`<b>Onde entregar?</b>` : dados.tipo === 'entrega' ? html`<b>${conta.endereco.rua}, ${conta.endereco.numero}</b><br /><span class="suave">${[conta.endereco.complemento, conta.bairro.nome, conta.endereco.referencia].filter(Boolean).join(', ')}</span>` : html`<b>Você vem buscar</b><br /><span class="suave">Em ${loja.prazo_buscar} min depois de aceito</span>`}<br />${dados.nome && html`<span class="suave">${dados.nome} <span class="valor">${telefone(dados.telefone.replace(/\D/g, ''))}</span></span>`}</span>
        <button type="button" class="botao claro" onClick=${() => ir('onde')}>Mudar</button></div>
      <div class="coluna loja-formas"><h2>Como vai pagar ${dados.tipo === 'entrega' ? 'na entrega' : 'ao buscar'}?</h2>
        <div class="loja-dois" role="group" aria-label="Como vai pagar">${loja.formas.map((f) => html`<button key=${f.id} type="button" class="escolha linha" aria-pressed=${f.id === formaId} onClick=${() => mudarForma(f.id)}><${Icone} nome=${{ dinheiro: 'dinheiro', pix: 'pix' }[f.tipo] || 'cartao'} t="1.2" />${f.nome}</button>`)}</div>
        ${dinheiro && html`<${CampoDinheiro} nome="Troco para quanto?" ajuda="Deixe vazio se não precisa de troco" valor=${troco} mudar=${mudarTroco} aria-invalid=${!!erroTroco} />${erroTroco && html`<p class="aviso erro" role="alert">${erroTroco}</p>`}`}</div>
      <${Campo} nome="Recado para o restaurante" valor=${obs} mudar=${mudarObs} maxlength="200" placeholder="Só se precisar" autocomplete="off" /></div>
    <div class="tela-pe coluna" style="gap:.5rem">${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
      <div class="suave"><${Linha} nome="Itens" valor=${conta.subtotal} />${dados.tipo === 'entrega' && conta.bairro && html`<${Linha} nome="Entrega" valor=${conta.taxa} />`}</div>
      <div class="loja-linha"><b>Total</b><span class="total">${reais(conta.total)}</span></div>
      ${!loja.aberto ? html`<p class="aviso">${loja.pausado ? 'O restaurante parou de receber pedidos por enquanto.' : `Estamos fechados. ${loja.abre ? `Abrimos ${loja.abre}. ` : ''}`} Seu pedido fica guardado aqui.</p><${WhatsApp} />`
        : falta ? html`<button type="button" class="botao grande largo" onClick=${irAoQueFalta}>${falta}</button>` : html`<${Acao} classe="grande largo" fazer=${enviar}>Fazer o pedido<//>`}</div></div>`;
}
