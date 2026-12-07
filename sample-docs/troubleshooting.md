# Payment-Service Troubleshooting Guide

## Redis connection refused (ECONNREFUSED 6379)

If the service logs `RedisConnectionRefused` or `connect ECONNREFUSED` on port 6379, the cache is unreachable.
First check that the `redis` container is running with `docker compose ps`. In production the service reads
`REDIS_URL` from the environment; make sure it points to the `redis` hostname and not `localhost`.
Restart the cache with `docker compose restart redis`. Checkout requests fall back to the database while Redis is down.

## Database authentication failures

`password authentication failed for user "app"` means the `DATABASE_URL` credentials no longer match the database.
Rotate the secret in the deployment config and redeploy. Never edit `pg_hba.conf` to use `trust` authentication.

## Payment gateway timeouts

Timeouts from the payment gateway are retried three times with exponential backoff. If the error persists beyond
10 minutes, open the gateway status page and switch `PAYMENT_PROVIDER` to the secondary provider in the config map.
