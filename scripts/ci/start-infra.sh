
set -euo pipefail

docker run -d --name ci-postgres \
  -e POSTGRES_USER=studybuddy \
  -e POSTGRES_PASSWORD=studybuddy \
  -e POSTGRES_DB=studybuddy \
  -p 5432:5432 \
  pgvector/pgvector:pg17

docker run -d --name ci-redis -p 6379:6379 redis:7-alpine

for _ in $(seq 1 30); do
  if docker exec ci-postgres pg_isready -U studybuddy -d studybuddy >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
docker exec ci-postgres pg_isready -U studybuddy -d studybuddy >/dev/null

for _ in $(seq 1 30); do
  if docker exec ci-redis redis-cli ping >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
docker exec ci-redis redis-cli ping >/dev/null

echo "infra ready: postgres + redis"