# Publicar uma versão nova

1. Mude o número em `package.json` (exemplo: `0.3.0` para `0.3.1`) e leve para o ramo `main`.
2. O GitHub roda os testes, monta o APK, coloca o APK dentro do instalador e testa a atualização num Windows de verdade.
3. Se tudo passar, ele mesmo cria a etiqueta e publica em **Releases**. Não precisa clicar em nada. Se algo falhar, nada é publicado, e o erro aparece em **Actions**.
4. Os programas instalados procuram a versão nova ao abrir e a cada hora. Eles baixam sozinhos e instalam **quando o restaurante está parado**: caixa fechado, nenhuma conta aberta e ninguém mexendo há 10 minutos. Quem não quiser esperar toca em **Atualizar**, na faixa que aparece no alto da tela do caixa quando a versão nova já foi baixada.

Uma mudança na `main` que não troca o número não publica nada.

Para testar sem publicar, abra um pull request: o instalador fica em **Actions**, na execução, em **Artifacts**.

O APK só atualiza por cima do antigo se for assinado sempre com a mesma chave. Veja [celular-android.md](celular-android.md).
