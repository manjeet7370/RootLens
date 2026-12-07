// k6 run -e API_KEY=rl_live_... loadtest/ingest.k6.js
// Set RATE_LIMIT_PER_MIN=5000 (or higher) in .env first, then: docker compose up -d
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    ingest: { executor: 'constant-arrival-rate', rate: 67, timeUnit: '1s', duration: '30s', preAllocatedVUs: 50 }, // ~2,000 requests
  },
  thresholds: { http_req_duration: ['p(95)<25'], http_req_failed: ['rate<0.01'] },
};

const URL = __ENV.URL || 'http://localhost:5000/api/v1/ingest';
const DUPES = [
  ['RedisConnectionRefused: connect ECONNREFUSED 127.0.0.1:6379', 'Error: x\n    at connectRedis (/app/src/cache.js:42:11)'],
  ['Failed to fetch user_id=1042', 'Error: x\n    at getUser (/app/src/users.js:17:9)'],
  ['Payment gateway timeout after 30000ms', 'Error: x\n    at charge (/app/src/pay.js:88:5)'],
];

export default function () {
  let message, stack;
  if (Math.random() < 0.85) {
    [message, stack] = DUPES[Math.floor(Math.random() * DUPES.length)];            // 85% duplicates
  } else {
    const n = Math.floor(Math.random() * 1e6);                                      // 15% unique
    message = `UniqueError_${n}_failed`.replace(/\d+/g, (d) => String.fromCharCode(97 + (d % 26)).repeat(3));
    stack = `Error: x\n    at handler${n % 300} (/app/src/h${n % 300}.js:${n % 90}:3)`;
  }
  const res = http.post(URL, JSON.stringify({ message, stack, endpoint: 'POST /api/checkout' }), {
    headers: { 'Content-Type': 'application/json', 'x-api-key': __ENV.API_KEY },
  });
  check(res, { accepted: (r) => r.status === 202 });
}
