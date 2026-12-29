package br.com.mesaechapa.app;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Proxy;
import java.net.URL;
import java.util.List;

/**
 * Cópia dos arquivos da tela (não dos dados), para o motoboy abrir a rota na rua, sem o Wi-Fi do restaurante.
 * Os pedidos ficam na memória do próprio navegador interno. Não usa nada do Android: dá para testar em qualquer computador.
 */
final class Copia {
    private static final int LIMITE = 5_000_000; // nenhum arquivo da tela chega perto disto

    private final File pasta;

    Copia(File pasta) { this.pasta = pasta; }

    /** "/paginas/motoboy.js" vira um nome de arquivo. Devolve null para qualquer coisa estranha. */
    static String nome(String caminho) {
        if (caminho == null || !caminho.matches("/[A-Za-z0-9._/-]{0,150}") || caminho.contains("..") || caminho.equals("/api") || caminho.startsWith("/api/")) return null;
        return caminho.equals("/") ? "inicio.html" : caminho.substring(1).replace('/', '~');
    }

    static String tipo(String nome) {
        if (nome.endsWith(".html")) return "text/html";
        if (nome.endsWith(".js")) return "text/javascript";
        if (nome.endsWith(".css")) return "text/css";
        if (nome.endsWith(".woff2")) return "font/woff2";
        if (nome.endsWith(".png")) return "image/png";
        return "text/plain";
    }

    boolean existe() { return new File(pasta, "inicio.html").isFile(); }

    /** Baixa tudo numa pasta nova e só troca no fim: ou guarda todos, ou deixa como estava. */
    synchronized boolean guardar(String origem, List<String> caminhos) {
        File nova = new File(pasta.getPath() + "-nova");
        apagar(nova);
        if (!nova.mkdirs() || !caminhos.contains("/")) return false;
        try {
            for (String c : caminhos) {
                String nome = nome(c);
                if (nome == null) continue;
                try (FileOutputStream saida = new FileOutputStream(new File(nova, nome))) { saida.write(baixar(origem + c)); }
            }
        } catch (IOException | RuntimeException e) {
            apagar(nova);
            return false;
        }
        apagar(pasta);
        return nova.renameTo(pasta);
    }

    /** O arquivo guardado, ou null se não houver. */
    InputStream abrir(String caminho) {
        String nome = nome(caminho);
        if (nome == null) return null;
        try { return new FileInputStream(new File(pasta, nome)); } catch (IOException e) { return null; }
    }

    synchronized void apagar() { apagar(pasta); }

    private static void apagar(File p) {
        File[] dentro = p.listFiles();
        if (dentro != null) for (File f : dentro) f.delete();
        p.delete();
    }

    private static byte[] baixar(String endereco) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(endereco).openConnection(Proxy.NO_PROXY);
        c.setConnectTimeout(4000);
        c.setReadTimeout(6000);
        c.setInstanceFollowRedirects(false);
        try {
            if (c.getResponseCode() != 200) throw new IOException("Resposta " + c.getResponseCode());
            ByteArrayOutputStream tudo = new ByteArrayOutputStream();
            try (InputStream entrada = c.getInputStream()) {
                byte[] parte = new byte[16384];
                for (int n; (n = entrada.read(parte)) > 0; ) {
                    tudo.write(parte, 0, n);
                    if (tudo.size() > LIMITE) throw new IOException("Arquivo grande demais");
                }
            }
            return tudo.toByteArray();
        } finally {
            c.disconnect();
        }
    }
}
