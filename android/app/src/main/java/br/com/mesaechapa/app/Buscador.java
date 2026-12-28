package br.com.mesaechapa.app;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.Proxy;
import java.net.SocketException;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/** Encontra o computador do caixa na rede. Tudo aqui demora: nunca chame na thread da tela. */
final class Buscador {
    private static final int TAMANHO_MAXIMO = 4 * 1024 * 1024; // a resposta pode trazer o logo

    static final class Caixa {
        final String origem, nome;
        Caixa(String origem, String nome) { this.origem = origem; this.nome = nome; }
    }

    private Buscador() { }

    /** Pergunta "é você?" ao endereço. Devolve null se não responder ou se for outro programa. */
    static Caixa perguntar(String origem, int esperaConexao, int esperaResposta) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(origem + "/api/inicio").openConnection(Proxy.NO_PROXY);
            c.setConnectTimeout(esperaConexao);
            c.setReadTimeout(esperaResposta);
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            if (c.getResponseCode() != 200) return null;
            ByteArrayOutputStream corpo = new ByteArrayOutputStream();
            try (InputStream entrada = c.getInputStream()) {
                byte[] pedaco = new byte[8192];
                for (int n; (n = entrada.read(pedaco)) > 0; ) {
                    corpo.write(pedaco, 0, n);
                    if (corpo.size() > TAMANHO_MAXIMO) return null;
                }
            }
            JSONObject r = new JSONObject(corpo.toString("UTF-8"));
            if (!r.has("marca")) return null;
            JSONObject config = r.optJSONObject("config");
            return new Caixa(origem, config == null ? "" : config.optString("nome_restaurante", ""));
        } catch (IOException | JSONException | RuntimeException e) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** Tenta os 254 endereços vizinhos ao mesmo tempo. Leva uns 6 segundos. */
    static List<Caixa> procurar() {
        List<Caixa> achados = Collections.synchronizedList(new ArrayList<>());
        ExecutorService equipe = Executors.newFixedThreadPool(64);
        for (String rede : redes()) {
            for (int i = 1; i < 255; i++) {
                String origem = "http://" + rede + i + ":" + Regras.PORTA;
                equipe.execute(() -> {
                    Caixa caixa = perguntar(origem, 1200, 4000);
                    if (caixa != null) achados.add(caixa);
                });
            }
        }
        equipe.shutdown();
        try {
            equipe.awaitTermination(25, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        equipe.shutdownNow();
        synchronized (achados) { return new ArrayList<>(achados); }
    }

    /** Começo dos endereços das redes deste aparelho. Ex.: "192.168.0." */
    private static Set<String> redes() {
        Set<String> redes = new TreeSet<>();
        try {
            for (NetworkInterface placa : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                // Pula internet do chip e VPN: lá os vizinhos são aparelhos de outras pessoas
                if (!placa.isUp() || placa.isLoopback() || placa.isPointToPoint()
                        || placa.getName().matches("(rmnet|ccmni|pdp|tun|ppp|v4-|clat).*")) continue;
                for (InetAddress a : Collections.list(placa.getInetAddresses())) {
                    String ip = a.getHostAddress();
                    if (a instanceof Inet4Address && ip != null && Regras.redePrivada(ip)) {
                        redes.add(ip.substring(0, ip.lastIndexOf('.') + 1));
                    }
                }
            }
        } catch (SocketException | NullPointerException e) {
            // Sem rede: a lista fica vazia e a tela avisa que não achou
        }
        return redes;
    }
}
