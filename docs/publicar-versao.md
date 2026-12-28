# Publicar uma versão nova

1. Mude o número em `package.json` (exemplo: `0.1.0` para `0.1.1`) e leve para o ramo `main`.
2. Crie a etiqueta com o mesmo número: `git tag v0.1.1` e `git push origin v0.1.1`.
3. O GitHub roda os testes, monta o APK, coloca o APK dentro do instalador e publica em **Releases**.
4. Os programas instalados procuram a versão nova ao abrir e a cada 6 horas. Eles baixam sozinhos e instalam **quando o programa é fechado**.

Para testar sem publicar, abra um pull request: o instalador fica em **Actions**, na execução, em **Artifacts**.

O APK só atualiza por cima do antigo se for assinado sempre com a mesma chave. Veja [celular-android.md](celular-android.md).
