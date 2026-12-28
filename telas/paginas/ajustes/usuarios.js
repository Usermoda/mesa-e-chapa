// AJUSTES > USUÁRIOS (só o Admin)
import { html, useState, api, recado, PAPEIS, Acao, Campo, Lista, Janela, Confirmar } from '/base.js';

const FAZ = {
  admin: 'Faz tudo, inclusive usuários, aplicativos, nota fiscal e cópia de segurança.',
  gestor: 'Tudo do Atendente. Também vê relatórios, cuida do estoque e do cardápio, cancela vendas e muda ajustes.',
  atendente: 'Caixa, balcão, delivery, clientes e mesas.',
  garcom: 'Só lança pedidos nas mesas.',
  motoboy: 'Só vê os pedidos para entregar, com a rota, e marca o que entregou.',
};

export function Usuarios({ a }) {
  const [aberto, abrir] = useState(null), [provisoria, mostrar] = useState(null); // provisoria: { nome, pin }
  const item = aberto === 'novo' ? null : aberto;
  return html`<h2>Quem usa o sistema?</h2>
    <button type="button" class="botao grande" onClick=${() => abrir('novo')}>Cadastrar um usuário</button>
    ${a.dados.funcionarios.map((u) => html`<div key=${u.id} class="aj-item linha quebra"><div class="cresce" style="flex-basis:12rem"><div class="forte" style="font-size:1.2rem">${u.nome}${u.id === a.eu.id && ' (você)'}</div><div class="suave">${FAZ[u.papel]}</div>${!!u.trocar_pin && html`<div class="suave">Ainda não criou a própria senha.</div>`}</div>
      <span class=${'etiqueta ' + ({ garcom: 'amarela', atendente: 'azul' }[u.papel] || '')}>${PAPEIS[u.papel]}</span><button type="button" class="botao claro" aria-label=${'Mudar ' + u.nome} onClick=${() => abrir(u)}>Mudar</button></div>`)}
    ${aberto && html`<${FichaUsuario} a=${a} item=${item} fechar=${() => abrir(null)} mostrar=${mostrar} />`}
    ${provisoria && html`<${Janela} titulo=${'Senha de ' + provisoria.nome} fechar=${() => mostrar(null)}>
      <p>Anote e entregue para a pessoa. Ao entrar, ela cria a própria senha.</p><p class="total" style="font-size:3.4rem;text-align:center;letter-spacing:.3rem">${provisoria.pin}</p>
      <p class="aviso">Esta senha aparece só agora. Depois de fechar, não dá para ver de novo.</p><button type="button" class="botao grande largo" onClick=${() => mostrar(null)}>Já anotei</button><//>`}`;
}

function FichaUsuario({ a, item, fechar, mostrar }) {
  const [nome, mudarNome] = useState(item?.nome || ''), [papel, mudarPapel] = useState(item?.papel || 'garcom'), [erro, porErro] = useState(''), [pergunta, perguntar] = useState('');
  const souEu = item?.id === a.eu.id;
  const tentar = async (fazer) => { porErro(''); try { await fazer(); await a.recarregar(); fechar(); } catch (e) { porErro(e.message); } };
  const salvar = () => tentar(async () => {
    const r = await api('/usuarios', { id: item?.id, nome, papel });
    if (r.pin) mostrar(r); else recado('Salvo');
    if (souEu) await a.recarregarTudo(); // o nome aparece no topo da tela
  });
  return html`<${Janela} titulo=${item ? 'Mudar usuário' : 'Novo usuário'} fechar=${fechar}>
    <${Campo} nome="Nome" valor=${nome} mudar=${mudarNome} maxlength="40" />
    ${souEu ? html`<p class="suave">Para mudar a sua senha, abra o assunto Sobre e minha senha.</p>` : html`<${Lista} nome="Tipo" ajuda=${FAZ[papel]} valor=${papel} mudar=${mudarPapel} opcoes=${['garcom', 'motoboy', 'atendente', 'gestor', 'admin'].map((k) => [k, PAPEIS[k]])} />`}
    ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
    <${Acao} classe="grande largo" fazer=${salvar}>Salvar<//>
    ${item && !souEu && html`<button type="button" class="botao claro largo" onClick=${() => perguntar('senha')}>Esqueceu a senha: criar outra</button><button type="button" class="botao perigo largo" onClick=${() => perguntar('apagar')}>Apagar</button>`}
    ${pergunta === 'senha' && html`<${Confirmar} titulo="Criar outra senha?" texto=${`A senha atual de ${item.nome} deixa de funcionar agora.`} botao="Criar outra senha" fechar=${() => perguntar('')} fazer=${() => tentar(async () => mostrar(await api(`/usuarios/${item.id}/nova-senha`, {})))} />`}
    ${pergunta === 'apagar' && html`<${Confirmar} titulo="Apagar usuário?" texto=${`${item.nome} não vai mais conseguir entrar. As vendas que fez continuam guardadas.`} botao="Apagar" fechar=${() => perguntar('')} fazer=${() => tentar(async () => { await api('/usuarios/' + item.id, null, 'DELETE'); recado('Apagado'); })} />`}
  <//>`;
}
