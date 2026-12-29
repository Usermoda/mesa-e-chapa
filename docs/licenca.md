# Licença e módulos

As licenças são criadas no gerenciador da empresa, que é outro programa. O restaurante cola o código em **Ajustes > Licença** e o programa passa a saber quais módulos foram comprados.

## O que acontece em cada caso
| Situação | O programa |
|---|---|
| Sem licença | Tudo liberado. O Admin vê um lembrete |
| Com licença | Para só o módulo que não está nela |
| Mensalidade atrasada | iFood e 99Food param depois da tolerância. O resto continua |
| Suspensa ou teste acabado | Continua. O Admin vê o aviso |
| Fim do suporte | Só aparece a data. Nada para |
| Sem internet | Continua com a última licença |

O caixa, as mesas e a cozinha nunca param. Pedido que já entrou vai até o fim.

## Onde cada módulo é conferido
| Módulo | Sem ele |
|---|---|
| `motoboy` | Não cadastra motoboy nem sai com entregas novas |
| `cardapio` | O cardápio online fica fechado |
| `fidelidade` | Não conta pedidos nem cria cupom. Prêmio que o cliente já ganhou continua valendo |
| `loja` | A matriz não cadastra filial nova |
| `ifood`, `99food` | Não recebe pedido novo nem copia o cardápio |

Para conferir um módulo no código: `temModulo('nome')` responde sim ou não; `licenca.exigirModulo('nome')` mostra o aviso.

## Ligar de verdade
Hoje está **desligado**: o assunto Licença nem aparece. Para ligar, preencha `servidor/licencas.json` com o endereço do servidor de licenças e a chave pública, que o gerenciador mostra em Ajustes. As duas informações podem ficar no GitHub. **A chave que assina, nunca.**

## O número do computador
Sai do `loja_id`, que fica no banco. Quem restaura a cópia de segurança num computador novo continua com a mesma licença. Numa instalação do zero, libere a troca no gerenciador.

## Testar
No teste online (`docs/teste-online.md`), a tela Licença mostra **Ligar ao gerenciador**: cole ali a ligação copiada do gerenciador de teste. Esse botão não existe no programa instalado.
