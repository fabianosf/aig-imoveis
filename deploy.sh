#!/usr/bin/env bash
set -Eeuo pipefail

SERVER="fabianosf@92.113.33.16"
REMOTE_DIR="/home/fabianosf/aig-imoveis"
DOMAIN="https://cerocopa.com.br"

cd "$(dirname "$0")"

trap 'echo "ERRO: deploy interrompido na linha $LINENO"' ERR

echo "===== AIG IMOVEIS - DEPLOY ====="

echo "[1/6] Verificando repositorio..."
git fetch origin main
git diff --quiet
git diff --cached --quiet

if [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]; then
    echo "Envie primeiro suas alteracoes ao GitHub."
    exit 1
fi

echo "[2/6] Verificando servidor e criando backup..."

ssh "$SERVER" "bash -s -- '$REMOTE_DIR'" <<'REMOTE'
set -Eeuo pipefail
cd "$1"

test -d .git
test -f .env
test -f apps/api/.env

git diff --quiet
git diff --cached --quiet

mkdir -p "$HOME/aig-backups"
chmod 700 "$HOME/aig-backups"
umask 077

STAMP=$(date +%Y%m%d-%H%M%S)

docker compose exec -T db pg_dump -U aig -d aig -Fc \
    > "${HOME}/aig-backups/banco-$STAMP.dump"

test -s "${HOME}/aig-backups/banco-$STAMP.dump"

tar -czf "${HOME}/aig-backups/fotos-$STAMP.tar.gz" apps/api/uploads

echo "Backup concluido."
REMOTE

echo "[3/6] Enviando fotografias..."

rsync -avh --partial --ignore-existing --progress \
    apps/api/uploads/ \
    "$SERVER:$REMOTE_DIR/apps/api/uploads/"

echo "[4/6] Atualizando codigo e containers..."

ssh "$SERVER" "bash -s -- '$REMOTE_DIR'" <<'REMOTE'
set -Eeuo pipefail
cd "$1"

git pull --ff-only origin main

docker compose --profile app build app

docker compose --profile app up -d --wait

docker compose ps

echo "Verificando API..."

curl --fail --retry 10 --retry-delay 3 \
    --retry-connrefused \
    http://127.0.0.1:3000/api/health

echo
REMOTE

echo "[5/6] Verificando HTTPS..."

curl -4 --fail --silent --show-error \
    "$DOMAIN/api/health"

echo

echo "[6/6] Verificando fotografias..."

curl -4 --fail --silent --show-error \
    -I "$DOMAIN/uploads/imoveis/19763591.jpg"

echo
echo "======================================"
echo " DEPLOY CONCLUIDO COM SUCESSO"
echo " Site: $DOMAIN"
echo " CRM:  $DOMAIN/admin"
echo "======================================"
