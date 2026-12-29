package br.com.mesaechapa.app;

/** Teste simples, sem biblioteca. Uso (na pasta android): sh testes/rodar.sh */
public final class RegrasTeste {
    private static int total;

    private static void igual(Object esperado, Object veio) {
        total++;
        if (!java.util.Objects.equals(esperado, veio)) throw new AssertionError("Teste " + total + ": esperava " + esperado + ", veio " + veio);
    }

    /** Guarda a tela de um servidor de mentira e abre de novo com ele desligado. */
    private static void copia() throws Exception {
        for (String ruim : new String[] { null, "", "a.js", "/../x", "/a/../b", "/api/inicio", "/api", "/a b", "/a?b", "http://x/a" }) igual(null, Copia.nome(ruim));
        igual("inicio.html", Copia.nome("/"));
        igual("paginas~motoboy.js", Copia.nome("/paginas/motoboy.js"));
        igual("text/javascript", Copia.tipo("paginas~motoboy.js"));
        java.io.File pasta = new java.io.File(java.nio.file.Files.createTempDirectory("copia").toFile(), "tela");
        com.sun.net.httpserver.HttpServer s = com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
        s.createContext("/", t -> {
            String c = t.getRequestURI().getPath();
            byte[] b = ("conteudo de " + c).getBytes("UTF-8");
            t.sendResponseHeaders(c.equals("/sumiu.js") ? 404 : 200, b.length);
            t.getResponseBody().write(b);
            t.close();
        });
        s.start();
        String origem = "http://127.0.0.1:" + s.getAddress().getPort();
        Copia c = new Copia(pasta);
        igual(false, c.existe());
        igual(false, c.guardar(origem, java.util.Arrays.asList("/base.css"))); // sem a página de início não serve
        igual(true, c.guardar(origem, java.util.Arrays.asList("/", "/base.css", "/paginas/a.js", "/api/inicio")));
        igual(false, c.guardar(origem, java.util.Arrays.asList("/", "/sumiu.js"))); // falhou: fica a cópia anterior
        s.stop(0);
        igual(false, c.guardar(origem, java.util.Arrays.asList("/")));
        igual(true, c.existe());
        try (java.io.InputStream e = c.abrir("/paginas/a.js")) { igual("conteudo de /paginas/a.js", new String(e.readAllBytes(), "UTF-8")); }
        igual(null, c.abrir("/api/inicio"));
        igual(null, c.abrir("/outro.js"));
        c.apagar();
        igual(false, c.existe());
    }

    public static void main(String[] args) throws Exception {
        // Aceita
        igual("http://192.168.0.10:8090", Regras.normalizar(" 192.168.0.10 "));
        igual("http://192.168.0.10:8090", Regras.normalizar("HTTP://192.168.0.10:8090/#/mesas"));
        igual("http://10.0.0.2:9000", Regras.normalizar("10.0.0.2:9000"));
        igual("http://10.0.0.2", Regras.normalizar("10.0.0.2:80"));
        igual("http://172.16.0.1:8090", Regras.normalizar("172.16.0.1"));
        igual("http://172.31.255.254:8090", Regras.normalizar("172.31.255.254"));
        igual("http://localhost:8090", Regras.normalizar("localhost"));
        igual("http://127.0.0.1:8090", Regras.normalizar("127.0.0.1"));
        // Endereço online: só https, com nome de site
        igual("https://pedidos.exemplo.com.br", Regras.normalizar(" https://Pedidos.Exemplo.com.br/baixar "));
        igual(true, Regras.pelaInternet("https://pedidos.exemplo.com.br"));
        igual(false, Regras.pelaInternet("http://192.168.0.10:8090"));
        igual("pedidos.exemplo.com.br", Regras.semProtocolo("https://pedidos.exemplo.com.br"));
        for (String ruim : new String[] { "http://pedidos.exemplo.com.br", "pedidos.exemplo.com.br", "https://exemplo", "https://pedidos.exemplo.com.br:8443", "https://a@exemplo.com", "https://exemplo.com\\@outro.com", "https://-a.com", "https://a..com", "https://8.8.8.8" }) {
            igual(null, Regras.normalizar(ruim));
        }
        // Pedido que veio do código da comanda
        igual("27", Regras.pedido("27"));
        for (String ruim : new String[] { null, "", "-1", "1234567890", "7')", "7\n", "a" }) igual("", Regras.pedido(ruim));
        // Recusa
        for (String ruim : new String[] { null, "", "abc", "8.8.8.8", "172.15.0.1", "172.32.0.1", "192.169.0.1", "11.0.0.1", "192.168.0", "192.168.0.256",
                "192.168.0.1.2", "192.168.0.010", "192.168.0.1:0", "192.168.0.1:70000", "https://192.168.0.1", "ftp://192.168.0.1", "file:///etc/hosts",
                "javascript:alert(1)", "http://192.168.0.1@site.com", "192.168.0.1.site.com", "site.com/192.168.0.1", "http://site.com#192.168.0.1", "localhost.site.com", "192.168.0.1\\@site.com" }) {
            igual(null, Regras.normalizar(ruim));
        }
        // Navegação
        String o = "http://192.168.0.10:8090";
        igual(true, Regras.mesmaOrigem(o, o));
        igual(true, Regras.mesmaOrigem(o + "/termos.html", o));
        for (String fora : new String[] { null, "http://192.168.0.10:80901/", "http://192.168.0.10/", "http://192.168.0.10:8090@site.com/", "http://192.168.0.11:8090/", "https://192.168.0.10:8090/", "about:blank" }) {
            igual(false, Regras.mesmaOrigem(fora, o));
        }
        // O que abre em outro aplicativo
        igual(true, Regras.abreFora("https://www.google.com/maps/dir/?api=1&destination=Rua%20A%2C%201&travelmode=driving"));
        igual(true, Regras.abreFora("https://waze.com/ul?q=Rua%20A&navigate=yes"));
        igual(true, Regras.abreFora("tel:51900000000"));
        igual(true, Regras.abreFora("https://wa.me/5551900000000"));
        igual(true, Regras.abreFora("https://wa.me/5551900000000?text=Ol%C3%A1"));
        igual(true, Regras.abreFora("https://wa.me/?text=Ol%C3%A1"));
        for (String fora : new String[] { null, "https://wa.me/", "https://wa.me/grupo?text=a", "https://wa.me.site.com/5551900000000?text=a", "https://www.google.com/", "https://www.google.com/maps/dir/", "https://www.google.com.site.com/maps/dir/?x", "http://www.google.com/maps/dir/?x", "https://waze.com.br/ul?q=a", "intent://x#Intent;end", "tel:*123%23", "sms:51900000000", "file:///etc/hosts" }) {
            igual(false, Regras.abreFora(fora));
        }
        // Arquivos da janela da câmera
        String l = "https://leitor.mesaechapa.invalid";
        igual("leitor.html", Regras.arquivoDoLeitor(l + "/leitor.html", l));
        igual("jsqr.js", Regras.arquivoDoLeitor(l + "/lib/jsqr.js", l));
        for (String fora : new String[] { null, l, l + "/", l + "/../segredo", l + ".site.com/leitor.html", "https://site.com/leitor.html" }) {
            igual(null, Regras.arquivoDoLeitor(fora, l));
        }
        copia();
        // Versão do navegador
        igual(119, Regras.versaoChrome("Mozilla/5.0 (Linux; Android 7.1; wv) AppleWebKit/537.36 Version/4.0 Chrome/119.0.6045.193 Mobile Safari/537.36"));
        igual(0, Regras.versaoChrome("Safari"));
        igual(0, Regras.versaoChrome(null));
        System.out.println(total + " testes certos");
    }
}
