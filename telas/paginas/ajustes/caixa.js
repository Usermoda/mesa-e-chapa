// AJUSTES > CAIXA
import { html, centavos, paraCampo, Campo, CampoDinheiro } from '/base.js';
import { Parte, Salvar, Liga } from '/paginas/ajustes/comum.js';

export function AjustesCaixa({ a }) {
  // Na tela o valor é "500,00". No banco é 50000 centavos. Vazio = não avisar.
  const retiradaSalva = paraCampo(Number(a.cfg.avisar_retirada));
  const converter = { avisar_retirada: (t) => { const c = t.trim() ? centavos(t) : 0; if (c === null) throw new Error('Avisar para retirar dinheiro: digite um valor, como 500,00.'); return c; } };
  return html`<${Parte} a=${a} pe=${html`<${Salvar} a=${a} converter=${converter} />`}>
    <div class="aj-blocos">
      <div class="cartao coluna aj-ligas"><h3>Abrir e fechar</h3>
        <${Liga} a=${a} chave="pedir_inicial" nome="Perguntar o dinheiro inicial" ajuda="Ao abrir o caixa, pergunta quanto tem na gaveta." />
        <${Liga} a=${a} chave="fechamento_cego" nome="Esconder o valor na hora de fechar" ajuda="O atendente conta o dinheiro sem ver quanto deveria ter." />
        <div><${CampoDinheiro} nome="Avisar para retirar dinheiro acima de (R$)" ajuda="Coloque 0 para não avisar." valor=${a.valor('avisar_retirada', retiradaSalva)} mudar=${(v) => a.mudar('avisar_retirada', v, retiradaSalva)} /></div></div>
      <div class="cartao coluna aj-ligas"><h3>Na hora de receber</h3>
        <${Liga} a=${a} chave="comprovante_auto" nome="Imprimir o comprovante sozinho" ajuda="Logo depois de receber o pagamento." />
        <${Liga} a=${a} chave="ver_nota" nome="Ver a nota antes de imprimir" ajuda="Mostra na tela como a nota vai sair. Enter imprime e Esc fecha sem imprimir." />
        <${Liga} a=${a} chave="abrir_gaveta" nome="Abrir a gaveta sozinha" ajuda="Quando o pagamento é em dinheiro e o comprovante sai sozinho." />
        <${Liga} a=${a} chave="fiscal_pedir_cpf" nome="Perguntar o CPF ao cliente" /></div>
      <div class="cartao coluna"><h3>Taxa e desconto</h3>
        <${Campo} nome="Taxa de serviço nas mesas (%)" ajuda="Coloque 0 para não cobrar. O cliente pode pedir para tirar." inputmode="numeric" maxlength="2" valor=${a.valor('servico_pct')} mudar=${(v) => a.mudar('servico_pct', v)} />
        <${Campo} nome="Desconto máximo do atendente (%)" ajuda="Acima disso, só o Gestor ou o Admin." inputmode="numeric" maxlength="3" valor=${a.valor('desconto_max')} mudar=${(v) => a.mudar('desconto_max', v)} /></div>
      <div class="cartao coluna"><h3>Estoque</h3>
        <${Liga} a=${a} chave="estoque_bloquear" nome="Não vender o que acabou" ajuda="Vale para os produtos com controle de estoque." /></div>
    </div><//>`;
}
