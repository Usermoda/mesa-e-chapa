package br.com.mesaechapa.app;

/** Teste simples, sem biblioteca. Uso (na pasta android): sh testes/rodar.sh */
public final class RegrasTeste {
    private static int total;

    private static void igual(Object esperado, Object veio) {
        total++;
        if (!java.util.Objects.equals(esperado, veio)) throw new AssertionError("Teste " + total + ": esperava " + esperado + ", veio " + veio);
    }

    public static void main(String[] args) {
        // Aceita
        igual("http://192.168.0.10:8090", Regras.normalizar(" 192.168.0.10 "));
        igual("http://192.168.0.10:8090", Regras.normalizar("HTTP://192.168.0.10:8090/#/mesas"));
        igual("http://10.0.0.2:9000", Regras.normalizar("10.0.0.2:9000"));
        igual("http://10.0.0.2", Regras.normalizar("10.0.0.2:80"));
        igual("http://172.16.0.1:8090", Regras.normalizar("172.16.0.1"));
        igual("http://172.31.255.254:8090", Regras.normalizar("172.31.255.254"));
        igual("http://localhost:8090", Regras.normalizar("localhost"));
        igual("http://127.0.0.1:8090", Regras.normalizar("127.0.0.1"));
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
        // Versão do navegador
        igual(119, Regras.versaoChrome("Mozilla/5.0 (Linux; Android 7.1; wv) AppleWebKit/537.36 Version/4.0 Chrome/119.0.6045.193 Mobile Safari/537.36"));
        igual(0, Regras.versaoChrome("Safari"));
        igual(0, Regras.versaoChrome(null));
        System.out.println(total + " testes certos");
    }
}
