// AJUSTES > SOBRE E MINHA SENHA
import { html, useState, useEffect, useApp, useDados, api, recado, Acao, CampoUsuario, CampoSenha, REGRA_SENHA, problemaSenha, Janela } from '/base.js';
import { Icone } from '/icones.js';
import { Parte } from '/paginas/ajustes/comum.js';

export function Sobre({ a }) {
  const { inicio, config } = useApp(), [aberta, abrir] = useState(false), [licencas, mostrar] = useState('');
  return html`<${Parte} a=${a}><div class="aj-blocos">
      <div class="cartao coluna"><h3>Minha senha</h3><p>Você entrou como <b>${a.eu.nome}</b>. O seu usuário é <b>${a.eu.usuario}</b>.</p>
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
  const { eu, recarregarTudo } = useApp();
  const [f, mudar] = useState({ usuario: eu.usuario, atual: '', senha: '', outra: '' }), [erro, porErro] = useState('');
  const m = (campo) => (v) => mudar((x) => ({ ...x, [campo]: v }));
  const salvar = async () => {
    const problema = f.atual ? problemaSenha(f.senha, f.outra) : 'Digite a sua senha atual.';
    porErro(problema); if (problema) return;
    try { await api('/minha-senha', { usuario: f.usuario, atual: f.atual, senha: f.senha }); await recarregarTudo(); recado('Senha mudada'); fechar(); } catch (e) { porErro(e.message); }
  };
  return html`<${Janela} titulo="Mudar minha senha" fechar=${fechar} pe=${html`
      ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}<${Acao} classe="grande largo" fazer=${salvar}>Mudar a senha<//>`}>
    <${CampoUsuario} valor=${f.usuario} mudar=${m('usuario')} /><${CampoSenha} nome="Senha atual" valor=${f.atual} mudar=${m('atual')} autocomplete="current-password" />
    <${CampoSenha} nome="Senha nova" ajuda=${REGRA_SENHA} valor=${f.senha} mudar=${m('senha')} /><${CampoSenha} nome="Digite de novo" valor=${f.outra} mudar=${m('outra')} /><//>`;
}
