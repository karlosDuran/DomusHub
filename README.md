# CasaHub (Repositorio DomusHub)

Sistema web privado (**PWA 100% Mobile-First**) para 7 integrantes de la familia corriendo en servidor doméstico Ubuntu Server (`homelab`) con **Java 21 + Spring Boot 3.4 + PostgreSQL 16 + React 18 PWA** e IA local en RTX 3060 (`llama-server` OpenAI-compatible `:8080/v1`).

## Inicio rápido con Docker Compose

```bash
cp .env.example .env
# Edita .env con tus claves reales (DB_PASS, JWT_SECRET, COOKIE_SECURE=true en producción)
docker compose up -d --build
```

La aplicación queda disponible en `http://127.0.0.1:8000` (y publicada vía Cloudflare Tunnel en `https://crm.karlosduran.com`).

### Credenciales iniciales (primer arranque)
- **Admin:** PIN temporal `0000` *(pedirá cambiarlo al entrar)*
- **Integrantes 2–7:** PIN temporal `1234` *(editables desde Más → Administración Familiar)*

## Ejecutar pruebas backend (sin instalar Java en el host)

```bash
docker run --rm \
  -v "$PWD/backend":/workspace \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -w /workspace \
  maven:3.9-eclipse-temurin-21 \
  mvn -B test
```
