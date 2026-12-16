FROM maven:3.9.9-eclipse-temurin-17 AS build
WORKDIR /build
COPY pom.xml ./
COPY src ./src
RUN mvn -B clean package -DskipTests
# Verify both admin APIs are present in the packaged application.
RUN jar tf target/aptis-esol-0.0.1-SNAPSHOT.jar > /tmp/classes.txt \
    && grep -Fx 'BOOT-INF/classes/com/example/aptis/controller/DiscountController.class' /tmp/classes.txt \
    && grep -Fx 'BOOT-INF/classes/com/example/aptis/controller/ListeningTipsController.class' /tmp/classes.txt

FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /build/target/aptis-esol-0.0.1-SNAPSHOT.jar app.jar
EXPOSE 8080
ENV APP_CONTAINER_HEALTH_CHECK=true
# Avoid compiling every repository query before Tomcat opens its port.
ENV SPRING_DATA_JPA_REPOSITORIES_BOOTSTRAP_MODE=lazy
# Probe locally during startup. The application also checks its network IP once ready.
HEALTHCHECK --interval=10s --timeout=5s --start-period=300s --retries=3 \
  CMD ["/bin/bash", "-ec", "exec 3<>/dev/tcp/127.0.0.1/8080; printf 'GET /health HTTP/1.1\\r\\nHost: localhost\\r\\nConnection: close\\r\\n\\r\\n' >&3; read -r -t 4 proto status rest <&3 || { echo 'No HTTP response from /health'; exit 1; }; echo /health HTTP $status; test \"$status\" = 200"]
# Limit JIT work during startup on CPU-constrained hosts.
ENTRYPOINT ["java", "-XX:TieredStopAtLevel=1", "-Djava.net.preferIPv4Stack=true", "-jar", "/app/app.jar", "--server.address=0.0.0.0", "--server.port=8080"]
