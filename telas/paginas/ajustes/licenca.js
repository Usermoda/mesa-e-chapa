// AJUSTES > LICENÇA (só o Admin). As regras ficam em servidor/licenca.js
import { html, useState, useApp, useDados, api, recado, Acao, Campo, Janela, Espera, dataHora } from '/base.js';
import { Icone } from '/icones.js';
import { Parte } from '/paginas/ajustes/comum.js';

const data = (d) => d.split('-').reverse().join('/');

export function Licenca({ a }) {
  const { dados: d, erro, recarregar } = useDados('/licenca'), { recarregarTudo } = useApp(), [janela, abrir] = useState('');
  const mandar = async (rota, corpo, aviso) => { try { await api(rota, corpo); recado(aviso); } finally { await Promise.all([recarregar(), recarregarTudo()]); } };
  if (!d) return html`<${Parte} a=${a}><${Espera} erro=${erro} /><//>`;
  const l = d.licenca;
  return html`<${Parte} a=${a}>
    ${d.lembrete && d.ligado && html`<p class="aviso" role="status">${d.lembrete}</p>`}
    ${d.problema && html`<p class="aviso erro" role="alert">${d.problema}</p>`}
    <div class="aj-blocos">
      ${!l && d.ligado && html`<${Ativar} mandar=${mandar} semInternet=${() => abrir('arquivo')} />`}
      ${l && html`<div class="cartao coluna"><div class="linha entre"><h3>${l.cliente}</h3><${Situacao} l=${l} /></div>
        <p>Licença ${l.tipo === 'teste' ? `de teste, até ${data(l.vence)}` : 'vitalícia'} · ${l.plano}</p><p class="suave">Loja: ${l.loja}<br />Código: ${l.codigo}</p>
        ${l.mensalidade_ate && html`<p>Mensalidade paga até ${data(l.mensalidade_ate)}</p>`}${l.suporte_ate && html`<p>Suporte até ${data(l.suporte_ate)}</p>`}
        <${Acao} classe="claro" fazer=${() => mandar('/licenca/conferir', {}, 'Licença conferida')}><${Icone} nome="trocar" t="1.1" />Conferir agora<//>
        <p class="suave">${d.conferida_em ? `Conferida em ${dataHora(d.conferida_em)}. ` : ''}O programa confere sozinho uma vez por dia.</p>
        <button type="button" class="botao claro" onClick=${() => abrir('arquivo')}>Usar outro código ou arquivo</button></div>`}
      ${l && html`<div class="cartao coluna"><h3>O que está incluído</h3>
        <p class="linha"><${Icone} nome="certo" />Mesas, caixa, cozinha e delivery</p>
        ${l.modulos.map((m) => html`<p key=${m.chave} class=${'linha' + (m.tem ? '' : ' suave')}><${Icone} nome=${m.tem ? 'certo' : 'menos'} /><span class="cresce">${m.nome}${m.parou ? ': parado, falta a mensalidade' : m.tem ? '' : ': não incluído'}</span></p>`)}</div>`}
      ${d.teste && html`<${LigarTeste} d=${d} mandar=${mandar} />`}
    </div>
    ${janela && html`<${Arquivo} pc=${d.pc} mandar=${mandar} fechar=${() => abrir('')} />`}<//>`;
}

const Situacao = ({ l }) => { const hoje = new Date().toLocaleDateString('sv-SE'), ruim = l.suspensa ? 'Suspensa' : l.vence && l.vence < hoje ? 'Teste acabou' : ''; return html`<span class=${'etiqueta ' + (ruim ? 'amarela' : 'verde')}>${ruim || 'Ativa'}</span>`; };

function Ativar({ mandar, semInternet }) {
  const [codigo, mudar] = useState(''), [erro, porErro] = useState('');
  return html`<div class="cartao coluna"><h3>Ativar a licença</h3>
    <${Campo} nome="Código da licença" ajuda="Você recebeu na compra. Pode copiar e colar." placeholder="MEC-0000-0000-0000" autocomplete="off" autocapitalize="characters" spellcheck="false" valor=${codigo} mudar=${mudar} />
    ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
    <${Acao} classe="grande largo" fazer=${async () => { porErro(''); try { await mandar('/licenca', { codigo }, 'Licença ativada'); } catch (e) { porErro(e.message); } }}>Ativar<//>
    <button type="button" class="botao claro" onClick=${semInternet}>Estou sem internet</button></div>`;
}

// Sem internet: a pessoa passa o número do computador e recebe um arquivo. Também aceita outro código
function Arquivo({ pc, mandar, fechar }) {
  const [t, mudar] = useState(''), [erro, porErro] = useState('');
  const ler = async (arquivo) => { if (!arquivo) return; porErro(''); if (arquivo.size > 20_000) porErro('Este arquivo não é uma licença.'); else mudar((await arquivo.text()).trim()); };
  return html`<${Janela} titulo="Código ou arquivo da licença" fechar=${fechar} pe=${html`${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
      <${Acao} classe="grande largo" fazer=${async () => { porErro(''); try { await mandar('/licenca', { codigo: t }, 'Licença ativada'); fechar(); } catch (e) { porErro(e.message); } }}>Ativar<//>`}>
    <p>Sem internet neste computador? Mande este número a quem vendeu o programa. Você recebe um arquivo para abrir aqui.</p>
    <p class="cartao forte" style="font-size:1.3rem;text-align:center;user-select:all">${pc}</p>
    <label class="campo">Arquivo da licença<input type="file" accept=".lic,.txt" onChange=${(e) => ler(e.target.files[0])} /></label>
    <${Campo} nome="Ou cole aqui o código ou o texto recebido" autocomplete="off" spellcheck="false" valor=${t} mudar=${mudar} /><//>`;
}

// Só aparece no teste online: diz qual gerenciador de teste este programa usa
function LigarTeste({ d, mandar }) {
  const [t, mudar] = useState(''), [erro, porErro] = useState('');
  return html`<div class="cartao coluna"><h3>Só no teste: ligar ao gerenciador</h3>
    <p class="suave">${d.servidor ? `Ligado a ${d.servidor}` : 'No gerenciador de teste, abra Ajustes, toque em Copiar ligação e cole aqui.'}</p>
    <${Campo} nome="Ligação do gerenciador" autocomplete="off" spellcheck="false" valor=${t} mudar=${mudar} />
    ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
    <${Acao} classe=${d.servidor ? 'claro' : ''} fazer=${async () => { porErro(''); try { await mandar('/licenca/teste', { ligacao: t }, 'Ligado ao gerenciador'); mudar(''); } catch (e) { porErro(e.message); } }}>Ligar<//></div>`;
}
