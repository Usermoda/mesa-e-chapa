package br.com.mesaechapa.app;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Regras de endereço. Não usa nada do Android, então dá para testar em qualquer computador. */
final class Regras {
    static final int PORTA = 8090;
    static final int CHROME_MINIMO = 111;

    private static final Pattern ENDERECO = Pattern.compile("^(?:http://)?([a-z0-9.]+)(?::(\\d{1,5}))?(?:[/?#].*)?$");
    // Endereço do túnel: sempre https, com nome de site e mais nada (sem porta, sem usuário@)
    private static final Pattern ONLINE = Pattern.compile("^https://((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+[a-z][a-z0-9-]*[a-z0-9])(?:/.*)?$");
    private static final Pattern CHROME = Pattern.compile("Chrome/(\\d{1,6})");

    private Regras() { }

    /** "192.168.0.10" vira "http://192.168.0.10:8090". Um endereço https da internet fica como está. Devolve null se não servir. */
    static String normalizar(String digitado) {
        if (digitado == null) return null;
        String limpo = digitado.trim().toLowerCase(java.util.Locale.ROOT);
        Matcher online = ONLINE.matcher(limpo);
        if (online.matches()) return "https://" + online.group(1);
        Matcher m = ENDERECO.matcher(limpo);
        if (!m.matches() || !redePrivada(m.group(1))) return null;
        int porta = m.group(2) == null ? PORTA : Integer.parseInt(m.group(2));
        if (porta < 1 || porta > 65535) return null;
        // O navegador esconde a porta 80, então guardamos do mesmo jeito que ele mostra
        return "http://" + m.group(1) + (porta == 80 ? "" : ":" + porta);
    }

    /** Número do pedido que veio no link da comanda. Qualquer outra coisa vira vazio, porque o número vai para dentro da página. */
    static String pedido(String texto) { return texto != null && texto.matches("[0-9]{1,9}") ? texto : ""; }

    /** Endereço da internet (túnel do restaurante), e não da rede local? */
    static boolean pelaInternet(String origem) { return origem != null && origem.startsWith("https://"); }

    /** Para mostrar à pessoa: sem o http:// ou https:// */
    static String semProtocolo(String origem) { return origem.replaceFirst("^https?://", ""); }

    /** Só 10.x.x.x, 172.16 a 172.31, 192.168.x.x e o próprio aparelho. */
    static boolean redePrivada(String maquina) {
        if (maquina.equals("localhost")) return true;
        String[] partes = maquina.split("\\.", -1);
        if (partes.length != 4) return false;
        int[] n = new int[4];
        for (int i = 0; i < 4; i++) {
            // Sem zero na frente: "010" seria lido como 8 por alguns programas
            if (!partes[i].matches("0|[1-9]\\d{0,2}")) return false;
            n[i] = Integer.parseInt(partes[i]);
            if (n[i] > 255) return false;
        }
        return n[0] == 10 || n[0] == 127 || (n[0] == 172 && n[1] >= 16 && n[1] <= 31) || (n[0] == 192 && n[1] == 168);
    }

    /** A página pertence ao servidor salvo? */
    static boolean mesmaOrigem(String url, String origem) {
        return url != null && origem != null && (url.equals(origem) || url.startsWith(origem + "/"));
    }

    /** Endereços que podem sair da tela para outro aplicativo: rota no Google Maps, Waze, conversa no WhatsApp e ligar para o cliente. */
    static boolean abreFora(String url) {
        return url != null && (url.startsWith("https://www.google.com/maps/dir/?") || url.startsWith("https://waze.com/ul?") || url.matches("https://wa\\.me/(\\d{10,15}(\\?text=.*)?|\\?text=.*)") || url.matches("tel:\\+?\\d{3,20}"));
    }

    /** Nome do arquivo, dentro do aplicativo, que a janela da câmera está pedindo. Devolve null se não for um dos arquivos do leitor. */
    static String arquivoDoLeitor(String url, String origem) {
        if (url == null || !url.startsWith(origem + "/")) return null;
        switch (url.substring(origem.length())) {
            case "/leitor.html": return "leitor.html";
            case "/leitor-app.js": return "leitor-app.js";
            case "/leitor.js": return "leitor.js";
            case "/lib/jsqr.js": return "jsqr.js";
            default: return null;
        }
    }

    /** Lê a versão do navegador interno. Devolve 0 se não achar. */
    static int versaoChrome(String identificacao) {
        Matcher m = CHROME.matcher(identificacao == null ? "" : identificacao);
        return m.find() ? Integer.parseInt(m.group(1)) : 0;
    }
}
