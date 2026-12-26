# Stage 1: Build React + Vite PWA static assets
FROM node:22-alpine AS frontend-build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi
COPY frontend/ ./
RUN npm run build

# Stage 2: Build Spring Boot 3 JAR embedding frontend into static/
FROM maven:3.9-eclipse-temurin-21-alpine AS backend-build
WORKDIR /app/backend
COPY backend/pom.xml ./
COPY backend/src ./src
COPY --from=frontend-build /app/frontend/dist ./src/main/resources/static
RUN mvn -B package -DskipTests

# Stage 3: Minimal JRE 21 Alpine runtime
FROM eclipse-temurin:21-jre-alpine AS runtime
RUN apk add --no-cache tzdata curl && \
    addgroup -S casahub && adduser -S casahub -G casahub && \
    mkdir -p /data/uploads && chown -R casahub:casahub /data

ENV TZ=America/Merida \
    JAVA_OPTS="-Xms128m -Xmx512m -XX:+UseG1GC" \
    PORT=8000 \
    UPLOADS_DIR=/data/uploads

WORKDIR /app
COPY --from=backend-build /app/backend/target/casahub.jar /app/casahub.jar
RUN chown casahub:casahub /app/casahub.jar

USER casahub
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8000/api/health || exit 1

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/casahub.jar"]
