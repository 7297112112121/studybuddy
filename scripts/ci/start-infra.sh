set -euo pipefail

docker run -d --name ci-postgres \
  -e POSTGRES_USER=studybuddy \
  -e POSTGRES_PASSWORD=studybuddy \
  -e POSTGRES_DB=studybuddy \
  -p 5432:5432 \
  pgvector/pgvector:pg17 &
pg_pid=$!

docker run -d --name ci-redis -p 6379:6379 redis:7-alpine &
redis_pid=$!

wait "$pg_pid"
wait "$redis_pid"

for _ in $(seq 1 60); do
  if docker exec ci-postgres pg_isready -U studybuddy -d studybuddy >/dev/null 2>&1 \
    && docker exec ci-redis redis-cli ping >/dev/null 2>&1; then
    echo "infra ready: postgres + redis"
    exit 0
  fi
  sleep 1
done

echo "infra timeout: postgres + redis"
exit 1