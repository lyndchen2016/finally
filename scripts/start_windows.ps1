$ErrorActionPreference = "Stop"

$ImageName = "finally"
$ContainerName = "finally"

Set-Location "$PSScriptRoot\.."

if (($args -contains "--build") -or -not (docker image inspect $ImageName 2>$null)) {
    Write-Host "Building Docker image..."
    docker build -t $ImageName .
}

$existing = docker ps -a --format '{{.Names}}' | Where-Object { $_ -eq $ContainerName }
if ($existing) {
    Write-Host "Removing existing container..."
    docker rm -f $ContainerName 2>$null
}

docker run -d `
    --name $ContainerName `
    -v finally-data:/app/db `
    -p 8000:8000 `
    --env-file .env `
    $ImageName

Write-Host "FinAlly is running at http://localhost:8000"
