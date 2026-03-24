# Stage 1: Build Next.js frontend
FROM node:20-slim AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Python backend
FROM python:3.12-slim AS final
WORKDIR /app

# Install uv
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

# Copy backend and install dependencies
COPY backend/ ./backend/
WORKDIR /app/backend
RUN uv sync --frozen --no-dev

# Copy built frontend to the path main.py expects: /app/frontend/out
RUN mkdir -p /app/frontend
COPY --from=frontend-builder /app/frontend/out /app/frontend/out

# Create db directory
RUN mkdir -p /app/db

WORKDIR /app/backend
EXPOSE 8000
CMD ["uv", "run", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
