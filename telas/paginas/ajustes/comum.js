// Peças que vários assuntos dos Ajustes usam
import { html, useState, useApp, api, recado, Acao, SimNao, Janela, Confirmar } from '/base.js';
import { Icone } from '/icones.js';

// A moldura de um assunto. Só o que vai dentro dela rola.
//   botao = botão do topo      meio = classe a mais para a parte do meio      barra = abas e busca, abaixo do título      pe = parte de baixo, como o Salvar
// <${Parte} a=${a} pe=${html`<${Salvar} a=${a} />`}>...conteúdo...<//>
export function Parte({ a, botao, barra, meio = '', pe, children }) {
  const { ir } = useApp();
  return html`<div class="tela-topo"><div class="linha aj-titulo"><button type="button" class="botao claro redondo aj-voltar" aria-label="Voltar aos assuntos" onClick=${() => ir('ajustes')}><${Icone} nome="voltar" /></button><h2>${a.nome}</h2></div>${botao}</div>
    ${barra && html`<div class="aj-barra">${barra}</div>`}
    <div class=${'tela-meio ' + meio}>${children}</div>
    ${pe && html`<div class="tela-pe">${pe}</div>`}`;
}

// Botão do topo que cadastra algo novo, e o "Mudar" de cada cartão
export const Novo = ({ abrir, children }) => html`<button type="button" class="botao" onClick=${abrir}><${Icone} nome="mais" t="1.15" />${children}</button>`;
export const Mudar = ({ nome, abrir }) => html`<button type="button" class="botao claro" aria-label=${'Mudar ' + nome} onClick=${abrir}><${Icone} nome="lapis" t="1.05" />Mudar</button>`;

// Botão Salvar. Fica no "pe" da Parte, sempre à vista
export const Salvar = ({ a, converter }) => html`<div class="aj-pe"><${Acao} classe="grande" disabled=${!a.falta} fazer=${() => a.salvar(converter)}>${a.falta ? 'Salvar' : 'Tudo salvo'}<//></div>`;

// Um ajuste de sim ou não
export const Liga = ({ a, chave, nome, ajuda }) => html`<${SimNao} nome=${nome} ajuda=${ajuda} valor=${a.valor(chave) === '1'} mudar=${(v) => a.mudar(chave, v ? '1' : '0')} />`;

// Abre a imagem que a pessoa escolheu. tipos = os formatos aceitos
export async function abrirImagem(arquivo, tipos, aviso) {
  if (!tipos.includes(arquivo.type)) throw new Error(aviso);
  const endereco = URL.createObjectURL(arquivo), imagem = new Image();
  try { imagem.src = endereco; await imagem.decode(); return imagem; } catch { throw new Error('Não consegui abrir esta imagem. Tente outra.'); } finally { URL.revokeObjectURL(endereco); }
}

// "12" vira 12. Vazio ou errado mostra um aviso.
export function numeroInteiro(t, nome) { if (!/^\d{1,7}$/.test(String(t).trim())) throw new Error(`${nome}: digite só números.`); return Number(t); }

// Igual ao api(), mas espera o tempo que for: usado quando o Windows abre uma janela e a pessoa demora
export async function apiSemPressa(rota, corpo) {
  let r;
  try { r = await fetch('/api' + rota, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }); } catch { throw new Error('Sem conexão com o caixa. Tente de novo.'); }
  const j = await r.json().catch(() => ({ erro: 'Algo deu errado. Tente de novo.' }));
  if (!r.ok) throw new Error(j.erro);
  return j;
}

// Janela para cadastrar ou mudar uma linha (produto, bairro, categoria...).
//   item     = a linha que já existe, ou nada se for nova
//   inicial  = o que aparece nos campos          campos(f, m) = os campos; m('nome') muda o campo "nome"
//   montar(f) = troca os textos dos campos pelos valores que vão para o banco
//   gravar   = só se não for um cadastro comum
//   depois(id, nome) = algo a fazer depois de gravar, como enviar a foto. Não pode dar erro: a linha já está gravada.
export function Ficha({ a, titulo, tabela, item, inicial, campos, montar = (f) => f, gravar, depois, apagar, fechar, largura }) {
  const [f, mudar] = useState(inicial);
  const [erro, mostrarErro] = useState('');
  const [apagando, perguntar] = useState(false);
  const m = (campo) => (v) => mudar((x) => ({ ...x, [campo]: v }));
  // O erro aparece dentro da janela, perto do botão
  const tentar = async (fazer) => { mostrarErro(''); try { await fazer(); } catch (e) { mostrarErro(e.message); } };
  const salvar = () => tentar(async () => {
    const tudo = montar(f);
    // Linha que já existe: manda só o que mudou. Linha nova: não manda campo vazio.
    const corpo = Object.fromEntries(Object.entries(tudo).filter(([k, v]) => (item ? v !== item[k] : v !== '')));
    let id = item?.id;
    if (!item || Object.keys(corpo).length) id = (await (gravar ? gravar(corpo) : api(`/cadastro/${tabela}${item ? '/' + item.id : ''}`, corpo))).id;
    if (depois) await depois(id, tudo.nome);
    await a.recarregar();
    recado('Salvo'); fechar();
  });
  return html`<${Janela} titulo=${titulo} fechar=${fechar} largura=${largura} pe=${html`
      ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
      <div class="linha aj-janela-pe">${item && apagar && html`<button type="button" class="botao perigo grande" onClick=${() => perguntar(true)}><${Icone} nome="lixo" t="1.1" />Apagar</button>`}
        <${Acao} classe="grande cresce" fazer=${salvar}>Salvar<//></div>`}>
    ${campos(f, m)}
    ${apagando && html`<${Confirmar} titulo="Apagar?" texto=${apagar} botao="Apagar" fechar=${() => perguntar(false)}
      fazer=${() => tentar(async () => { await api(`/cadastro/${tabela}/${item.id}`, null, 'DELETE'); await a.recarregar(); recado('Apagado'); fechar(); })} />`}
  <//>`;
}

// O logo em pontos pretos e brancos, do jeito que a impressora térmica entende. Um desenho para cada tamanho.
export async function logoParaPapel(endereco) {
  const foto = new Image(); foto.src = endereco;
  try { await foto.decode(); } catch { throw new Error('Não consegui abrir o logo. Escolha a imagem de novo em Restaurante.'); }
  const desenhar = (l) => { // l = largura em pontos (8 por milímetro)
    const escala = Math.min(l / foto.width, l / foto.height), a = Math.max(1, Math.round(foto.height * escala)), larg = foto.width * escala;
    const quadro = document.createElement('canvas'); quadro.width = l; quadro.height = a;
    const x = quadro.getContext('2d'); x.fillStyle = '#FFF'; x.fillRect(0, 0, l, a); x.drawImage(foto, (l - larg) / 2, 0, larg, a);
    const cor = x.getImageData(0, 0, l, a).data, claro = Array.from({ length: l * a }, (_, i) => cor[i * 4] * 0.3 + cor[i * 4 + 1] * 0.59 + cor[i * 4 + 2] * 0.11);
    // Preto é o que fica do meio para baixo entre o ponto mais escuro e o mais claro: assim um logo de cor clara também sai
    const meio = Math.max(128, Math.min(215, (claro.reduce((m, c) => Math.min(m, c), 255) + 255) / 2)), passo = l / 8, bits = new Uint8Array(passo * a);
    claro.forEach((c, i) => { if (c < meio) bits[Math.floor(i / l) * passo + ((i % l) >> 3)] |= 128 >> (i % l & 7); });
    return { l, a, bits: btoa(Array.from(bits, (b) => String.fromCharCode(b)).join('')) };
  };
  return JSON.stringify({ n: desenhar(176), g: desenhar(240), e: desenhar(304) }); // 22, 30 e 38 mm
}
