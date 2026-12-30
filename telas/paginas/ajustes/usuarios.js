// AJUSTES > USUÁRIOS (só o Admin)
import { html, useState, api, recado, PAPEIS, Acao, Campo, CampoUsuario, Lista, Janela, Confirmar } from '/base.js';
import { Icone } from '/icones.js';
import { Parte, Novo, Mudar } from '/paginas/ajustes/comum.js';

const FAZ = {
  admin: 'Faz tudo, inclusive usuários, aplicativos, nota fiscal e cópia de segurança.',
  gestor: 'Tudo do Atendente. Também vê relatórios, cuida do estoque e do cardápio, cancela vendas e muda ajustes.',
  atendente: 'Caixa, mesas, delivery e clientes.',
  garcom: 'Só lança pedidos nas mesas.',
  motoboy: 'Só vê os pedidos para entregar, com a rota, e marca o que entregou.',
  cozinha: 'Só vê o painel da cozinha e marca o que está fazendo e o que ficou pronto.',
};
const TIPOS = ['garcom', 'motoboy', 'cozinha', 'atendente', 'gestor', 'admin']; // na ordem em que aparecem na ficha

export function Usuarios({ a }) {
  const [aberto, abrir] = useState(null), [provisoria, mostrar] = useState(null); // provisoria: { nome, usuario, senha }
  const item = aberto === 'novo' ? null : aberto;
  return html`<${Parte} a=${a} botao=${html`<${Novo} abrir=${() => abrir('novo')}>Novo usuário<//>`}>
    <div class="aj-cartoes">${a.dados.funcionarios.map((u) => html`<div key=${u.id} class="cartao"><div class="linha" style="align-items:flex-start"><span class="aj-simbolo"><${Icone} nome="pessoa" /></span>
        <div class="cresce"><div class="forte">${u.nome}${u.id === a.eu.id && ' (você)'}</div><span class=${'etiqueta ' + ({ garcom: 'amarela', atendente: 'azul' }[u.papel] || 'verde')}>${PAPEIS[u.papel]}</span>
          <div style="margin-top:.4rem;overflow-wrap:anywhere">Usuário: <b>${u.usuario}</b></div><div class="suave" style="font-size:.92rem">${FAZ[u.papel]}</div>${!!u.trocar_pin && html`<div class="forte" style="color:var(--laranja);font-size:.92rem">Ainda não criou a própria senha.</div>`}</div></div>
      <${Mudar} nome=${u.nome} abrir=${() => abrir(u)} /></div>`)}</div>
    ${aberto && html`<${FichaUsuario} a=${a} item=${item} fechar=${() => abrir(null)} mostrar=${mostrar} />`}
    ${provisoria && html`<${Janela} titulo=${'Senha de ' + provisoria.nome} fechar=${() => mostrar(null)} pe=${html`<button type="button" class="botao grande largo" onClick=${() => mostrar(null)}>Já anotei</button>`}>
      <p>Anote e entregue para a pessoa. No Wi-Fi do restaurante, ela entra com estes dados e cria a própria senha.</p><p style="font-size:1.2rem;text-align:center;overflow-wrap:anywhere">Usuário: <b>${provisoria.usuario}</b></p><p class="total" style="font-size:3.4rem;text-align:center;letter-spacing:.2rem">${provisoria.senha}</p>
      <p class="aviso">Esta senha aparece só agora. Depois de fechar, não dá para ver de novo.</p><//>`}<//>`;
}

function FichaUsuario({ a, item, fechar, mostrar }) {
  const [nome, mudarNome] = useState(item?.nome || ''), [usuario, mudarUsuario] = useState(item?.usuario || ''), [papel, mudarPapel] = useState(item?.papel || 'garcom'), [erro, porErro] = useState(''), [pergunta, perguntar] = useState('');
  const souEu = item?.id === a.eu.id;
  const tentar = async (fazer) => { porErro(''); try { await fazer(); await a.recarregar(); fechar(); } catch (e) { porErro(e.message); } };
  const salvar = () => tentar(async () => {
    const r = await api('/usuarios', { id: item?.id, nome, usuario, papel });
    if (r.senha) mostrar(r); else recado('Salvo');
    if (souEu) await a.recarregarTudo(); // o nome aparece no topo da tela
  });
  return html`<${Janela} titulo=${item ? 'Mudar usuário' : 'Novo usuário'} fechar=${fechar} pe=${html`
      ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
      <div class="linha aj-janela-pe">${item && !souEu && html`<button type="button" class="botao perigo grande" onClick=${() => perguntar('apagar')}><${Icone} nome="lixo" t="1.1" />Apagar</button>`}
        <${Acao} classe="grande cresce" fazer=${salvar}>Salvar<//></div>`}>
    <${Campo} nome="Nome" valor=${nome} mudar=${mudarNome} maxlength="40" />
    <${CampoUsuario} ajuda=${item ? 'É o que a pessoa digita para entrar.' : 'É o que a pessoa digita para entrar. Vazio, usa o nome.'} valor=${usuario} mudar=${mudarUsuario} autocomplete="off" />
    ${souEu ? html`<p class="suave">Para mudar a sua senha, abra o assunto Sobre e minha senha.</p>` : html`<${Lista} nome="Tipo" ajuda=${FAZ[papel]} valor=${papel} mudar=${mudarPapel} opcoes=${TIPOS.map((k) => [k, PAPEIS[k]])} />`}
    ${item && !souEu && html`<button type="button" class="botao claro largo" onClick=${() => perguntar('senha')}><${Icone} nome="cadeado" t="1.1" />Esqueceu a senha: criar outra</button>`}
    ${pergunta === 'senha' && html`<${Confirmar} titulo="Criar outra senha?" texto=${`A senha atual de ${item.nome} deixa de funcionar agora.`} botao="Criar outra senha" fechar=${() => perguntar('')} fazer=${() => tentar(async () => mostrar(await api(`/usuarios/${item.id}/nova-senha`, {})))} />`}
    ${pergunta === 'apagar' && html`<${Confirmar} titulo="Apagar usuário?" texto=${`${item.nome} não vai mais conseguir entrar. As vendas que fez continuam guardadas.`} botao="Apagar" fechar=${() => perguntar('')} fazer=${() => tentar(async () => { await api('/usuarios/' + item.id, null, 'DELETE'); recado('Apagado'); })} />`}
  <//>`;
}
