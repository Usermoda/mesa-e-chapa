// =====================================================================
// MOTOBOY: 1. escolhe os pedidos   2. segue a rota   3. marca o que entregou
// A página não rola: só a lista do meio. Os botões ficam sempre à vista.
// =====================================================================
import { html, useState, useEffect, useRef, useApp, useDados, api, reais, hora, telefone, recado, Acao, Janela, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { lerGuardado, guardar, guardarQuem, esquecer, guardarTela, soltarTela } from '/paginas/motoboy-guardado.js';

const ESTILO = `
.mb-topo { background: var(--lado); color: #FFF; flex-wrap: nowrap; } .mb-topo small { display: block; opacity: .8; font-weight: 450; }
.mb-topo h1 { font-size: 1.3rem; } .mb-topo .botao { flex: none; }
.mb-faixa { padding: .4rem 1rem; font-weight: 700; font-size: .9rem; background: var(--amarelo-claro); flex: none; } .mb-faixa.certo { background: var(--cor-clara); color: var(--cor-escura); }
.mb-lista { padding-top: .8rem; display: flex; flex-direction: column; gap: .7rem; overflow-wrap: anywhere; }
.mb-lista > * { flex: none; width: 100%; max-width: 40rem; margin: 0 auto; }
.mb-pe { padding-bottom: calc(.7rem + env(safe-area-inset-bottom)); }
.mb-pe > div { max-width: 40rem; margin: 0 auto; } .mb-pe .botao { flex: 1; }
.mb-pedido { font: inherit; color: inherit; text-align: left; cursor: pointer; display: flex; gap: .8rem; align-items: flex-start; }
.mb-pedido[aria-checked="true"] { border-color: var(--cor); box-shadow: inset 0 0 0 1.5px var(--cor); }
.mb-marca { flex: none; width: 1.9rem; height: 1.9rem; border: 2px solid var(--campo); border-radius: 8px; display: grid; place-items: center; font-weight: 700; }
[aria-checked="true"] > .mb-marca { background: var(--cor); border-color: var(--cor); color: var(--sobre-cor); }
.mb-numero { flex: none; width: 2.2rem; height: 2.2rem; border-radius: 50%; background: var(--cor); color: var(--sobre-cor); display: grid; place-items: center; font-weight: 750; }
.mb-endereco { font-size: 1.25rem; font-weight: 700; line-height: 1.25; }
.mb-dois { display: grid; grid-template-columns: 1fr 1fr; gap: .6rem; }`;

// ---------- Endereços dos aplicativos de mapa ----------
// Vai só o endereço. Nome e telefone do cliente nunca saem daqui.
const q = encodeURIComponent;
const noGoogle = (p) => `https://www.google.com/maps/dir/?api=1&destination=${q(p.busca)}&travelmode=driving`;
const noWaze = (p) => `https://waze.com/ul?q=${q(p.busca)}&navigate=yes`;
// O Google Maps do celular aceita no máximo 3 paradas no meio, mais o destino. Rota maior vira partes.
export function partesDaRota(paradas) {
  const partes = [];
  for (let i = 0; i < paradas.length; i += 4) {
    const p = paradas.slice(i, i + 4), meio = p.slice(0, -1).map((x) => x.busca).join('|');
    partes.push({ de: i + 1, ate: i + p.length, link: noGoogle(p[p.length - 1]) + (meio ? '&waypoints=' + q(meio) : '') });
  }
  return partes;
}
const Fora = ({ href, classe = '', children }) => html`<a class=${'botao ' + classe} href=${href} target="_blank" rel="noopener noreferrer">${children}</a>`;

const agoraTexto = () => { const d = new Date(), z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; };
const vez = (p) => `${p.id}@${p.saiu_em}`; // o mesmo pedido pode sair duas vezes
const longe = (p) => (p.km === null ? 'Sem posição no mapa' : `${p.posicao.precisao === 'numero' ? '' : 'cerca de '}${String(p.km).replace('.', ',')} km do restaurante`);

const curto = (p) => [p.endereco.split(' - ')[0], p.bairro].filter(Boolean).join(' - '); // rua, número e bairro

export function Motoboy() {
  const { eu, config, sair, semServidor } = useApp();
  const { dados, erro, recarregar } = useDados('/motoboy');
  const [g, porG] = useState(() => lerGuardado(eu.id));
  const atual = useRef(g), trava = useRef(false);
  const [marcados, marcar] = useState([]);
  const [pegando, pegar] = useState(false);       // já tem rota e quer levar mais pedidos
  const [fim, terminar] = useState(null);         // { p, como: 'entregue' | 'voltou' }
  const [tela, porTela] = useState(null);         // os arquivos da tela estão guardados?
  const [saindo, porSaindo] = useState(false);
  const mudar = (fn) => { atual.current = fn(atual.current); guardar(eu.id, atual.current); porG(atual.current); };

  // Chegou lista nova do servidor: troca a guardada, sem trazer de volta o que ele já marcou
  useEffect(() => {
    if (!dados) return;
    mudar((x) => {
      const novas = dados.minhas.filter((p) => !x.feitas.includes(vez(p))), ordem = x.minhas.map(vez);
      // Se são os mesmos pedidos, respeita a ordem que o motoboy escolheu
      if (novas.length <= ordem.length && novas.every((p) => ordem.includes(vez(p)))) novas.sort((a, b) => ordem.indexOf(vez(a)) - ordem.indexOf(vez(b)));
      return { ...x, minhas: novas, formas: dados.formas, acertar: dados.acertar, feitas: x.feitas.filter((k) => dados.minhas.some((p) => vez(p) === k) || x.fila.some((f) => f.vez === k)) };
    });
    guardarQuem(eu, config);
  }, [dados]);

  // ---------- Mandar para o caixa o que foi marcado na rua ----------
  const sincronizar = async () => {
    if (trava.current || !atual.current.fila.length) return; trava.current = true;
    try {
      while (atual.current.fila.length) {
        const { id, vez: qual, ...corpo } = atual.current.fila[0];
        try { const r = await api('/motoboy/' + id, corpo); if (r.aviso) recado(r.aviso, true); }
        catch (e) {
          if (!e.status || e.status === 401 || e.status >= 500) return; // sem conexão: continua guardado
          recado(`Pedido ${id}: ${e.message} Avise o caixa.`, true);
        }
        mudar((x) => ({ ...x, fila: x.fila.filter((f) => f.vez !== qual) }));
      }
      await recarregar();
    } finally { trava.current = false; }
  };
  useEffect(() => {
    sincronizar(); const r = setInterval(sincronizar, 10_000), voltou = () => { if (!document.hidden) sincronizar(); };
    window.addEventListener('mudou', sincronizar); window.addEventListener('online', sincronizar); document.addEventListener('visibilitychange', voltou);
    return () => { clearInterval(r); window.removeEventListener('mudou', sincronizar); window.removeEventListener('online', sincronizar); document.removeEventListener('visibilitychange', voltou); };
  }, []);

  // ---------- Guardar a tela para a rua ----------
  const temRota = g.minhas.length > 0 || g.fila.length > 0, comServidor = !!dados && !erro && !semServidor;
  const salvarTela = async () => { await new Promise((r) => setTimeout(r, 50)); const ok = guardarTela(); porTela(ok); if (ok === false) throw new Error('Não consegui guardar no celular. Tente de novo antes de sair.'); };
  useEffect(() => { if (temRota && comServidor && tela !== true) salvarTela().catch(() => {}); if (!temRota && comServidor && tela === true) { porTela(null); soltarTela(); } }, [temRota, comServidor]);
  // No navegador, avisa antes de fechar a página com entregas em andamento
  useEffect(() => { if (!temRota || window.TelasAndroid) return; const f = (e) => e.preventDefault(); window.addEventListener('beforeunload', f); return () => window.removeEventListener('beforeunload', f); }, [temRota]);

  const sairComPedidos = async () => {
    const r = await api('/motoboy/sair', { pedidos: marcados });
    mudar((x) => ({ ...x, minhas: r.minhas.filter((p) => !x.feitas.includes(vez(p))), formas: r.formas })); guardarQuem(eu, config);
    marcar([]); pegar(false); await recarregar();
  };
  const concluir = (p, corpo) => {
    mudar((x) => ({ ...x, minhas: x.minhas.filter((m) => vez(m) !== vez(p)), feitas: [...x.feitas, vez(p)], fila: [...x.fila, { id: p.id, vez: vez(p), em: agoraTexto(), ...corpo }] }));
    terminar(null); recado(corpo.resultado === 'entregue' ? `Pedido ${p.id} entregue.` : `Pedido ${p.id}: anotado.`); sincronizar();
  };
  const primeiro = (p) => mudar((x) => ({ ...x, minhas: [p, ...x.minhas.filter((m) => vez(m) !== vez(p))] }));
  const sairDaConta = async () => { await sincronizar(); if (atual.current.fila.length) throw new Error('Há entregas para mandar ao caixa. Chegue perto do Wi-Fi do restaurante primeiro.'); await sair(); esquecer(eu.id); soltarTela(); };

  const escolhendo = !g.minhas.length || pegando;
  const esperando = dados?.esperando || [];
  const escolhidos = marcados.filter((id) => esperando.some((p) => p.id === id));
  const [agora, ...depois] = g.minhas;

  return html`<div class="tela"><style>${ESTILO}</style>
    <header class="tela-topo mb-topo"><h1>${escolhendo ? 'Pedidos para entregar' : `Sua rota: ${g.minhas.length === 1 ? 'falta 1 entrega' : `faltam ${g.minhas.length} entregas`}`}<small>${eu.nome}</small></h1>
      <button type="button" class="botao claro" onClick=${() => porSaindo(true)}><${Icone} nome="sair" t="1.15" />Sair</button></header>
    <${Faixa} g=${g} comServidor=${comServidor} tela=${tela} salvar=${salvarTela} temRota=${temRota} />
    ${escolhendo ? html`<main class="tela-meio mb-lista">
        ${g.acertar.length > 0 && html`<${Acerto} lista=${g.acertar} />`}
        ${!dados && html`<${Espera} erro=${erro} />`}
        ${dados && !esperando.length && html`<div class="vazio"><${Icone} nome="moto" t="3.2" /><p class="forte" style="font-size:1.2rem">Nenhum pedido esperando.</p><p class="suave">Quando chegar, aparece aqui sozinho.</p></div>`}
        ${dados && esperando.length > 0 && !dados.restaurante && html`<p class="aviso">Ainda não dá para ordenar por distância. Peça ao gestor para preencher Ajustes, Mapa das entregas.</p>`}
        ${esperando.map((p) => { const sim = escolhidos.includes(p.id); return html`<button key=${p.id} type="button" role="checkbox" aria-checked=${sim} aria-label=${'Pedido ' + p.id} class="cartao mb-pedido" onClick=${() => marcar(sim ? escolhidos.filter((x) => x !== p.id) : [...escolhidos, p.id])}>
          <span class="mb-marca" aria-hidden="true">${sim && html`<${Icone} nome="certo" t="1.2" />`}</span><span class="cresce"><span class="linha entre"><b>Pedido ${p.id}</b><span class="suave">${hora(p.aberta_em)}</span></span>
          <span class="mb-endereco" style="display:block">${p.endereco}</span><span class="suave">${longe(p)}</span>
          ${p.na_cozinha && html`<br /><span class="etiqueta amarela">Confira se a cozinha terminou</span>`}${p.voltou && html`<br /><span class="etiqueta vermelha">Voltou: ${p.voltou}</span>`}</span></button>`; })}</main>
      <footer class="tela-pe mb-pe"><div class="linha">${pegando && html`<button type="button" class="botao claro grande" onClick=${() => { pegar(false); marcar([]); }}>Voltar</button>`}
        <${Acao} classe="grande" disabled=${!escolhidos.length || !comServidor} fazer=${sairComPedidos}>${!escolhidos.length ? 'Marque os pedidos' : escolhidos.length === 1 ? 'Sair com 1 pedido' : `Sair com ${escolhidos.length} pedidos`}<//></div></footer>`
    : html`<main key=${vez(agora)} class="tela-meio mb-lista"><${Agora} key=${vez(agora)} p=${agora} />
        ${depois.length > 0 && html`<h2>Depois</h2>${depois.map((p, i) => html`<div key=${vez(p)} class="cartao linha"><span class="mb-numero">${i + 2}</span><div class="cresce"><b>${curto(p)}</b><div class="suave">Pedido ${p.id}, ${longe(p)}</div></div><button type="button" class="botao claro" aria-label=${`Ir agora ao pedido ${p.id}`} onClick=${() => primeiro(p)}>Ir agora</button></div>`)}
          <h2>Rota inteira no mapa</h2>${partesDaRota(g.minhas).map((x, _, todas) => html`<${Fora} key=${x.de} href=${x.link} classe="claro largo">${todas.length === 1 ? 'Ver a rota inteira' : x.de === x.ate ? `Ver a entrega ${x.de}` : `Ver da entrega ${x.de} até a ${x.ate}`}<//>`)}`}
        ${comServidor && esperando.length > 0 && html`<button type="button" class="botao claro largo" onClick=${() => pegar(true)}>Levar mais pedidos (${esperando.length} esperando)</button>`}</main>
      <footer class="tela-pe mb-pe"><div class="linha"><button type="button" class="botao claro" onClick=${() => terminar({ p: agora, como: 'voltou' })}>Não deu</button><button type="button" class="botao grande" onClick=${() => terminar({ p: agora, como: 'entregue' })}><${Icone} nome="certo" t="1.25" />Entreguei</button></div></footer>`}
    ${fim && html`<${Terminar} ...${fim} formas=${g.formas} concluir=${concluir} fechar=${() => terminar(null)} />`}
    ${saindo && html`<${Janela} titulo="Sair da conta?" fechar=${() => porSaindo(false)}><p>${g.minhas.length ? 'Você ainda tem entregas para fazer. Se sair, elas somem deste celular até você entrar de novo no Wi-Fi do restaurante.' : `Você está como ${eu.nome}.`}</p><${Acao} classe="perigo grande largo" fazer=${sairDaConta}>Sair<//><//>`}
  </div>`;
}

// Diz se está tudo guardado ou se falta mandar algo
function Faixa({ g, comServidor, tela, salvar, temRota }) {
  if (g.fila.length) return html`<div class="mb-faixa" role="status">${g.fila.length === 1 ? '1 entrega guardada' : `${g.fila.length} entregas guardadas`} no celular. Vai para o caixa quando você voltar ao Wi-Fi.</div>`;
  if (!temRota) return null;
  if (!comServidor) return html`<div class="mb-faixa certo" role="status">Fora do Wi-Fi do restaurante. Pode continuar, a rota está no celular.</div>`;
  if (tela === true) return html`<div class="mb-faixa certo" role="status">Rota guardada no celular. Pode sair.</div>`;
  if (tela === false) return html`<div class="mb-faixa linha entre"><span>A rota ainda não foi guardada.</span><${Acao} classe="claro" fazer=${salvar}>Guardar<//></div>`;
  return html`<div class="mb-faixa" role="status">Na rua, não feche nem atualize esta página. Com o aplicativo instalado, não há esse risco.</div>`;
}

function Agora({ p }) {
  const troco = p.troco_para - p.falta;
  return html`<section class="cartao coluna" aria-label="Entrega de agora">
    <div class="linha"><span class="mb-numero">1</span><div class="cresce"><b>Pedido ${p.id}${p.canal && ` (${p.canal} ${p.externo_numero})`}</b><div class="suave">${longe(p)}</div></div></div>
    <div class="mb-endereco">${p.endereco}</div><div>${p.cliente}</div>
    ${!p.posicao && html`<p class="aviso">Não achei este endereço no mapa guardado. Confira com o cliente antes de ir.</p>`}
    <${Fora} href=${noGoogle(p)} classe="grande largo"><${Icone} nome="lugar" t="1.25" />Abrir no Google Maps<//>
    <div class="mb-dois"><${Fora} href=${noWaze(p)} classe="claro">Waze<//>${p.telefone ? html`<a class="botao claro" href=${'tel:' + p.telefone.replace(/[^\d+]/g, '')} aria-label=${'Ligar para ' + telefone(p.telefone)}><${Icone} nome="telefone" t="1.1" />Ligar</a>` : html`<span></span>`}</div>
    ${p.falta > 0 ? html`<div class="forte" style="color:var(--laranja);font-size:1.2rem">Cobrar ${reais(p.falta)}<br />${p.pagamento}${troco > 0 && html`<br />Levar ${reais(troco)} de troco (para ${reais(p.troco_para)})`}</div>` : html`<div class="forte" style="color:#0B6B45">Já está pago</div>`}
    <div>${p.itens.map((i) => html`<div><b>${i.qtd}x</b> ${i.nome}${i.detalhes && html` <span class="suave">(${i.detalhes})</span>`}</div>`)}</div>
    ${p.recado && html`<div><b>Recado:</b> ${p.recado}</div>`}</section>`;
}

const MOTIVOS = ['Ninguém atendeu', 'Endereço errado', 'Cliente desistiu', 'Não deu tempo'];
function Terminar({ p, como, formas, concluir, fechar }) {
  if (como === 'voltou') return html`<${Janela} titulo="O que aconteceu?" fechar=${fechar}><p>O pedido ${p.id} volta com você para o restaurante.</p>${MOTIVOS.map((m) => html`<button type="button" class="botao claro grande largo" onClick=${() => concluir(p, { resultado: 'voltou', motivo: m })}>${m}</button>`)}<//>`;
  if (p.falta === 0) return html`<${Janela} titulo=${`Entregou o pedido ${p.id}?`} fechar=${fechar}><p>Já está pago, não precisa cobrar.</p><button type="button" class="botao grande largo" onClick=${() => concluir(p, { resultado: 'entregue' })}>Sim, entreguei</button><//>`;
  return html`<${Janela} titulo=${`Recebeu ${reais(p.falta)}?`} fechar=${fechar}><p>Toque em como o cliente pagou.</p>${formas.map((f) => html`<button key=${f.id} type="button" class="botao grande largo" onClick=${() => concluir(p, { resultado: 'entregue', forma_id: f.id })}>${f.nome}</button>`)}<//>`;
}

// O que ele recebeu e ainda não passou para o caixa
function Acerto({ lista }) {
  const soma = {}; for (const a of lista) soma[a.forma] = (soma[a.forma] || 0) + a.valor;
  return html`<section class="cartao coluna" aria-label="Acertar no caixa" style="border:2px solid var(--amarelo)"><h2>Acerte no caixa</h2>${Object.entries(soma).map(([f, v]) => html`<div class="linha entre forte"><span>${f}</span><span class="valor">${reais(v)}</span></div>`)}<p class="suave">${lista.length === 1 ? 'Pedido' : 'Pedidos'} ${lista.map((a) => a.id).join(', ')}. Some daqui quando o caixa receber. Devolva também o troco que sobrou.</p></section>`;
}
