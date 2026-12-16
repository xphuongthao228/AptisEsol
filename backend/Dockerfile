FROM maven:3.9.9-eclipse-temurin-17 AS build
WORKDIR /build
COPY pom.xml ./
COPY src ./src
RUN mvn -B clean package -DskipTests
# Fail the deployment if the discount API is missing from the packaged application.
RUN jar tf target/aptis-esol-0.0.1-SNAPSHOT.jar | grep -q 'BOOT-INF/classes/com/example/aptis/controller/DiscountController.class'

FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /build/target/aptis-esol-0.0.1-SNAPSHOT.jar app.jar
EXPOSE 8080
ENV APP_CONTAINER_HEALTH_CHECK=true
HEALTHCHECK --interval=10s --timeout=5s --start-period=90s --retries=3 \
  CMD ["/bin/bash", "-ec", "exec 3<>/dev/tcp/$HOSTNAME/8080; printf 'GET /health HTTP/1.1\\r\\nHost: localhost\\r\\nConnection: close\\r\\n\\r\\n' >&3; read -r proto status rest <&3; test \"$status\" = 200"]
ENTRYPOINT ["java", "-Djava.net.preferIPv4Stack=true", "-jar", "/app/app.jar", "--server.address=0.0.0.0", "--server.port=8080"]
