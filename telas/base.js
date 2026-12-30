// =====================================================================
// PEÇAS USADAS POR TODAS AS TELAS
// =====================================================================
import { h, html, render, Component, createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from '/lib/preact.js';
export { h, html, render, Component, createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState };
import { Icone } from '/icones.js';
import '/formatos.js';

// ---------- Conversar com o servidor ----------
// Exemplo:  await api('/mesas')      await api('/mesas/4/conta', {})      await api('/usuarios/3', null, 'DELETE')
export async function api(rota, corpo, metodo) {
  let r;
  try {
    r = await fetch('/api' + rota, { method: metodo || (corpo ? 'POST' : 'GET'), headers: corpo ? { 'Content-Type': 'application/json' } : {}, body: corpo ? JSON.stringify(corpo) : undefined, signal: AbortSignal.timeout(30_000) });
  } catch { throw new Error('Sem conexão com o caixa. Confira o Wi-Fi e tente de novo.'); }
  const j = await r.json().catch(() => ({ erro: 'Algo deu errado. Tente de novo.' }));
  if (r.ok) {
    // Quem mudou alguma coisa vê a mudança na hora, sem depender do aviso do servidor (o iPhone às vezes para essa ligação)
    if (metodo !== 'GET' && (corpo || metodo) && !/^\/(entrar|sair|motoboy)/.test(rota)) setTimeout(() => window.dispatchEvent(new Event('mudou')));
    return j;
  }
  if (r.status === 401 && rota !== '/entrar') window.dispatchEvent(new Event('saiu'));
  throw Object.assign(new Error(j.erro), { status: r.status });
}

// Chave única de um envio. Guarde a MESMA chave ao tentar de novo: o servidor não repete o pedido.
export const novaChave = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

// ---------- Dados que se atualizam sozinhos ----------
// const { dados, erro, recarregar } = useDados('/mesas');   // rota null = não busca nada
export function useDados(rota) {
  const [estado, mudar] = useState({ dados: undefined, erro: '', rota });
  const vez = useRef(0);
  const recarregar = useCallback(async () => {
    if (!rota) return;
    const minha = ++vez.current;
    try { const dados = await api(rota); if (minha === vez.current) mudar({ dados, erro: '', rota }); }
    catch (e) { if (minha === vez.current) mudar((x) => ({ dados: x.rota === rota ? x.dados : undefined, erro: e.message, rota })); }
  }, [rota]);
  useEffect(() => { recarregar(); window.addEventListener('mudou', recarregar); return () => { vez.current++; window.removeEventListener('mudou', recarregar); }; }, [recarregar]);
  return { dados: estado.rota === rota ? estado.dados : undefined, erro: estado.rota === rota ? estado.erro : '', recarregar };
}

// ---------- Pedido começado que não se perde ao trocar de tela ----------
// Igual ao useState, mas o valor continua lá quando a pessoa vai em outra tela e volta. Some ao sair da conta.
// const [troco, mudarTroco] = useGuardado('delivery/troco', '');      esquecer('delivery/')  limpa todos que começam assim
const guardados = new Map();
export function useGuardado(chave, inicial) {
  const [valor, mudar] = useState(() => (chave && guardados.has(chave) ? guardados.get(chave) : inicial));
  const guardar = useCallback((novo) => mudar((antes) => { const v = typeof novo === 'function' ? novo(antes) : novo; if (chave) guardados.set(chave, v); return v; }), [chave]);
  return [valor, guardar];
}
export const esquecer = (inicio) => { for (const k of [...guardados.keys()]) if (k.startsWith(inicio)) guardados.delete(k); };

// Há mouse, então há teclado: o cursor já pode ir para o campo. No celular isso abriria o teclado na frente da tela.
export const temTeclado = () => matchMedia('(pointer: fine) and (min-width: 761px)').matches;

// ---------- Dinheiro, data e texto ----------
export const reais = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');
// "1.234,56" vira 123456 centavos. Vazio ou errado vira null.
export const centavos = (t) => { const x = String(t ?? '').trim().replace(/^R\$\s*/, ''); if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(x)) return null; const [r, c = ''] = x.replace(/\./g, '').split(','); return Number(r) * 100 + Number(c.padEnd(2, '0')); };
export const paraCampo = (c) => (c / 100).toFixed(2).replace('.', ',');
export const dataHora = (s) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} ${s.slice(11, 16)}` : '');
export const hora = (s) => (s || '').slice(11, 16);
export const hoje = () => { const d = new Date(), z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
export const telefone = (n) => String(n || '').replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
export const semAcento = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const PAPEIS = { admin: 'Admin', gestor: 'Gestor', atendente: 'Atendente', garcom: 'Garçom', motoboy: 'Motoboy', cozinha: 'Cozinha' };
const NIVEL = { admin: 4, gestor: 3, atendente: 2, garcom: 1, motoboy: 0.5, cozinha: 0.5 };
export const pode = (eu, papel) => NIVEL[eu.papel] >= NIVEL[papel]; // pode(eu, 'gestor')

// Letra branca ou escura em cima da cor escolhida: a que der para ler melhor
export function sobreCor(cor) {
  const l = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.055 ? '#FFFFFF' : '#17211C';
}

// ---------- Dados gerais do aplicativo ----------
// const { eu, config, ir, recarregarTudo, sair } = useApp();      ir('mesas')  muda de tela
export const App = createContext(null);
export const useApp = () => useContext(App);

// ---------- Recado rápido embaixo da tela ----------
export function recado(texto, erro = false) { window.dispatchEvent(new CustomEvent('recado', { detail: { texto, erro } })); }

// ---------- Botão que trabalha: não aceita toque duplo e mostra o erro ----------
// <${Acao} fazer=${async () => {...}}>Enviar<//>       classe="claro grande"
export function Acao({ fazer, classe = '', disabled, children, tipo = 'button', ...resto }) {
  const [indo, mudar] = useState(false); const trava = useRef(false);
  const clicar = async () => { if (trava.current) return; trava.current = true; mudar(true); try { await fazer(); } catch (e) { recado(e.message, true); } finally { trava.current = false; mudar(false); } };
  return html`<button type=${tipo} class=${'botao ' + classe} disabled=${disabled || indo} aria-busy=${indo} onClick=${clicar} ...${resto}>${indo ? 'Aguarde...' : children}</button>`;
}

// ---------- Campos ----------
export const Campo = ({ nome, ajuda, valor, mudar, ...resto }) => html`<label class="campo">${nome}<input value=${valor} onInput=${(e) => mudar(e.target.value)} ...${resto} />${ajuda && html`<small>${ajuda}</small>`}</label>`;
// Campo que põe o formato certo enquanto a pessoa digita e não deixa passar do tamanho.
// tipo = telefone, cpf, cnpj ou ibge (as regras estão em formatos.js). O aviso só aparece quando ela sai do campo.
export function CampoFormato({ formato, nome, ajuda, valor, mudar, ...resto }) {
  const [saiu, sair] = useState(false), problema = saiu ? Formatos.problema(formato, valor) : '';
  // O valor gravado tem só os números: mostra já com o formato
  const mostrar = /^\d+$/.test(valor) && !Formatos.problema(formato, valor) ? Formatos.mascara(formato, Formatos.limpar(formato, valor)) : valor;
  const digitou = (e) => {
    const campo = e.target, r = Formatos.digitar(formato, campo.value, mostrar, campo.selectionStart ?? campo.value.length);
    campo.value = r.texto; if (document.activeElement === campo) campo.setSelectionRange(r.cursor, r.cursor);
    sair(false); mudar(r.texto);
  };
  return html`<label class="campo">${nome}<input value=${mostrar} inputmode=${formato === 'telefone' ? 'tel' : 'numeric'} type=${formato === 'telefone' ? 'tel' : 'text'} placeholder=${{ telefone: '(51) 90000-0000', cpf: '000.000.000-00', cnpj: '00.000.000/0000-00', cep: '00000-000' }[formato]} autocomplete="off"
    aria-invalid=${!!problema} ...${resto} onInput=${digitou} onBlur=${() => sair(true)} />${problema ? html`<small class="campo-erro" role="alert">${problema}.</small>` : ajuda && html`<small>${ajuda}</small>`}</label>`;
}
// Campo de senha com o botão de mostrar. "trava" evita que o celular mude a primeira letra para maiúscula
const trava = { autocapitalize: 'none', autocorrect: 'off', spellcheck: false };
export function CampoSenha({ nome, ajuda, valor, mudar, autocomplete = 'new-password', ...resto }) {
  const [ver, mudarVer] = useState(false);
  return html`<div class="campo-senha"><${Campo} nome=${nome} ajuda=${ajuda} valor=${valor} mudar=${mudar} type=${ver ? 'text' : 'password'} autocomplete=${autocomplete} maxlength="64" ...${trava} ...${resto} />
    <button type="button" class="botao claro" aria-pressed=${ver} aria-label=${(ver ? 'Esconder: ' : 'Mostrar: ') + nome} onClick=${() => mudarVer(!ver)}>${ver ? 'Esconder' : 'Mostrar'}</button></div>`;
}
export const CampoUsuario = (p) => html`<${Campo} nome="Usuário" autocomplete="username" maxlength="30" ...${trava} ...${p} />`;
// As mesmas regras do servidor (servidor/acesso.js), para avisar antes de enviar. '' = tudo certo
export const REGRA_SENHA = 'Pelo menos 8, misturando letras e números. Dica: duas palavras e um número.';
export function problemaSenha(senha, outra) {
  if (senha.length < 8) return 'A senha precisa ter pelo menos 8 letras e números.';
  if (!/\p{L}/u.test(senha) || !/\d/.test(senha)) return 'Misture letras e números na senha.';
  return senha === outra ? '' : 'As duas senhas não são iguais. Digite de novo.';
}
export const CampoDinheiro = (p) => html`<${Campo} inputmode="decimal" placeholder="0,00" autocomplete="off" ...${p} />`;
export const Lista = ({ nome, ajuda, valor, mudar, opcoes, ...resto }) => html`<label class="campo">${nome}<select value=${valor} onChange=${(e) => mudar(e.target.value)} ...${resto}>${opcoes.map(([v, t]) => html`<option value=${v} selected=${String(v) === String(valor)}>${t}</option>`)}</select>${ajuda && html`<small>${ajuda}</small>`}</label>`;
// Sim ou não com dois botões grandes. valor é true/false
// O que não pode ficar para trás na entrega (as bebidas). d vem do servidor (servidor/destaque.js) ou é null
export const NaoEsqueca = ({ d }) => d && html`<div class="nao-esqueca"><small>${d.titulo}</small>${d.itens.map((i) => html`<div>${i.qtd}x ${i.nome}</div>`)}</div>`;
export const SimNao = ({ nome, ajuda, valor, mudar }) => html`<div class="linha entre quebra" role="group" aria-label=${nome}><div class="cresce" style="flex-basis:14rem"><div class="forte">${nome}</div>${ajuda && html`<div class="suave">${ajuda}</div>`}</div><div class="linha"><button type="button" class="escolha" aria-pressed=${!!valor} onClick=${() => mudar(true)}>Sim</button><button type="button" class="escolha" aria-pressed=${!valor} onClick=${() => mudar(false)}>Não</button></div></div>`;
// Quantidade com − e +
export const Quantidade = ({ valor, mudar, nome = 'item', max = 999, teclas }) => html`<div class="linha" style="gap:.35rem">${valor > 0 && html`<button type="button" class="botao claro redondo" data-tecla=${teclas ? '-' : undefined} aria-label=${'Tirar um ' + nome} onClick=${() => mudar(valor - 1)}>−</button><span class="forte" style="min-width:1.9rem;text-align:center;font-size:1.2rem" aria-live="polite">${valor}</span>`}<button type="button" class="botao redondo" data-tecla=${teclas ? '+' : undefined} aria-label=${'Colocar mais um ' + nome} disabled=${valor >= max} onClick=${() => mudar(valor + 1)}>+</button></div>`;

// ---------- Faixa de botões que rola para os lados (categorias) ----------
// Quando os botões não cabem, aparece uma seta em cada ponta, e a roda do mouse também rola. No celular é só arrastar com o dedo.
// <${Faixa} nome="Categorias" classe="cardapio-abas">...botões...<//>
export function Faixa({ nome, classe = '', children }) {
  const fora = useRef(), faixa = useRef(), [setas, mudar] = useState({ sobra: false, antes: false, depois: false });
  // Vê se os botões cabem e se ainda há algum escondido de cada lado
  const medir = useCallback(() => {
    const f = faixa.current; if (!f) return;
    const sobra = f.scrollWidth > fora.current.clientWidth + 1, novo = { sobra, antes: sobra && f.scrollLeft > 1, depois: sobra && f.scrollLeft + f.clientWidth < f.scrollWidth - 1 };
    mudar((x) => (x.sobra === novo.sobra && x.antes === novo.antes && x.depois === novo.depois ? x : novo));
  }, []);
  useLayoutEffect(medir); // os botões podem ter mudado
  useEffect(() => { const o = new ResizeObserver(medir); o.observe(fora.current); o.observe(faixa.current); return () => o.disconnect(); }, []);
  const andar = (lado) => faixa.current.scrollBy({ left: lado * faixa.current.clientWidth * .7, behavior: 'smooth' });
  // A roda do mouse só vai para cima e para baixo: aqui ela vira esquerda e direita
  const roda = (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY) || !(e.deltaY > 0 ? setas.depois : setas.antes)) return;
    e.preventDefault(); faixa.current.scrollLeft += e.deltaY * (e.deltaMode ? 30 : 1);
  };
  // tabindex -1: pelo teclado, as setas do teclado e o Alt com o número já chegam em todos os botões
  const seta = (lado, texto, pode) => setas.sobra && html`<button type="button" class="faixa-seta" tabindex="-1" aria-label=${texto} title=${texto} disabled=${!pode} onClick=${() => andar(lado)}><${Icone} nome="avancar" t="1.2" /></button>`;
  return html`<div class="faixa" ref=${fora}>${seta(-1, 'Ver as anteriores', setas.antes)}<div class=${'faixa-meio ' + classe} role="group" aria-label=${nome} ref=${faixa} onScroll=${medir} onWheel=${roda}>${children}</div>${seta(1, 'Ver mais', setas.depois)}</div>`;
}

// ---------- Janela por cima da tela ----------
// ${aberta && html`<${Janela} titulo="Receber" fechar=${() => abrir(false)} pe=${html`<botão principal>`}>...<//>`}
// "pe" é a parte de baixo, sempre à vista. O meio rola quando não cabe.
export function Janela({ titulo, fechar, children, pe, largura }) {
  const ref = useRef();
  useLayoutEffect(() => { const d = ref.current; d.showModal(); focarJanela(d); return () => d.close(); }, []);
  return html`<dialog ref=${ref} tabindex="-1" aria-label=${titulo} style=${largura ? `width:min(${largura},calc(100vw - 1.5rem))` : ''} onCancel=${(e) => { e.preventDefault(); fechar(); }}><div class="janela-topo linha entre"><h2>${titulo}</h2><button type="button" class="botao claro" aria-label="Fechar" onClick=${fechar}><${Icone} nome="fechar" /></button></div><div class="janela-meio coluna">${children}</div>${pe && html`<div class="janela-pe">${pe}</div>`}</dialog>`;
}
// Se a janela começa com um campo, o cursor já vai para ele. Senão, a janela fica pronta para Enter e Esc.
function focarJanela(d) {
  if (d.querySelector('[autofocus]')) return;
  const primeiro = d.querySelector('.janela-meio').querySelector('button:not(:disabled), input, select, textarea');
  (temTeclado() && primeiro?.matches('input:not([type=checkbox]):not([type=radio]):not([type=file])') ? primeiro : d).focus();
}
// Pergunta antes de fazer algo sério.  pedirMotivo=true mostra um campo e fazer(motivo) recebe o texto
export function Confirmar({ titulo, texto, botao = 'Confirmar', fazer, fechar, pedirMotivo }) {
  const [motivo, mudar] = useState('');
  return html`<${Janela} titulo=${titulo} fechar=${fechar} pe=${html`<${Acao} classe="perigo grande largo" disabled=${pedirMotivo && !motivo.trim()} fazer=${async () => { await fazer(motivo.trim()); fechar(); }}>${botao}<//>`}>
    ${texto && html`<p>${texto}</p>`}${pedirMotivo && html`<${Campo} nome="Qual o motivo?" valor=${motivo} mudar=${mudar} maxlength="100" />`}<//>`;
}
// Enquanto carrega ou se deu erro.  ${!dados && html`<${Espera} erro=${erro} />`}
export const Espera = ({ erro }) => (erro ? html`<p class="aviso erro" role="alert">${erro}</p>` : html`<p class="centro suave">Carregando...</p>`);
