// AJUSTES > SOBRE E MINHA SENHA
import { html, useState, useEffect, useApp, useDados, api, recado, Acao, Campo, Janela } from '/base.js';
import { Icone } from '/icones.js';
import { Parte } from '/paginas/ajustes/comum.js';

export function Sobre({ a }) {
  const { inicio, config } = useApp(), [aberta, abrir] = useState(false), [licencas, mostrar] = useState('');
  return html`<${Parte} a=${a}><div class="aj-blocos">
      <div class="cartao coluna"><h3>Minha senha</h3><p>Você entrou como <b>${a.eu.nome}</b>.</p>
        <button type="button" class="botao" onClick=${() => abrir(true)}><${Icone} nome="cadeado" t="1.15" />Mudar minha senha</button></div>
      <div class="cartao coluna"><h3>${config.nome_programa}</h3><p>Versão ${inicio.versao}</p><p>Licença: ${inicio.licenca.texto}</p>
        <${Acao} classe="claro" fazer=${async () => {
          const r = await fetch('/licencas.txt'); if (!r.ok) throw new Error('Não consegui abrir. Tente de novo.'); mostrar(await r.text());
        }}>Programas de terceiros usados aqui<//></div>
      ${a.eu.papel === 'admin' && html`<${Atualizacao} />`}
    </div>
    ${licencas && html`<${Janela} titulo="Programas de terceiros" largura="50rem" fechar=${() => mostrar('')}><div style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:.9rem">${licencas}</div><//>`}
    ${aberta && html`<${MinhaSenha} fechar=${() => abrir(false)} />`}<//>`;
}

function Atualizacao() {
  const { dados, erro, recarregar } = useDados('/atualizacao');
  useEffect(() => { const r = setInterval(recarregar, 3000); return () => clearInterval(r); }, []); // para ver o andamento
  return html`<div class="cartao coluna"><h3>Atualização</h3><p role="status">${dados?.texto || erro || 'Verificando...'}</p>
    <${Acao} classe="claro" fazer=${async () => { await api('/atualizacao', {}); await recarregar(); }}>Procurar atualização<//></div>`;
}

function MinhaSenha({ fechar }) {
  const [pin, mudar] = useState(''), [outra, repetir] = useState(''), [erro, porErro] = useState('');
  const salvar = async () => {
    porErro('');
    try {
      if (!/^\d{4,8}$/.test(pin)) throw new Error('A senha precisa ter de 4 a 8 números.');
      if (pin !== outra) throw new Error('As duas senhas estão diferentes. Digite de novo.');
      await api('/minha-senha', { pin }); recado('Senha mudada'); fechar();
    } catch (e) { porErro(/provisória/.test(e.message) ? 'Escolha uma senha diferente da atual.' : e.message); }
  };
  const campo = { type: 'password', inputmode: 'numeric', autocomplete: 'new-password', maxlength: 8 };
  return html`<${Janela} titulo="Mudar minha senha" fechar=${fechar} pe=${html`
      ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}<${Acao} classe="grande largo" fazer=${salvar}>Mudar a senha<//>`}>
    <${Campo} nome="Senha nova" ajuda="De 4 a 8 números." valor=${pin} mudar=${mudar} ...${campo} /><${Campo} nome="Digite de novo" valor=${outra} mudar=${repetir} ...${campo} /><//>`;
}
