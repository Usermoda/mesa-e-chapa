// Peças que vários assuntos dos Ajustes usam
import { html, useState, api, recado, Acao, SimNao, Janela, Confirmar } from '/base.js';

// Botão Salvar, sempre visível embaixo
export const Salvar = ({ a, converter }) => html`<div class="aj-salvar"><${Acao} classe="grande largo" disabled=${!a.falta} fazer=${() => a.salvar(converter)}>${a.falta ? 'Salvar' : 'Tudo salvo'}<//></div>`;

// Um ajuste de sim ou não
export const Liga = ({ a, chave, nome, ajuda }) => html`<div class="aj-item"><${SimNao} nome=${nome} ajuda=${ajuda} valor=${a.valor(chave) === '1'} mudar=${(v) => a.mudar(chave, v ? '1' : '0')} /></div>`;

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
export function Ficha({ a, titulo, tabela, item, inicial, campos, montar = (f) => f, gravar, apagar, fechar }) {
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
    if (!item || Object.keys(corpo).length) {
      await (gravar ? gravar(corpo) : api(`/cadastro/${tabela}${item ? '/' + item.id : ''}`, corpo));
      await a.recarregar();
    }
    recado('Salvo'); fechar();
  });
  return html`<${Janela} titulo=${titulo} fechar=${fechar}>
    ${campos(f, m)}
    ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
    <${Acao} classe="grande largo" fazer=${salvar}>Salvar<//>
    ${item && apagar && html`<button type="button" class="botao perigo largo" onClick=${() => perguntar(true)}>Apagar</button>`}
    ${apagando && html`<${Confirmar} titulo="Apagar?" texto=${apagar} botao="Apagar" fechar=${() => perguntar(false)}
      fazer=${() => tentar(async () => { await api(`/cadastro/${tabela}/${item.id}`, null, 'DELETE'); await a.recarregar(); recado('Apagado'); fechar(); })} />`}
  <//>`;
}
