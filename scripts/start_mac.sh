#!/bin/bash
set -e

IMAGE_NAME="finally"
CONTAINER_NAME="finally"

cd "$(dirname "$0")/.."

if [[ "$1" == "--build" ]] || ! docker image inspect $IMAGE_NAME &>/dev/null; then
    echo "Building Docker image..."
    docker build -t $IMAGE_NAME .
fi

if docker ps -a --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
    echo "Removing existing container..."
    docker rm -f $CONTAINER_NAME 2>/dev/null || true
fi

docker run -d \
    --name $CONTAINER_NAME \
    -v finally-data:/app/db \
    -p 8000:8000 \
    --env-file .env \
    $IMAGE_NAME

echo "FinAlly is running at http://localhost:8000"
