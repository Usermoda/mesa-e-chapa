// AJUSTES > CÓPIA DE SEGURANÇA (só o Admin)
import { html, useState, api, recado, Acao, Campo, SimNao, Janela } from '/base.js';
import { Icone } from '/icones.js';
import { Parte, apiSemPressa } from '/paginas/ajustes/comum.js';

export function Copia({ a }) {
  const { copia } = a.dados, fora = a.cfg.pasta_copia, [aberta, abrir] = useState(false), [feita, mostrar] = useState(null);
  return html`<${Parte} a=${a} botao=${html`<${Acao} fazer=${async () => { mostrar(null); mostrar(await api('/copia', {})); recado('Cópia feita'); }}><${Icone} nome="copia" t="1.15" />Fazer uma cópia agora<//>`}>
    <p>É uma cópia de tudo: vendas, clientes e cardápio. O programa faz uma por dia, sozinho.</p>
    ${feita && html`<div class="cartao linha" role="status"><span class="aj-simbolo"><${Icone} nome="certo" /></span><div class="cresce"><b>Cópia feita.</b><div class="suave">${feita.fora ? `Neste computador e em: ${feita.fora}` : 'Ficou só neste computador.'}</div></div></div>`}
    <div class="aj-blocos">
      <div class="cartao coluna"><h3>Fora deste computador</h3>
        ${fora && copia.tem_senha ? html`<p class="suave">Também vai para esta pasta, protegida com a sua senha:</p><p class="forte">${fora}</p>` : html`<p class="aviso">Se este computador estragar ou for roubado, você perde tudo. Escolha um pendrive ou uma pasta de nuvem, como Google Drive ou OneDrive.</p>`}
        ${copia.no_programa ? html`<button type="button" class="botao claro" onClick=${() => abrir(true)}>${fora ? 'Trocar pasta ou senha' : 'Escolher a pasta'}</button>` : html`<p class="suave">Para escolher a pasta, abra o programa no computador principal.</p>`}</div>
      <div class="cartao coluna"><h3>Neste computador</h3><p class="suave">Ficam as 30 últimas cópias, nesta pasta:</p><p class="forte">${copia.pasta || 'Aparece no programa instalado.'}</p></div>
    </div>
    ${aberta && html`<${Destino} a=${a} fechar=${() => abrir(false)} mostrar=${mostrar} />`}<//>`;
}

function Destino({ a, fechar, mostrar }) {
  const [senha, mudar] = useState(''), [outra, repetir] = useState(''), [anotei, anotar] = useState(false), [erro, porErro] = useState('');
  const fazer = async () => {
    porErro('');
    try {
      if (senha.trim().length < 8) throw new Error('Use pelo menos 8 letras ou números.');
      if (senha !== outra) throw new Error('As duas senhas estão diferentes. Digite de novo.');
      if (!anotei) throw new Error('Anote a senha num papel e depois toque em Sim.');
      mostrar(await apiSemPressa('/copia/destino', { senha })); await a.recarregar(); recado('Cópia feita na pasta escolhida'); fechar();
    } catch (e) { porErro(e.message); }
  };
  return html`<${Janela} titulo="Cópia fora do computador" fechar=${fechar} pe=${html`
      ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
      <${Acao} classe="grande largo" fazer=${fazer}>Escolher a pasta<//><p class="suave">A janela para escolher a pasta abre no computador principal.</p>`}>
    <p>Crie uma senha para proteger a cópia. Ela não é a senha de entrar no programa.</p>
    <p class="aviso erro">Atenção: sem esta senha NÃO dá para recuperar a cópia. Ninguém consegue descobrir, nem quem fez o programa. Anote num papel e guarde fora daqui.</p>
    <${Campo} nome="Senha da cópia" ajuda="Pelo menos 8 letras ou números." type="password" autocomplete="new-password" maxlength="100" valor=${senha} mudar=${mudar} />
    <${Campo} nome="Digite a senha de novo" type="password" autocomplete="new-password" maxlength="100" valor=${outra} mudar=${repetir} />
    <${SimNao} nome="Já anotei a senha num papel" valor=${anotei} mudar=${anotar} />
  <//>`;
}
