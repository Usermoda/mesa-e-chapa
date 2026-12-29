# Filiais e outros computadores

```
 LOJA CENTRO (matriz)                        LOJA PRAIA (filial)
 computador principal ◄── totais, 3 em 3 min ── computador principal
   ▲            ▲       ── cardápio, se mudou ──►   ▲
 terminal    celulares                           celulares
```

## Computador principal e terminal
- **Principal:** guarda tudo e liga o servidor. É um por loja.
- **Terminal:** não guarda nada. Abre as telas do principal pela rede. Ao instalar, a pessoa escolhe **É um terminal**, e ele procura o principal em todos os endereços da rede (`servidor/rede.js`). A escolha fica em `terminal.json`, na pasta dos dados.
- O principal e o terminal precisam ser da versão 0.8.0 ou mais nova para um achar o outro.
- **O principal sumiu?** O terminal mostra `telas/terminal.html` e continua tentando. Se o roteador deu outro número ao principal, ele acha de novo pelo `loja_id`.
- As telas vêm sempre do principal. O terminal se atualiza sozinho quando fica 10 minutos parado.

## Só retaguarda
Tira as telas de venda e o aviso de pedido novo, e abre em Lojas ou Relatórios. É uma escolha do aparelho (`telas/computador.js`), em **Ajustes > Computadores**. Só Admin e gestor entram. Serve para arrumar a tela: quem protege os dados é o **tipo de usuário**, conferido no servidor.

## Matriz e filiais
1. Na matriz, ligue **Ajustes > Celulares > Usar pela internet** (veja [internet.md](internet.md)). Só a matriz precisa do túnel.
2. Em **Ajustes > Matriz e filiais**, escolha **É a matriz**, salve e crie a filial. Aparece um código.
3. Na filial, escolha **É uma filial**, salve e cole o código.

| Quem | Vê |
|---|---|
| Admin e gestor da matriz | Vendas, formas de pagamento, mais vendidos e estoque de todas as lojas |
| Filial | Só a própria loja |

- **Cardápio:** a matriz pode mandar o dela (produtos, categorias, opções e fotos). Na filial, produto com o mesmo nome é aproveitado, e o que só existe lá continua. O estoque e o "Tem hoje?" são de cada loja. O preço pode ser o da matriz ou próprio.
- **Clientes não são enviados.** Só vão somas, então nenhum nome, telefone ou endereço de cliente sai da loja.
- **Sem internet**, cada loja continua vendendo. Uma vez por dia a filial manda de novo os últimos 62 dias, o que cobre falhas e vendas canceladas depois.
- **Usuários** são de cada loja.
- **Aplicativo do cliente:** as lojas com cardápio online ligado aparecem juntas nele, e ele indica a mais perto. Vão só nome, endereço da loja e do cardápio. Cada loja precisa do próprio endereço na internet: veja [aplicativo-cliente.md](aplicativo-cliente.md).

## Segurança
O código leva o endereço da matriz e uma chave sorteada de 256 bits. A matriz guarda só o hash, e a filial guarda a chave cifrada pelo Windows. **Gerar outro código** cancela o antigo na hora. Com a chave só dá para mandar os números daquela loja e ler o cardápio.
