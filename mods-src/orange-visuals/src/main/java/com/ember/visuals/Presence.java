package com.ember.visuals;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.ServerInfo;

import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.Flow;
import java.util.concurrent.TimeUnit;

/**
 * Добровольный обмен присутствием: метка «у этого игрока тоже EMBER».
 * Это НЕ проверка личности и не деанонимизация — передаются только UUID,
 * хеш адреса сервера и случайный идентификатор сессии.
 */
public final class Presence {
    private static final long INTERVAL_MS = 20_000;
    private static final int MAX_REPLY = 16_384;
    // Не создаём сетевой клиент и идентификатор сессии, пока функция выключена.
    private static final class Network {
        private static final HttpClient HTTP = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();
        private static final String SESSION = randomSession();
    }
    private static final Object LOCK = new Object();
    private static volatile Set<UUID> peers = Set.of();
    private static String active = "";
    private static long generation = 0;
    private static long nextPoll = 0;
    private static CompletableFuture<?> pending;
    private static String cachedAddress = "";
    private static String cachedRoom = "";

    private Presence() {}

    public static boolean isPeer(UUID id) { return peers.contains(id); }

    /** Сколько игроков рядом тоже с EMBER (для строки статуса в меню). */
    public static int peerCount() { return peers.size(); }

    /** Метка у ника: «[EMBER]» — значит у игрока включён тот же обмен, больше ничего. */
    public static String label() { return "[EMBER] "; }

    /** Короткий адрес сайта для подсказки в интерфейсе. */
    public static String siteLabel(String url) {
        try {
            URI u = URI.create(url == null ? "" : url.trim());
            String host = u.getHost();
            return host == null ? "" : host;
        } catch (Exception ignored) { return ""; }
    }

    /** Открывает сайт EMBER в системном браузере. Только https, чтобы не запустить чужую команду. */
    public static boolean openSite(String url) {
        try {
            URI u = URI.create(url == null ? "" : url.trim());
            if (!"https".equalsIgnoreCase(u.getScheme()) || u.getHost() == null) return false;
            net.minecraft.util.Util.getOperatingSystem().open(u);
            return true;
        } catch (Exception ignored) { return false; }
    }

    // Вызывается на игровом потоке; сеть и разбор ответа выполняются асинхронно.
    public static void tick(MinecraftClient client, Config cfg) {
        if (!cfg.presenceEnabled) { reset(); return; }
        URI url = validUrl(cfg.presenceUrl);
        ServerInfo server = client.getCurrentServerEntry();
        if (url == null || client.world == null || client.player == null ||
                client.isInSingleplayer() || server == null || server.address == null || server.address.isBlank()) {
            reset();
            return;
        }
        String player = client.player.getUuid().toString();
        String address = server.address.trim().toLowerCase(Locale.ROOT);
        if (!address.equals(cachedAddress)) {
            cachedAddress = address;
            cachedRoom = hash("ember-presence-v1\n" + address);
        }
        String room = cachedRoom;
        String context = url + "|" + room + "|" + player;
        long now = System.currentTimeMillis();
        synchronized (LOCK) {
            if (!context.equals(active)) {
                clearLocked();
                active = context;
            }
            if (pending != null || now < nextPoll) return;
            nextPoll = now + INTERVAL_MS;
            long requestGeneration = generation;
            JsonObject payload = new JsonObject();
            payload.addProperty("room", room);
            payload.addProperty("player", player);
            payload.addProperty("session", Network.SESSION);
            try {
                HttpRequest request = HttpRequest.newBuilder(url).timeout(Duration.ofSeconds(8))
                        .header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString(payload.toString(), StandardCharsets.UTF_8)).build();
                CompletableFuture<HttpResponse<byte[]>> requestFuture = Network.HTTP.sendAsync(request, ignored -> new LimitedBody())
                        .orTimeout(10, TimeUnit.SECONDS);
                pending = requestFuture;
                requestFuture.whenComplete((response, error) -> {
                    Set<UUID> found = Set.of();
                    if (error == null && response.statusCode() == 200) found = parsePeers(response.body());
                    synchronized (LOCK) {
                        if (generation != requestGeneration || pending != requestFuture) return;
                        peers = found;
                        pending = null;
                    }
                });
            } catch (RuntimeException ignored) {
                // Неподходящий адрес или отсутствие сети не должны прерывать игру.
                peers = Set.of();
                pending = null;
            }
        }
    }

    private static void reset() {
        cachedAddress = "";
        cachedRoom = "";
        synchronized (LOCK) {
            if (!active.isEmpty() || pending != null || !peers.isEmpty()) clearLocked();
        }
    }

    private static void clearLocked() {
        generation++;
        active = "";
        peers = Set.of();
        nextPoll = 0;
        if (pending != null) { pending.cancel(true); pending = null; }
    }

    // HTTPS обязателен, за исключением loopback для локальной разработки.
    static URI validUrl(String value) {
        try {
            URI u = URI.create(value == null ? "" : value.trim());
            String host = u.getHost();
            if (host == null || u.getUserInfo() != null || u.getFragment() != null || u.getQuery() != null ||
                    !"/v1/presence".equals(u.getPath())) return null;
            boolean local = host.equalsIgnoreCase("localhost") || host.equals("127.0.0.1") || host.equals("[::1]") || host.equals("::1");
            return "https".equalsIgnoreCase(u.getScheme()) || (local && "http".equalsIgnoreCase(u.getScheme())) ? u : null;
        } catch (Exception ignored) { return null; }
    }

    private static Set<UUID> parsePeers(byte[] body) {
        try {
            JsonArray array = JsonParser.parseString(new String(body, StandardCharsets.UTF_8)).getAsJsonObject().getAsJsonArray("players");
            if (array == null || array.size() > 200) return Set.of();
            Set<UUID> result = new HashSet<>();
            for (var item : array) result.add(UUID.fromString(item.getAsString()));
            return Set.copyOf(result);
        } catch (Exception ignored) { return Set.of(); }
    }

    private static String randomSession() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }
    private static String hash(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
        catch (Exception e) { throw new IllegalStateException(e); }
    }

    // Не доверяем ответу внешнего сервиса: ограничение размера до выделения большой памяти.
    private static final class LimitedBody implements HttpResponse.BodySubscriber<byte[]> {
        private final CompletableFuture<byte[]> body = new CompletableFuture<>();
        private final ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        private Flow.Subscription subscription;
        @Override public CompletionStage<byte[]> getBody() { return body; }
        @Override public void onSubscribe(Flow.Subscription s) { subscription = s; s.request(1); }
        @Override public void onNext(List<ByteBuffer> buffers) {
            for (ByteBuffer b : buffers) {
                if (b.remaining() > MAX_REPLY - bytes.size()) {
                    subscription.cancel();
                    body.completeExceptionally(new IllegalArgumentException("presence response too large"));
                    return;
                }
                byte[] chunk = new byte[b.remaining()];
                b.get(chunk);
                bytes.writeBytes(chunk);
            }
            subscription.request(1);
        }
        @Override public void onError(Throwable error) { body.completeExceptionally(error); }
        @Override public void onComplete() { body.complete(bytes.toByteArray()); }
    }
}
