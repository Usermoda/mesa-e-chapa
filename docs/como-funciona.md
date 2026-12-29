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
- **Unidades:** num pedido de 2 X-Burger, cada um pode ter opções diferentes. Os iguais ficam na mesma linha e os diferentes saem separados na cozinha.
- **Telas:** a página nunca rola. Só o meio (`.tela-meio`) rola, e os botões principais ficam sempre à vista. Está explicado no começo de `telas/base.css`.
- **Impressão em fila:** se a impressora falhar, o papel fica guardado e o caixa imprime de novo.
- **Modelos de impressão:** as partes de cada papel, os tamanhos e a quebra de linha ficam em `telas/papel.js`. O servidor imprime e a tela mostra a prévia com esse mesmo arquivo, então os dois ficam iguais. O que a pessoa mudou fica na tabela `config` (`modelo_balcao`, `modelo_cozinha`, `modelo_motoboy`); vazio é o modelo padrão.
- **Nota na tela:** `telas/paginas/papel-na-tela.js` mostra a nota antes de imprimir. A tela manda `ver_nota` junto com a venda ou o pagamento, e aí o servidor não imprime sozinho. Desliga em Ajustes > Caixa.
- **Código na nota da entrega:** é um só, com o link `<endereço>/#levar-123`. Lido no aplicativo do motoboy ou com a câmera do celular, marca o pedido para ele levar. O endereço é o da internet, se estiver ligado, ou o da rede do restaurante. Não leva nome, telefone nem endereço do cliente.
- **Estoque:** cada produto escolhe se controla. A venda baixa e o cancelamento devolve.
- **Motoboy:** a rota fica guardada no celular e o que ele marca na rua chega quando volta o Wi-Fi. Veja [motoboy.md](motoboy.md).
- **Acesso:** usuário, hash da senha (scrypt), limite de tentativas e o que chega pela internet ficam em `servidor/acesso.js`. A coluna `pin_hash` guarda o hash, no formato novo ou no antigo.
- **Internet:** o túnel do Cloudflare entrega tudo como se viesse deste computador. Use sempre `local(req)` e `daInternet(req)`, nunca só o endereço IP. Veja [internet.md](internet.md).
- **Mudar o banco:** acrescente um item no fim de `MIGRACOES`, em `servidor/banco.js`. Nunca mude os antigos depois de publicar.
- **Nome e cor do programa:** `marca.json`. O nome também aparece em `package.json` e em `android/`.

## O que está pronto, mas desligado
| Parte | Situação |
|---|---|
| Nota fiscal | Cada venda paga guarda os dados. Nada é enviado. Falta escolher o emissor e o contador conferir os códigos |
| iFood e 99Food | Testados só com um servidor de mentira. Faltam credenciais, homologação e conferir os endereços na documentação oficial |
| Uber Direct | Só guarda os dados de acesso |
| Termos de uso | O aceite está programado em `servidor/termos.js`, esperando o texto final |
| Licença | Lugar reservado em `servidor/licenca.js`. Nada é bloqueado |

## Atalhos de teclado

Tudo passa por `telas/atalhos.js`. Para dar um atalho a um botão, basta escrever `data-tecla="Alt+L"` nele: a tecla aparece no próprio botão e na janela **Atalhos** (Alt+H). `F1` a `F9` trocam de tela (objeto `TECLA`, em `telas/app.js`), `F10` aperta o botão principal, `Enter` confirma a janela aberta e as setas andam entre os botões. As teclas só aparecem em telas largas com mouse.

## Mesas juntas

A conta fica em uma mesa só (`vendas.mesa`). As outras ficam em `mesas_juntas`, ligadas à mesma venda, e pedir em qualquer uma cai nessa conta. Quando a conta é paga ou cancelada, elas ficam livres sozinhas, porque só vale a ligação com venda aberta.

## Telas sempre atualizadas
O servidor avisa todas as telas quando algo muda (`/api/eventos`) e manda um sinal a cada 15 segundos. Celular que dormiu ou perdeu a rede pode ficar sem o aviso; por isso, em `telas/app.js`, a tela busca tudo de novo quando o sinal some por 20 segundos ou quando a pessoa volta para o programa.

O pedido da mesa que ainda não foi enviado fica guardado no aparelho por 2 horas. Se o celular recarregar o programa, ele volta, e enviar de novo não repete o pedido.
