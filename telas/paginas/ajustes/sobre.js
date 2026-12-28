// AJUSTES > SOBRE E MINHA SENHA
import { html, useState, useEffect, useApp, useDados, api, recado, Acao, Campo, Janela } from '/base.js';

export function Sobre({ a }) {
  const { inicio, config } = useApp(), [aberta, abrir] = useState(false), [licencas, mostrar] = useState('');
  return html`<h2>Minha senha</h2><p>Você entrou como <b>${a.eu.nome}</b>.</p>
    <div><button type="button" class="botao grande" onClick=${() => abrir(true)}>Mudar minha senha</button></div>
    <h2>Sobre o programa</h2>
    <div class="aj-item coluna"><div><div class="forte" style="font-size:1.2rem">${config.nome_programa}</div><div>Versão ${inicio.versao}</div></div><p>Licença: ${inicio.licenca.texto}</p></div>
    ${a.eu.papel === 'admin' && html`<${Atualizacao} />`}
    <${Acao} classe="claro" style="align-self:flex-start" fazer=${async () => {
      const r = await fetch('/licencas.txt'); if (!r.ok) throw new Error('Não consegui abrir. Tente de novo.'); mostrar(await r.text());
    }}>Programas de terceiros usados aqui<//>
    ${licencas && html`<${Janela} titulo="Programas de terceiros" largura="50rem" fechar=${() => mostrar('')}><div style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:.9rem">${licencas}</div><//>`}
    ${aberta && html`<${MinhaSenha} fechar=${() => abrir(false)} />`}`;
}

function Atualizacao() {
  const { dados, erro, recarregar } = useDados('/atualizacao');
  useEffect(() => { const r = setInterval(recarregar, 3000); return () => clearInterval(r); }, []); // para ver o andamento
  return html`<div class="aj-item coluna"><h3>Atualização</h3><p role="status">${dados?.texto || erro || 'Verificando...'}</p>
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
  return html`<${Janela} titulo="Mudar minha senha" fechar=${fechar}>
    <${Campo} nome="Senha nova" ajuda="De 4 a 8 números." valor=${pin} mudar=${mudar} ...${campo} /><${Campo} nome="Digite de novo" valor=${outra} mudar=${repetir} ...${campo} />
    ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}<${Acao} classe="grande largo" fazer=${salvar}>Mudar a senha<//><//>`;
}
