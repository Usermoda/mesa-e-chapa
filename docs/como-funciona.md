# Como funciona

```
 celular do garçom ──┐  Wi-Fi
 caixa no Android ───┼────────► servidor (Node) ──► banco (SQLite, 1 arquivo)
 janela do Windows ──┘            │
                                  └──► impressora do caixa e da cozinha
```

O programa do Windows (Electron) liga um servidor na porta 8090. A janela do computador e os celulares abrem as **mesmas telas**.

- **Dinheiro** é guardado em centavos (número inteiro), para não haver erro de arredondamento.
- **O preço vem sempre do banco.** O celular só diz qual produto e quantos.
- **Chave única:** cada pedido, pagamento ou lançamento leva uma chave. Se o Wi-Fi cair e o celular repetir, o servidor reconhece e não grava duas vezes.
- **Número do pedido:** cada venda tem o `id`, único para sempre (vínculos, QR Code e histórico), e o `numero`, que as pessoas veem e que volta para 1 todo dia às 05:00 ou ao abrir o caixa. As regras estão em `servidor/sequencia.js`. Nas telas e no papel use sempre `v.rotulo`, nunca `v.id`: ele põe a data no pedido de uma sequência que já acabou, para não confundir com o novo de mesmo número. Para o cliente do cardápio online vai só `v.numero`. Mesa não gasta número.
- **Unidades:** num pedido de 2 X-Burger, cada um pode ter opções diferentes. Os iguais ficam na mesma linha e os diferentes saem separados na cozinha.
- **Telas:** a página nunca rola. Só o meio (`.tela-meio`) rola, e os botões principais ficam sempre à vista. Está explicado no começo de `telas/base.css`.
- **Impressão em fila:** se a impressora falhar, o papel fica guardado e o caixa imprime de novo.
- **Modelos de impressão:** as partes de cada papel, os tamanhos e a quebra de linha ficam em `telas/papel.js`. O servidor imprime e a tela mostra a prévia com esse mesmo arquivo, então os dois ficam iguais. O que a pessoa mudou fica na tabela `config` (`modelo_balcao`, `modelo_cozinha`, `modelo_motoboy`); vazio é o modelo padrão.
- **Nota na tela:** `telas/paginas/papel-na-tela.js` mostra a nota antes de imprimir. A tela manda `ver_nota` junto com a venda ou o pagamento, e aí o servidor não imprime sozinho. Desliga em Ajustes > Caixa.
- **Bebidas para não esquecer:** cada categoria tem "Destacar na entrega?" (coluna `destacar`; as de bebida já vêm ligadas). `servidor/destaque.js` acha os itens dela, e também a bebida que vem dentro de um combo, pelo nome do item ou da opção. A lista sai em faixa preta na comanda, na tela Entregas e no aplicativo do motoboy, que confere antes de sair. Na comanda é a parte `destaque`, que pode mudar de lugar ou ser desligada em Modelos de impressão.
- **Código na nota da entrega:** é um só, com o link `<endereço>/#levar-123`. O 123 é o `id` da venda, não o número da comanda. Lido no aplicativo do motoboy ou com a câmera do celular, marca o pedido para ele levar. O endereço é o da internet, se estiver ligado, ou o da rede do restaurante. Não leva nome, telefone nem endereço do cliente.
- **Estoque:** cada produto escolhe se controla. A venda baixa e o cancelamento devolve.
- **Custo:** `produtos.custo` é quanto custa uma unidade, em centavos, na média do que está guardado (por isso pode ter casas depois da vírgula). Vazio é "ninguém informou", diferente de zero. Só a entrada com valor muda a média. Cada item vendido guarda em `venda_itens.custo` o custo daquele dia, e cada movimento do estoque guarda quanto valeu. O custo é de cada loja, não vai para a filial, e só gestor e Admin recebem. As regras estão em `servidor/estoque.js`.
- **Relatório do estoque:** em Relatórios, aba Estoque (`telas/paginas/relatorio-estoque.js`). Item vendido sem custo conhecido fica fora do "sobrou" e aparece à parte, para não mostrar um lucro que não existe. O desconto da conta é dividido entre os itens. Taxa de entrega, serviço e taxas dos aplicativos não entram.
- **Painel da cozinha:** cada envio (tabela `envios`) é um cartão, com a etapa na coluna `cozinha`: fazer, fazendo, pronto e levado. Ele entra no painel no mesmo momento em que a comanda vai para a impressora, e funciona mesmo sem impressora. As regras estão em `servidor/cozinha.js` e a tela em `telas/paginas/cozinha.js`. O usuário do tipo Cozinha só vê essa tela.
- **Motoboy:** a rota fica guardada no celular e o que ele marca na rua chega quando volta o Wi-Fi. Veja [motoboy.md](motoboy.md).
- **Acesso:** usuário, hash da senha (scrypt), limite de tentativas e o que chega pela internet ficam em `servidor/acesso.js`. A coluna `pin_hash` guarda o hash, no formato novo ou no antigo.
- **Internet:** o túnel do Cloudflare entrega tudo como se viesse deste computador. Use sempre `local(req)` e `daInternet(req)`, nunca só o endereço IP. Veja [internet.md](internet.md).
- **Cardápio online:** os clientes usam outro servidor, na porta 8091, que só entrega o que está na lista de `servidor/publico.js`. Nunca acrescente rota interna ali. Os avisos no celular do cliente saem de `servidor/avisos-celular.js`, que só manda para os endereços da lista `CORREIOS`. Veja [cardapio-online.md](cardapio-online.md).
- **Matriz e filiais:** `servidor/lojas.js`. Cada loja tem o próprio servidor, e é sempre a filial que chama a matriz. **Terminal:** `electron/terminal.js`. Veja [filiais.md](filiais.md).
- **Mudar o banco:** acrescente um item no fim de `MIGRACOES`, em `servidor/banco.js`. Nunca mude os antigos depois de publicar.
- **Nome e cor do programa:** `marca.json`. O nome também aparece em `package.json` e em `android/`.

## O que está pronto, mas desligado
| Parte | Situação |
|---|---|
| Nota fiscal | Cada venda paga guarda os dados. Nada é enviado. Falta escolher o emissor e o contador conferir os códigos |
| iFood e 99Food (pedidos e copiar o cardápio) | Testados só com um servidor de mentira. Faltam credenciais e homologação. Veja [integracoes.md](integracoes.md) |
| Zé Delivery | Em espera: só guarda os dados de acesso |
| Uber Direct | Só guarda os dados de acesso |
| Termos de uso | O aceite está programado em `servidor/termos.js`, esperando o texto final |
| Licença | Pronta em `servidor/licenca.js` e em **Ajustes > Licença**. Desligada até preencher `servidor/licencas.json`. Veja [licenca.md](licenca.md) |

## Atalhos de teclado

Tudo passa por `telas/atalhos.js`. Para dar um atalho a um botão, basta escrever `data-tecla="Alt+L"` nele: a tecla aparece no próprio botão e na janela **Atalhos** (Alt+H). `F1` a `F9` trocam de tela (objeto `TECLA`, em `telas/app.js`), `F10` aperta o botão principal, `Enter` confirma a janela aberta e as setas andam entre os botões. As teclas só aparecem em telas largas com mouse.

## Mesas juntas

A conta fica em uma mesa só (`vendas.mesa`). As outras ficam em `mesas_juntas`, ligadas à mesma venda, e pedir em qualquer uma cai nessa conta. Quando a conta é paga ou cancelada, elas ficam livres sozinhas, porque só vale a ligação com venda aberta.

## Fidelidade e cupons

As regras ficam todas em `servidor/fidelidade.js`. A tela só mostra o que esse arquivo responde.

- **Campanha** (tabela `campanhas`): "a cada N pedidos, o cliente ganha um prêmio". Cada pedido pago, com cliente, vira uma linha em `fidelidade_pedidos`. Pedido de iFood e 99Food não conta.
- **Prêmio é um cupom** (tabela `cupons`) com dono (`cliente_id`), que vale uma vez. Assim só existe uma conta de desconto, a função `calcular`.
- **Conferir um código:** `fidelidade.conferir({ codigo, cliente_id, tipo, subtotal, taxa, itens })` devolve `{ cupom_id, codigo, nome, texto, desconto }` ou para com um `Aviso` pronto para mostrar. Cupom de outra pessoa responde igual a cupom que não existe. `fidelidade.doCliente(id)` diz quantos pedidos faltam e quais prêmios ele tem.
- **Na venda:** `POST /api/vendas` aceita `cupom` com o código, e o servidor confere de novo dentro da mesma transação. A regra é copiada para `vendas.cupom_regra`, então mudar o cupom não mexe em conta aberta. O desconto do cupom (`v.cupom.desconto`) é separado do desconto dado à mão (`v.desconto`). Entra um cupom por venda.
- **Cancelar** devolve o cupom sozinho, porque o uso é contado pelas vendas que não foram canceladas.
- **Quem chamar:** o programa sugere e prepara a mensagem, mas não envia nada. Ele abre `https://wa.me/...` e a pessoa envia. Só aparece quem **autorizou** receber ofertas: o cliente marca no cardápio online, ou o atendente marca no cadastro depois de perguntar. Ninguém vem marcado. Quem responder que não quer mais deve ser desmarcado na ficha e sai da lista.
- Sem campanha nem cupom ligado, o caixa e o delivery não mostram nenhum botão a mais (`config.fidelidade`).

## Telas sempre atualizadas
O servidor avisa todas as telas quando algo muda (`/api/eventos`) e manda um sinal a cada 15 segundos. Celular que dormiu ou perdeu a rede pode ficar sem o aviso; por isso, em `telas/app.js`, a tela busca tudo de novo quando o sinal some por 20 segundos ou quando a pessoa volta para o programa.

O pedido da mesa que ainda não foi enviado fica guardado no aparelho por 2 horas. Se o celular recarregar o programa, ele volta, e enviar de novo não repete o pedido.
