#!/bin/bash
set -euo pipefail

docker compose build
docker compose up -d --remove-orphans

echo "Deploy klar"
