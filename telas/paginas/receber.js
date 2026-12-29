// =====================================================================
// RECEBER: janela de pagamento de uma venda que já existe
//
// <${Receber} venda=${venda} fechar=${...} pronto=${...} />
//   fechar()       a pessoa saiu e ainda falta pagar (a venda continua aberta)
//   pronto(venda)  tudo pago: chamado quando a pessoa sai da tela do troco
// =====================================================================
import { html, useState, useEffect, useRef, api, useDados, useApp, temTeclado, novaChave, reais, centavos, paraCampo, Acao, Campo, CampoDinheiro, Quantidade, Janela, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { Nota, BotoesNota } from '/paginas/papel-na-tela.js';
import { BotaoImprimirAqui } from '/paginas/impressao-celular.js';

const ICONES = { dinheiro: 'dinheiro', pix: 'pix', debito: 'cartao', credito: 'cartao', outro: 'conta' };

// "Mesa 4", "Mesa 4 + 5" (juntas), "Balcão 12", "Entrega 13"
export const nomeConta = (v, config) => ({ mesa: `${config.palavra_mesa} ${[v.mesa, ...(v.juntas || [])].join(' + ')}`, balcao: `Balcão ${v.id}`, entrega: `Entrega ${v.id}`, retirada: `Retirada ${v.id}` })[v.tipo];

// Dentro de uma janela, o erro aparece na própria janela:  fazer=${comErro(mudarErro, async () => {...})}
export const comErro = (mudarErro, fn) => async () => { mudarErro(''); try { await fn(); } catch (e) { mudarErro(e.message); } };
export const Erro = ({ texto }) => texto && html`<p class="aviso erro" role="alert">${texto}</p>`;

// ---------- Abrir o caixa (usado aqui, no Caixa e em Abrir e fechar) ----------
export function AbrirCaixa({ aoAbrir }) {
  const { config } = useApp();
  const pedir = config.pedir_inicial !== '0';
  const [valor, mudarValor] = useState(''); const [erro, mudarErro] = useState('');
  const inicial = pedir ? centavos(valor) : 0;
  return html`<div class="coluna">
    ${pedir ? html`<${CampoDinheiro} nome="Quanto dinheiro tem na gaveta agora?" ajuda="É o dinheiro para dar troco. Se não tem nada, digite 0." valor=${valor} mudar=${mudarValor} />`
      : html`<p>Abra o caixa para começar a receber.</p>`}
    <${Erro} texto=${erro} />
    <${Acao} classe="grande largo" disabled=${inicial === null} fazer=${comErro(mudarErro, async () => { await api('/caixa/abrir', { valor: inicial }); await aoAbrir?.(); })}>Abrir o caixa<//>
  </div>`;
}

// Notas que o cliente costuma dar: o próximo valor redondo de 10, 20, 50, 100 e 200
const notasPara = (valor, trocoPara) => [...new Set([trocoPara || 0, ...[1000, 2000, 5000, 10000, 20000].map((n) => Math.ceil(valor / n) * n)])].filter((n) => n > valor).sort((a, b) => a - b).slice(0, 3);

export function Receber({ venda, fechar, pronto }) {
  const { config } = useApp();
  const { dados: caixa, erro: erroCaixa, recarregar: lerCaixa } = useDados('/caixa');
  const { dados: cardapio, erro: erroCardapio } = useDados('/cardapio');
  const { dados: vendaNova } = useDados(`/vendas/${venda.id}`); // o garçom pode incluir itens enquanto a conta é paga
  const [v, mudarVenda] = useState(venda);
  useEffect(() => { if (vendaNova) mudarVenda(vendaNova); }, [vendaNova]);

  const [formaId, mudarForma] = useState(null);
  const [entregue, mudarEntregue] = useState(null); // null = a pessoa ainda não digitou: mostra o que falta
  const [divisao, mudarDivisao] = useState('');     // '' | 'pessoas' | 'valor'
  const [pessoas, mudarPessoas] = useState(2);
  const [jaPagaram, mudarJaPagaram] = useState(0);
  const [valorParte, mudarValorParte] = useState('');
  const [cpf, mudarCpf] = useState(venda.cpf_nota || '');
  const [erro, mudarErro] = useState('');
  const [semResposta, mudarSemResposta] = useState(null); // envio que ficou sem resposta (Wi-Fi caiu)
  const [recebido, mudarRecebido] = useState(null);       // último pagamento que deu certo: { valor, troco, venda }
  const ultimo = useRef({ conteudo: '', chave: '' });

  // ---------- Contas ----------
  const formas = cardapio?.formas || [];
  const forma = formas.find((f) => f.id === formaId) || (formaId === null && formas.find((f) => f.nome === v.pagamento_previsto)) || null;
  const dinheiro = forma?.tipo === 'dinheiro';
  // parte = quanto está sendo cobrado agora (a conta toda, ou a parte de uma pessoa)
  const parte = divisao === 'pessoas' ? Math.ceil(v.falta / Math.max(1, pessoas - jaPagaram)) : divisao === 'valor' ? centavos(valorParte) : v.falta;
  const parteCerta = parte > 0 && parte <= v.falta;
  const naMao = dinheiro ? centavos(entregue ?? paraCampo(parte || 0)) : parte;
  const troco = (naMao || 0) - (parte || 0);
  // Sem dividir, o dinheiro pode ser menos que o total: recebe uma parte e continua
  const podeReceber = forma && parteCerta && naMao > 0 && (troco >= 0 || !divisao);

  // Escolheu a forma: em dinheiro, o cursor já vai para "Quanto o cliente entregou?", com o valor marcado para escrever
  // por cima. Nas outras, vai para o botão Receber: é só apertar Enter.
  const focar = (emDinheiro) => setTimeout(() => {
    const el = document.querySelector(emDinheiro ? '[data-entregue]' : 'dialog[open] .janela-pe .botao.grande');
    if (!el || (!emDinheiro && !temTeclado())) return;
    el.focus(); if (emDinheiro) { el.select(); el.scrollIntoView({ block: 'center' }); }
  }, 30);
  const escolherForma = (f) => { mudarForma(f.id); mudarEntregue(null); focar(f.tipo === 'dinheiro'); };
  const naTela = !!caixa && dinheiro && !recebido;
  useEffect(() => { if (naTela && formaId === null && temTeclado()) focar(true); }, [naTela]); // pedido que já veio com "dinheiro"

  // ---------- Enviar o pagamento ----------
  async function enviar(envio) {
    let r;
    try { r = await api(`/vendas/${v.id}/pagar`, envio.corpo); }
    catch (e) { mudarSemResposta(e.status ? null : envio); throw e; } // sem status = não sabemos se o servidor gravou
    ultimo.current = { conteudo: '', chave: '' }; mudarSemResposta(null);
    const p = r.pagamentos.at(-1);
    mudarVenda(r); mudarEntregue(null); mudarForma(null); mudarValorParte('');
    if (envio.divisao === 'pessoas') mudarJaPagaram((n) => n + 1);
    if (envio.divisao === 'valor') mudarDivisao('');
    // Na conta dividida o servidor só sabe da parte, então o troco é o calculado aqui
    mudarRecebido({ venda: r, valor: p?.valor || 0, troco: envio.trocoDaParte ?? p?.troco ?? 0, nota: envio.corpo.ver_nota });
  }
  const receber = comErro(mudarErro, () => {
    const corpo = { forma_id: forma.id, recebido: parte === v.falta ? naMao : parte };
    // A nota aparece na tela antes de sair no papel. Entrega já saiu com a nota dela.
    if (config.ver_nota === '1' && config.comprovante_auto === '1' && !v.entrega_status) corpo.ver_nota = true;
    if (config.fiscal_pedir_cpf === '1' && cpf.trim()) corpo.cpf_nota = cpf.trim();
    // Mesmo conteúdo = mesma chave. Assim, tentar de novo nunca cobra duas vezes.
    const conteudo = JSON.stringify(corpo);
    if (ultimo.current.conteudo !== conteudo) ultimo.current = { conteudo, chave: novaChave() };
    return enviar({ corpo: { ...corpo, chave: ultimo.current.chave }, divisao, trocoDaParte: parte === v.falta ? null : troco });
  });

  const sair = () => (recebido?.venda.falta === 0 ? pronto(recebido.venda) : fechar());
  const dividir = (modo) => { mudarDivisao(modo); mudarJaPagaram(0); mudarEntregue(null); };

  // ---------- O que mostrar ----------
  let corpo, pe; // "pe" = botões que ficam sempre à vista embaixo
  if (recebido) {
    const { venda: r } = recebido, quitou = r.falta === 0;
    corpo = html`<div class="coluna" style="text-align:center">
      <h1 style="color:var(--cor)" role="status">${quitou ? 'Pagamento recebido!' : html`Recebido: <span class="valor">${reais(recebido.valor)}</span>`}</h1>
      ${recebido.troco > 0 ? html`<div class="receber-troco" style="flex-direction:column"><span>Dê de troco</span><strong class="valor" style="font-size:2.8rem;line-height:1.1">${reais(recebido.troco)}</strong></div>` : html`<p class="forte">Não tem troco.</p>`}
      ${quitou ? html`<${BotaoImprimirAqui} vendaId=${r.id} />${recebido.nota && html`<${Nota} vendaId=${r.id} />`}` : html`<p class="total">Ainda falta <span class="valor">${reais(r.falta)}</span></p>`}
    </div>`;
    pe = quitou && recebido.nota ? html`<${BotoesNota} vendaId=${r.id} fechar=${sair} />` : quitou ? html`<button type="button" class="botao grande largo" onClick=${sair}>Pronto</button>`
      : html`<button type="button" class="botao grande largo" onClick=${() => mudarRecebido(null)}>Receber o resto</button>
        <button type="button" class="botao claro largo" onClick=${fechar}>Deixar o resto para depois</button>`;
  } else if (semResposta) {
    corpo = html`<p class="aviso erro" role="alert">A conexão caiu. Não sabemos se o pagamento foi gravado.</p><p>Toque no botão para conferir. O cliente não será cobrado duas vezes.</p>
      <${Acao} classe="grande largo" fazer=${comErro(mudarErro, () => enviar(semResposta))}>Conferir o pagamento<//>`;
  } else if (v.status === 'cancelada') {
    corpo = html`<p class="aviso">Esta conta foi cancelada.</p>`;
  } else if (v.status === 'paga' || (v.falta === 0 && v.entrega_status)) {
    corpo = html`<p class="aviso">Esta conta já foi paga.</p><${BotaoImprimirAqui} vendaId=${v.id} /><button type="button" class="botao grande largo" onClick=${() => pronto(v)}>Pronto</button>`;
  } else if (caixa === undefined || !cardapio) {
    corpo = html`<${Espera} erro=${erroCaixa || erroCardapio} />`;
  } else if (caixa === null) {
    corpo = html`<p class="aviso">O caixa está fechado. Abra o caixa para receber.</p><${AbrirCaixa} aoAbrir=${lerCaixa} />`;
  } else if (v.falta === 0) {
    // Desconto de 100%, ou um item cancelado depois de a pessoa já ter pago o resto
    const temItem = v.itens.some((i) => !i.cancelado_em);
    corpo = html`<p>Não falta nada para receber nesta conta.</p><${Erro} texto=${erro} />
      ${temItem && html`<${Acao} classe="grande largo" fazer=${comErro(mudarErro, async () => {
        const r = v.pagamentos.length ? await api(`/vendas/${v.id}/desconto`, { valor: v.desconto }) : await api(`/vendas/${v.id}/pagar`, { chave: novaChave(), forma_id: formas[0].id, recebido: 0 });
        pronto(r);
      })}>Encerrar a conta<//>`}`;
  } else {
    corpo = html`
      <div class="linha entre quebra"><span class="forte">${v.pago > 0 ? 'Ainda falta' : 'Total'}</span><strong class="valor" style="font-size:2.2rem;line-height:1.1">${reais(v.falta)}</strong></div>
      ${v.pagamentos.map((p) => html`<div class="linha entre suave" key=${p.id}><span>Já pagou: ${p.forma}</span><span class="valor">${reais(p.valor)}</span></div>`)}

      ${!divisao ? html`<button type="button" class="botao claro" data-tecla="D" onClick=${() => dividir('pessoas')}>Dividir a conta</button>` : html`
        <section class="coluna receber-dividir" aria-label="Dividir a conta">
          <div class="linha entre quebra"><h3>Dividir a conta</h3><button type="button" class="botao claro" onClick=${() => dividir('')}>Não dividir</button></div>
          <div class="receber-dois">
            <button type="button" class="escolha" aria-pressed=${divisao === 'pessoas'} onClick=${() => dividir('pessoas')}>Por pessoas</button>
            <button type="button" class="escolha" aria-pressed=${divisao === 'valor'} onClick=${() => dividir('valor')}>Por valor</button>
          </div>
          ${divisao === 'pessoas' ? html`
            ${jaPagaram === 0 && html`<div class="linha entre quebra"><span class="forte">Quantas pessoas?</span><${Quantidade} valor=${pessoas} nome="pessoa" max=${50} mudar=${(n) => { mudarPessoas(Math.max(2, n)); mudarEntregue(null); }} /></div>`}
            <div class="linha entre quebra forte"><span>${`Pessoa ${Math.min(jaPagaram + 1, pessoas)} de ${pessoas} paga`}</span><span class="total valor">${reais(parte)}</span></div>`
            : html`<${CampoDinheiro} nome="Quanto esta pessoa vai pagar?" valor=${valorParte} mudar=${(t) => { mudarValorParte(t); mudarEntregue(null); }} />
              ${valorParte && !parteCerta && html`<p class="aviso" role="alert">Digite um valor de até ${reais(v.falta)}.</p>`}`}
        </section>`}

      <h3>Como vai pagar?</h3>
      <div class="receber-dois">${formas.map((f, i) => html`<button type="button" class="escolha receber-forma" key=${f.id} data-tecla=${i < 9 ? String(i + 1) : undefined} aria-pressed=${forma?.id === f.id} onClick=${() => escolherForma(f)}><${Icone} nome=${ICONES[f.tipo] || 'cartao'} />${f.nome}</button>`)}</div>

      ${dinheiro && parteCerta && html`
        <${CampoDinheiro} nome="Quanto o cliente entregou?" valor=${entregue ?? paraCampo(parte)} mudar=${mudarEntregue} data-entregue onFocus=${(e) => e.target.select()} />
        <div class="receber-notas" role="group" aria-label="Notas">
          <button type="button" class="botao claro" onClick=${() => mudarEntregue(null)}>Valor certo</button>
          ${notasPara(parte, v.troco_para).map((n) => html`<button type="button" class="botao claro" key=${n} onClick=${() => mudarEntregue(paraCampo(n))}>${reais(n).replace(',00', '')}</button>`)}
        </div>
        <div class=${'receber-troco' + (naMao === null || troco < 0 ? ' falta' : '')} aria-live="polite">
          ${naMao === null ? html`<span>Digite o valor. Exemplo: 50,00</span>` : html`<span>${troco >= 0 ? 'Troco' : 'Vai faltar'}</span><strong class="valor" style="font-size:2.2rem;line-height:1.1">${reais(Math.abs(troco))}</strong>`}
        </div>`}

      ${config.fiscal_pedir_cpf === '1' && html`<${Campo} nome="CPF na nota" ajuda="Só se o cliente pedir." inputmode="numeric" autocomplete="off" maxlength="14" placeholder="000.000.000-00" valor=${cpf} mudar=${mudarCpf} />`}
`;
    pe = html`<${Erro} texto=${erro} /><${Acao} classe="grande largo" disabled=${!podeReceber} fazer=${receber}>${!forma ? 'Escolha como vai pagar' : !podeReceber ? 'Confira o valor' : `Receber ${reais(Math.min(naMao, parte))}`}<//>`;
  }

  return html`<${Janela} titulo=${nomeConta(v, config)} fechar=${sair} pe=${pe}>
    <style>
      .receber-dois { display: grid; grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr)); gap: .6rem; }
      .receber-forma { min-height: 3.4rem; padding: .4rem .8rem; display: flex; align-items: center; justify-content: center; gap: .55rem; line-height: 1.15; }
      .receber-notas { display: grid; grid-template-columns: repeat(auto-fit, minmax(6.2rem, 1fr)); gap: .5rem; } .receber-notas .botao { padding: .4rem; }
      .receber-dividir { border: 2px solid var(--linha); border-radius: var(--raio); padding: .8rem; }
      .receber-troco { background: var(--cor-clara); border-radius: var(--raio); padding: .8rem 1rem; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .2rem .8rem; font-weight: 700; font-size: 1.2rem; } .receber-troco.falta { background: var(--amarelo-claro); }
    </style>
    ${corpo}<//>`;
}
