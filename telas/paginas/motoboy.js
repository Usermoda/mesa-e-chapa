// =====================================================================
// MOTOBOY: 1. escolhe os pedidos e sai   2. segue a rota   3. marca que chegou   4. marca que entregou
// Tudo funciona sem conexão: cada toque é guardado no celular com a hora e enviado depois.
// A página não rola: só a lista do meio. Os botões ficam sempre à vista.
// =====================================================================
import { html, useState, useEffect, useRef, useApp, useDados, api, reais, hora, telefone, recado, Acao, Janela, Espera, NaoEsqueca } from '/base.js';
import { Icone } from '/icones.js';
import { Escanear, pedidoDoCodigo } from '/paginas/motoboy-comanda.js';
import { lerGuardado, guardar, guardarQuem, esquecer, guardarTela, soltarTela, temAlgo } from '/paginas/motoboy-guardado.js';

const ESTILO = `
.aviso.certo { background: var(--cor-clara); border-color: var(--cor); color: var(--cor-escura); }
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
const nome = (p) => p.rotulo ?? p.id; // o número que está na comanda. Lista guardada no celular antes da 0.7.3 só tem o id
const vez = (p) => `${p.id}@${p.saiu_em}`; // o mesmo pedido pode sair duas vezes
// Sem km há dois motivos: o endereço do cliente não está no mapa, ou falta o do restaurante (aí o aviso no alto da lista explica)
const FALTA = { endereco: 'Falta o endereço do restaurante.', mapa: 'Falta baixar o mapa da cidade do restaurante.', achar: 'O endereço do restaurante não foi achado no mapa.' };
const longe = (p) => (!p.posicao ? 'Sem posição no mapa' : p.km === null ? '' : `${p.posicao.precisao === 'numero' ? '' : 'cerca de '}${String(p.km).replace('.', ',')} km do restaurante`);

const curto = (p) => [p.endereco.split(' - ')[0], p.bairro].filter(Boolean).join(' - '); // rua, número e bairro

// O mesmo que o servidor faz: sempre o mais perto de onde ele está; sem posição no mapa, vai para o fim
function ordenar(inicio, paradas) {
  const longe = (a, b) => Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180));
  const faltam = paradas.filter((p) => p.posicao), rota = []; let aqui = inicio;
  while (faltam.length) {
    if (aqui) faltam.sort((a, b) => longe(aqui, a.posicao) - longe(aqui, b.posicao));
    rota.push(faltam.shift()); aqui = rota.at(-1).posicao;
  }
  return [...rota, ...paradas.filter((p) => !p.posicao)];
}

let abriuSemConexao = false; // a tela pode ter vindo da cópia guardada no aplicativo

export function Motoboy() {
  const { eu, config, sair, semServidor } = useApp();
  const { dados, erro, recarregar } = useDados('/motoboy');
  const [g, porG] = useState(() => lerGuardado(eu.id));
  const atual = useRef(g), trava = useRef(false);
  const [pegando, pegar] = useState(false);       // já tem rota e quer levar mais pedidos
  const [fim, terminar] = useState(null);         // { p, como: 'entregue' | 'voltou' }
  const [tela, porTela] = useState(null);         // os arquivos da tela estão guardados?
  const [saindo, porSaindo] = useState(false);
  const [escaneando, escanear] = useState(false);
  const [conferindo, conferir] = useState(false); // as bebidas, antes de sair
  const mudar = (fn) => { atual.current = fn(atual.current); guardar(eu.id, atual.current); porG(atual.current); };

  // Os escolhidos ficam marcados na própria lista: só deles o celular guarda nome, telefone e itens
  const marcar = (ids) => mudar((x) => ({ ...x, esperando: x.esperando.map((p) => ({ ...p, marcado: ids.includes(p.id) })) }));

  // Chegou lista nova do servidor: troca a guardada, sem desfazer o que ele marcou e ainda não foi enviado
  const receber = (d) => mudar((x) => {
    const saindo = x.fila.filter((f) => f.tipo === 'saida').map((f) => f.id), ordem = x.minhas.map(vez);
    const novas = d.minhas.filter((p) => !x.feitas.includes(vez(p)) && !saindo.includes(p.id)).map((p) => ({ ...p, chegou_em: p.chegou_em || x.minhas.find((m) => vez(m) === vez(p))?.chegou_em || null }));
    novas.push(...x.minhas.filter((p) => saindo.includes(p.id)));
    // Se são os mesmos pedidos, respeita a ordem que o motoboy escolheu
    if (novas.every((p) => ordem.includes(vez(p)))) novas.sort((a, b) => ordem.indexOf(vez(a)) - ordem.indexOf(vez(b)));
    return { ...x, minhas: novas, esperando: d.esperando.filter((p) => !saindo.includes(p.id)).map((p) => ({ ...p, marcado: !!x.esperando.find((e) => e.id === p.id)?.marcado })), formas: d.formas, acertar: d.acertar, inicio: d.inicio, falta: d.falta, lista_em: agoraTexto(),
      feitas: x.feitas.filter((k) => d.minhas.some((p) => vez(p) === k) || x.fila.some((f) => f.vez === k)) };
  });
  useEffect(() => { if (dados) { receber(dados); guardarQuem(eu, config); } }, [dados]);

  // ---------- Mandar o que foi marcado na rua, um por vez e na ordem ----------
  // Se a resposta se perder no caminho, o mesmo item vai de novo: o servidor reconhece e não repete.
  const enviar = async ({ tipo, id, rotulo, vez: qual, ...corpo }) => {
    const enviado_em = agoraTexto();
    if (tipo !== 'saida') return { aviso: (await api('/motoboy/' + id, { ...corpo, enviado_em })).aviso, qual };
    const p = (await api('/motoboy/sair', { pedidos: [id], ...corpo, enviado_em })).minhas.find((m) => m.id === id);
    return { qual: p ? vez(p) : qual }; // o servidor pode ter acertado a hora da saída
  };
  const sincronizar = async () => {
    if (trava.current || !atual.current.fila.length) return; trava.current = true;
    try {
      while (atual.current.fila.length) {
        const item = atual.current.fila[0]; let aviso = '', recusou = false, qual = item.vez;
        try { ({ aviso, qual } = await enviar(item)); }
        catch (e) {
          if (!e.status || e.status === 401 || e.status >= 500) return; // sem conexão: continua guardado
          recusou = true; aviso = e.message.includes(`pedido ${nome(item)} `) ? e.message : `Pedido ${nome(item)}: ${e.message}`;
          // A saída não valeu: o resto desse pedido também não vai valer. Conta o que ele tinha marcado, para o caixa resolver.
          const fim = item.tipo === 'saida' && atual.current.fila.find((f) => f.vez === item.vez && ['entregue', 'voltou'].includes(f.resultado));
          if (fim) { const forma = atual.current.formas.find((f) => f.id === fim.forma_id)?.nome; aviso += fim.resultado === 'entregue' ? ` Você marcou que entregou${forma ? ` e recebeu em ${forma}` : ''}.` : ' Você marcou que não deu para entregar.'; }
          aviso += ' Fale com o caixa.';
        }
        const troca = (k) => (k === item.vez ? qual : k), perdeu = (k) => recusou && item.tipo === 'saida' && k === item.vez;
        mudar((x) => ({ ...x, fila: x.fila.slice(1).filter((f) => !perdeu(f.vez)).map((f) => ({ ...f, vez: troca(f.vez) })), feitas: x.feitas.map(troca),
          minhas: x.minhas.filter((p) => !perdeu(vez(p))).map((p) => (vez(p) === item.vez ? { ...p, saiu_em: qual.split('@')[1] } : p)),
          avisos: aviso && !x.avisos.includes(aviso) ? [...x.avisos, aviso] : x.avisos }));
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
  const guardado = temAlgo(g), temRota = g.minhas.length > 0 || g.fila.length > 0, comServidor = !!dados && !erro && !semServidor;
  useEffect(() => { if (semServidor) abriuSemConexao = true; }, []);
  const salvarTela = async () => { await new Promise((r) => setTimeout(r, 50)); const ok = guardarTela(); porTela(ok); if (ok === false) throw new Error('Não consegui guardar no celular. Tente de novo antes de sair.'); };
  useEffect(() => {
    if (!comServidor) return;
    if (!temRota && (abriuSemConexao || (!guardado && tela === true))) { abriuSemConexao = false; porTela(null); soltarTela(); } // volta a usar a tela do restaurante, sempre atualizada
    if (guardado && (tela !== true || !temRota)) salvarTela().catch(() => {});
  }, [temRota, guardado, comServidor]);
  // No navegador, avisa antes de fechar a página com entregas em andamento
  useEffect(() => { if (!temRota || window.TelasAndroid) return; const f = (e) => e.preventDefault(); window.addEventListener('beforeunload', f); return () => window.removeEventListener('beforeunload', f); }, [temRota]);

  // Saída: com conexão, o servidor confere na hora se outro motoboy já levou. Sem conexão, fica guardada e vai depois.
  const sairComPedidos = async () => {
    const ids = escolhidos, pressa = new Promise((_, nao) => { setTimeout(() => nao(new Error('demorou')), 6000); });
    pressa.catch(() => {});
    let feito = false;
    if (comServidor) {
      await Promise.race([sincronizar(), pressa]).catch(() => {}); // o que está na fila vai antes
      if (!atual.current.fila.length) {
        try { receber(await Promise.race([api('/motoboy/sair', { pedidos: ids }), pressa])); feito = true; }
        catch (e) { if (e.status) throw e; }
      }
    }
    if (!feito) {
      const em = agoraTexto();
      mudar((x) => {
        const novos = x.esperando.filter((p) => ids.includes(p.id)).map((p) => ({ ...p, saiu_em: em, chegou_em: null }));
        return { ...x, esperando: x.esperando.filter((p) => !ids.includes(p.id)), minhas: ordenar(x.inicio, [...x.minhas, ...novos]), fila: [...x.fila, ...novos.map((p) => ({ tipo: 'saida', id: p.id, rotulo: p.rotulo, vez: vez(p), em }))] };
      });
    }
    guardarQuem(eu, config); marcar([]); pegar(false);
    if (feito) await recarregar(); else sincronizar();
  };
  const chegar = (p) => {
    const em = agoraTexto();
    mudar((x) => ({ ...x, minhas: x.minhas.map((m) => (vez(m) === vez(p) ? { ...m, chegou_em: em } : m)), fila: [...x.fila, { id: p.id, rotulo: p.rotulo, vez: vez(p), em, resultado: 'chegou' }] }));
    sincronizar();
  };
  const concluir = (p, corpo) => {
    mudar((x) => ({ ...x, minhas: x.minhas.filter((m) => vez(m) !== vez(p)), feitas: [...x.feitas, vez(p)], fila: [...x.fila, { id: p.id, rotulo: p.rotulo, vez: vez(p), em: agoraTexto(), ...corpo }] }));
    terminar(null); recado(corpo.resultado === 'entregue' ? `Pedido ${nome(p)} entregue.` : `Pedido ${nome(p)}: anotado.`); sincronizar();
  };
  const primeiro = (p) => mudar((x) => ({ ...x, minhas: [p, ...x.minhas.filter((m) => vez(m) !== vez(p))] }));
  const sairDaConta = async () => { await sincronizar(); if (atual.current.fila.length) throw new Error('Há entregas para mandar ao caixa. Chegue perto do Wi-Fi do restaurante primeiro.'); await sair(); esquecer(eu.id); soltarTela(); };

  // Leu o QR Code de uma comanda, ou digitou o número (digitado): marca o pedido.
  // O código traz o id, que nunca se repete. O número digitado se repete a cada sequência: vale o pedido da sequência de agora
  const lido = async (texto, digitado = 0) => {
    const id = digitado ? 0 : pedidoDoCodigo(texto);
    if (!digitado && !id) return { ok: false, texto: /google\.com\/maps/i.test(texto) ? 'Este é o código do mapa, de uma comanda antiga. Aponte para o outro, no fim do papel.' : 'Este código não é de uma comanda de entrega.' };
    const deAgora = (p) => nome(p) === String(digitado) || p.rotulo === undefined;
    const iguais = (lista) => atual.current[lista].filter((p) => (digitado ? (p.numero ?? p.id) === digitado : p.id === id)), melhor = (lista) => iguais(lista).find(deAgora) || iguais(lista)[0];
    const naRota = (p) => ({ ok: true, texto: `O pedido ${nome(p)} já está na sua rota.` });
    if (id && melhor('minhas')) return naRota(melhor('minhas'));
    if (digitado ? !iguais('esperando').some(deAgora) : !melhor('esperando')) { try { receber(await api('/motoboy')); } catch { /* sem conexão: vale a lista guardada */ } } // pode ter acabado de chegar
    const p = melhor('esperando');
    if (!p) return melhor('minhas') ? naRota(melhor('minhas')) : { ok: false, texto: `${digitado ? `O pedido ${digitado}` : 'Este pedido'} não está esperando entrega.` };
    const ids = atual.current.esperando.filter((x) => x.marcado).map((x) => x.id), outro = digitado && iguais('esperando').find((x) => x !== p);
    if (!ids.includes(p.id)) marcar([...ids, p.id]);
    return { ok: true, texto: `Pedido ${nome(p)} marcado. ${ids.length + (ids.includes(p.id) ? 0 : 1)} no total.${outro ? ` Atenção: também há o pedido ${nome(outro)}. Confira o endereço.` : ''}` };
  };

  // Leu a comanda com a câmera do celular, fora do aplicativo: a página abre em #levar-7 e o pedido já fica marcado
  useEffect(() => {
    const daCamera = async () => {
      const link = location.href; if (!pedidoDoCodigo(link)) return;
      history.replaceState(null, '', location.pathname); // atualizar a página não marca de novo
      const r = await lido(link); if (atual.current.minhas.length && atual.current.esperando.some((p) => p.marcado)) pegar(true);
      recado(r.texto, !r.ok);
    };
    daCamera(); window.addEventListener('hashchange', daCamera); return () => window.removeEventListener('hashchange', daCamera);
  }, []);

  const escolhendo = !g.minhas.length || pegando;
  const esperando = g.esperando, temLista = !!dados || !!g.lista_em;
  const escolhidos = esperando.filter((p) => p.marcado).map((p) => p.id);
  const comBebida = esperando.filter((p) => p.marcado && p.destaque); // confere antes de sair
  const [agora, ...depois] = g.minhas;

  const avisos = g.avisos.length > 0 && html`<section class="aviso erro coluna" role="alert">${g.avisos.map((x) => html`<div key=${x}>${x}</div>`)}<button type="button" class="botao claro" onClick=${() => mudar((x) => ({ ...x, avisos: [] }))}>Entendi</button></section>`;

  return html`<div class="tela"><style>${ESTILO}</style>
    <header class="tela-topo mb-topo"><h1>${escolhendo ? 'Pedidos para entregar' : `Sua rota: ${g.minhas.length === 1 ? 'falta 1 entrega' : `faltam ${g.minhas.length} entregas`}`}<small>${eu.nome}</small></h1>
      <button type="button" class="botao claro" onClick=${() => porSaindo(true)}><${Icone} nome="sair" t="1.15" />Sair</button></header>
    <${Faixa} g=${g} comServidor=${comServidor} tela=${tela} salvar=${salvarTela} temRota=${temRota} />
    ${escolhendo ? html`<main class="tela-meio mb-lista">
        ${avisos}${g.acertar.length > 0 && html`<${Acerto} lista=${g.acertar} />`}
        ${!temLista && html`<${Espera} erro=${erro} />`}
        ${temLista && !esperando.length && html`<div class="vazio"><${Icone} nome="moto" t="3.2" /><p class="forte" style="font-size:1.2rem">Nenhum pedido esperando.</p><p class="suave">Quando chegar, aparece aqui sozinho${comServidor ? '' : ', com a conexão do restaurante'}.</p></div>`}
        ${temLista && esperando.length > 0 && !g.inicio && html`<p class="aviso">Ainda não dá para ordenar por distância. ${FALTA[g.falta] || FALTA.endereco} O gestor arruma no computador, em Ajustes, Mapa das entregas.</p>`}
        ${esperando.map((p) => { const sim = escolhidos.includes(p.id); return html`<button key=${p.id} type="button" role="checkbox" aria-checked=${sim} aria-label=${'Pedido ' + nome(p)} class="cartao mb-pedido" onClick=${() => marcar(sim ? escolhidos.filter((x) => x !== p.id) : [...escolhidos, p.id])}>
          <span class="mb-marca" aria-hidden="true">${sim && html`<${Icone} nome="certo" t="1.2" />`}</span><span class="cresce"><span class="linha entre"><b>Pedido ${nome(p)}</b><span class="suave">${hora(p.aberta_em)}</span></span>${doAplicativo(p)}
          <span class="mb-endereco" style="display:block">${p.endereco}</span><span class="suave">${longe(p)}</span>
          ${p.na_cozinha && html`<br /><span class="etiqueta amarela">Confira se a cozinha terminou</span>`}${p.voltou && html`<br /><span class="etiqueta vermelha">Voltou: ${p.voltou}</span>`}<${NaoEsqueca} d=${p.destaque} /></span></button>`; })}</main>
      <footer class="tela-pe mb-pe"><div class="linha">${pegando && html`<button type="button" class="botao claro grande" onClick=${() => { pegar(false); marcar([]); }}>Voltar</button>`}
        ${esperando.length > 0 && html`<button type="button" class="botao claro grande" style=${escolhidos.length ? 'flex:none' : ''} aria-label="Escanear comandas" onClick=${() => escanear(true)}><${Icone} nome="camera" t="1.25" />${!escolhidos.length && 'Escanear'}</button>`}
        <${Acao} classe="grande" disabled=${!escolhidos.length} fazer=${async () => { if (comBebida.length) conferir(true); else await sairComPedidos(); }}>${!escolhidos.length ? 'Marque os pedidos' : escolhidos.length === 1 ? 'Sair com 1 pedido' : `Sair com ${escolhidos.length} pedidos`}<//></div></footer>`
    : html`<main key=${vez(agora)} class="tela-meio mb-lista">${avisos}<${Agora} key=${vez(agora)} p=${agora} />
        ${depois.length > 0 && html`<h2>Depois</h2>${depois.map((p, i) => html`<div key=${vez(p)} class="cartao linha"><span class="mb-numero">${i + 2}</span><div class="cresce"><b>${curto(p)}</b><div class="suave">${[`Pedido ${nome(p)}`, longe(p)].filter(Boolean).join(', ')}</div>${doAplicativo(p)}</div><button type="button" class="botao claro" aria-label=${`Ir agora ao pedido ${nome(p)}`} onClick=${() => primeiro(p)}>Ir agora</button></div>`)}
          <h2>Rota inteira no mapa</h2>${partesDaRota(g.minhas).map((x, _, todas) => html`<${Fora} key=${x.de} href=${x.link} classe="claro largo">${todas.length === 1 ? 'Ver a rota inteira' : x.de === x.ate ? `Ver a entrega ${x.de}` : `Ver da entrega ${x.de} até a ${x.ate}`}<//>`)}`}
        ${esperando.length > 0 && html`<button type="button" class="botao claro largo" onClick=${() => pegar(true)}>Levar mais pedidos (${esperando.length} esperando)</button>`}</main>
      <footer class="tela-pe mb-pe"><div class="linha"><button type="button" class="botao claro" onClick=${() => terminar({ p: agora, como: 'voltou' })}>Não deu</button>${agora.chegou_em ? html`<button key="e" type="button" class="botao grande" onClick=${() => terminar({ p: agora, como: 'entregue' })}><${Icone} nome="certo" t="1.25" />Entreguei</button>` : html`<button key="c" type="button" class="botao grande" onClick=${() => chegar(agora)}><${Icone} nome="lugar" t="1.25" />Cheguei</button>`}</div></footer>`}
    ${fim && html`<${Terminar} ...${fim} formas=${g.formas} concluir=${concluir} fechar=${() => terminar(null)} />`}
    ${conferindo && html`<${Janela} titulo="Pegou tudo?" fechar=${() => conferir(false)} pe=${html`<${Acao} classe="grande largo" fazer=${async () => { await sairComPedidos(); conferir(false); }}>Peguei tudo, sair<//>`}>
      ${comBebida.map((p) => html`<div key=${p.id} class="coluna" style="gap:.3rem"><b>Pedido ${nome(p)}</b><${NaoEsqueca} d=${p.destaque} /></div>`)}<//>`}
    ${escaneando && html`<${Escanear} lido=${lido} quantos=${escolhidos.length} online=${dados?.online} fechar=${() => escanear(false)} />`}
    ${saindo && html`<${Janela} titulo="Sair da conta?" fechar=${() => porSaindo(false)}><p>${g.minhas.length ? 'Você ainda tem entregas para fazer. Se sair, elas somem deste celular até você entrar de novo no Wi-Fi do restaurante.' : `Você está como ${eu.nome}.`}</p><${Acao} classe="perigo grande largo" fazer=${sairDaConta}>Sair<//><//>`}
  </div>`;
}

// Diz se está tudo guardado ou se falta mandar algo
function Faixa({ g, comServidor, tela, salvar, temRota }) {
  const prontas = g.fila.filter((f) => f.resultado && f.resultado !== 'chegou').length;
  if (prontas) return html`<div class="mb-faixa" role="status">${prontas === 1 ? '1 entrega guardada' : `${prontas} entregas guardadas`} no celular. Vai para o caixa quando você voltar ao Wi-Fi.</div>`;
  if (g.fila.length) return html`<div class="mb-faixa certo" role="status">Horários guardados no celular. Pode continuar.</div>`;
  if (!temRota) return !comServidor && g.lista_em ? html`<div class="mb-faixa" role="status">Sem conexão com o restaurante. Esta é a lista das ${hora(g.lista_em)}.</div>` : null;
  if (!comServidor) return html`<div class="mb-faixa certo" role="status">Fora do Wi-Fi do restaurante. Pode continuar, a rota está no celular.</div>`;
  if (tela === true) return html`<div class="mb-faixa certo" role="status">Rota guardada no celular. Pode sair.</div>`;
  if (tela === false) return html`<div class="mb-faixa linha entre"><span>A rota ainda não foi guardada.</span><${Acao} classe="claro" fazer=${salvar}>Guardar<//></div>`;
  return html`<div class="mb-faixa" role="status">Na rua, não feche nem atualize esta página. Com o aplicativo instalado, não há esse risco.</div>`;
}

// O número do pedido no iFood ou na 99, embaixo do número da loja
const doAplicativo = (p) => p.canal && html`<span style="display:block"><span class="etiqueta amarela">${p.canal}: pedido ${p.externo_numero}</span></span>`;

function Agora({ p }) {
  const troco = p.troco_para - p.falta;
  return html`<section class="cartao coluna" aria-label="Entrega de agora">
    <div class="linha"><span class="mb-numero">1</span><div class="cresce"><b>Pedido ${nome(p)}</b>${doAplicativo(p)}<div class="suave">${longe(p)}</div><div class="suave">Saiu às ${hora(p.saiu_em)}${p.chegou_em && html`. <b>Chegou às ${hora(p.chegou_em)}</b>`}</div></div></div>
    <div class="mb-endereco">${p.endereco}</div>${p.resumido ? html`<p class="aviso">Nome, telefone e itens aparecem quando a conexão voltar.</p>` : html`<div>${p.cliente}</div>`}
    ${!p.posicao && html`<p class="aviso">Não achei este endereço no mapa guardado. Confira com o cliente antes de ir.</p>`}
    <${Fora} href=${noGoogle(p)} classe="grande largo"><${Icone} nome="lugar" t="1.25" />Abrir no Google Maps<//>
    <div class="mb-dois"><${Fora} href=${noWaze(p)} classe="claro">Waze<//>${p.telefone ? html`<a class="botao claro" href=${'tel:' + p.telefone.replace(/[^\d+]/g, '')} aria-label=${'Ligar para ' + telefone(p.telefone)}><${Icone} nome="telefone" t="1.1" />Ligar</a>` : html`<span></span>`}</div>
    ${p.falta > 0 ? html`<div class="forte" style="color:var(--laranja);font-size:1.2rem">Cobrar ${reais(p.falta)}<br />${p.pagamento}${troco > 0 && html`<br />Levar ${reais(troco)} de troco (para ${reais(p.troco_para)})`}</div>` : html`<div class="forte" style="color:#0B6B45">Já está pago</div>`}
    <div>${p.itens.map((i) => html`<div><b>${i.qtd}x</b> ${i.nome}${i.detalhes && html` <span class="suave">(${i.detalhes})</span>`}</div>`)}</div>
    <${NaoEsqueca} d=${p.destaque} />
    ${p.recado && html`<div><b>Recado:</b> ${p.recado}</div>`}</section>`;
}

const MOTIVOS = ['Ninguém atendeu', 'Endereço errado', 'Cliente desistiu', 'Não deu tempo'];
function Terminar({ p, como, formas, concluir, fechar }) {
  const [outra, mudarForma] = useState(false);
  if (como === 'voltou') return html`<${Janela} titulo="O que aconteceu?" fechar=${fechar}><p>O pedido ${nome(p)} volta com você para o restaurante.</p>${MOTIVOS.map((m) => html`<button type="button" class="botao claro grande largo" onClick=${() => concluir(p, { resultado: 'voltou', motivo: m })}>${m}</button>`)}<//>`;
  if (p.falta === 0) return html`<${Janela} titulo=${`Entregou o pedido ${nome(p)}?`} fechar=${fechar}><p>Já está pago, não precisa cobrar.</p><button type="button" class="botao grande largo" onClick=${() => concluir(p, { resultado: 'entregue' })}>Sim, entreguei</button><//>`;
  // O pedido já diz como vai ser pago. A lista de formas é só para quando o cliente muda na hora.
  if (outra) return html`<${Janela} titulo="Como o cliente pagou?" fechar=${fechar}>${formas.map((f) => html`<button key=${f.id} type="button" class="botao claro grande largo" onClick=${() => concluir(p, { resultado: 'entregue', forma_id: f.id })}>${f.nome}</button>`)}<//>`;
  const troco = p.troco_para - p.falta;
  return html`<${Janela} titulo=${`Entregou o pedido ${nome(p)}?`} fechar=${fechar}><div class="forte" style="font-size:1.35rem;line-height:1.3;color:var(--laranja)">Cobrar ${reais(p.falta)}<br />${p.pagamento}${troco > 0 && html`<br />Troco: ${reais(troco)}`}</div>
    <button type="button" class="botao grande largo" onClick=${() => concluir(p, { resultado: 'entregue' })}><${Icone} nome="certo" t="1.25" />Sim, entreguei</button>
    <button type="button" class="botao claro largo" onClick=${() => mudarForma(true)}>Pagou de outro jeito</button><//>`;
}

// O que ele recebeu e ainda não passou para o caixa
function Acerto({ lista }) {
  const soma = {}; for (const a of lista) soma[a.forma] = (soma[a.forma] || 0) + a.valor;
  return html`<section class="cartao coluna" aria-label="Acertar no caixa" style="border:2px solid var(--amarelo)"><h2>Acerte no caixa</h2>${Object.entries(soma).map(([f, v]) => html`<div class="linha entre forte"><span>${f}</span><span class="valor">${reais(v)}</span></div>`)}<p class="suave">${lista.length === 1 ? 'Pedido' : 'Pedidos'} ${lista.map(nome).join(', ')}. Some daqui quando o caixa receber. Devolva também o troco que sobrou.</p></section>`;
}
