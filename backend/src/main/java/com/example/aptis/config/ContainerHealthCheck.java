package com.example.aptis.config;

import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.NetworkInterface;
import java.net.Proxy;
import java.net.URI;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.web.embedded.tomcat.TomcatWebServer;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.boot.web.servlet.context.ServletWebServerApplicationContext;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.container.health.check", havingValue = "true")
public class ContainerHealthCheck {
    private static final Logger log = LoggerFactory.getLogger(ContainerHealthCheck.class);

    @EventListener
    public void check(ApplicationReadyEvent event) {
        if (!(event.getApplicationContext() instanceof ServletWebServerApplicationContext context)
                || !(context.getWebServer() instanceof TomcatWebServer server)) return;
        var connector = server.getTomcat().getConnector();
        log.info("Container health: Tomcat address={} port={}", connector.getProperty("address"), server.getPort());
        try {
            var address = NetworkInterface.networkInterfaces()
                    .flatMap(NetworkInterface::inetAddresses)
                    .filter(ip -> ip instanceof Inet4Address && !ip.isLoopbackAddress() && !ip.isLinkLocalAddress())
                    .findFirst().orElseThrow(() -> new IllegalStateException("No non-loopback IPv4 address"));
            var url = URI.create("http://" + address.getHostAddress() + ":" + server.getPort() + "/health").toURL();
            var request = (HttpURLConnection) url.openConnection(Proxy.NO_PROXY);
            try {
                request.setConnectTimeout(2000);
                request.setReadTimeout(3000);
                request.setInstanceFollowRedirects(false);
                log.info("Container health: GET {} returned HTTP {}", url, request.getResponseCode());
            } finally {
                request.disconnect();
            }
        } catch (Exception ex) {
            log.warn("Container health: IPv4 check failed: {}", ex.toString());
        }
    }
}
