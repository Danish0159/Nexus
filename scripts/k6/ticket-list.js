/**
 * k6 load test — ticket list endpoint.
 *
 * Install k6: https://k6.io/docs/get-started/installation/
 * Run from repo root (API must be up):
 *
 *   k6 run scripts/k6/ticket-list.js
 *
 * Optional env overrides:
 *   k6 run -e API_URL=http://localhost:4000 -e VUS=20 -e DURATION=30s scripts/k6/ticket-list.js
 */
import http from "k6/http";
import { check, sleep } from "k6";

const BASE = __ENV.API_URL || "http://localhost:4000";
const PROJECT_ID = __ENV.PROJECT_ID || "seed-project-platform";

export const options = {
  vus: Number(__ENV.VUS || 10),
  duration: __ENV.DURATION || "30s",
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500"],
  },
};

export function setup() {
  const loginRes = http.post(
    `${BASE}/api/v1/auth/login`,
    JSON.stringify({
      email: __ENV.EMAIL || "member@acme.test",
      password: __ENV.PASSWORD || "password123",
    }),
    { headers: { "Content-Type": "application/json" } },
  );

  check(loginRes, { "login ok": (r) => r.status === 200 });
  const body = loginRes.json();
  return { token: body.accessToken };
}

export default function (data) {
  const res = http.get(
    `${BASE}/api/v1/projects/${PROJECT_ID}/tickets?limit=10`,
    { headers: { Authorization: `Bearer ${data.token}` } },
  );

  check(res, {
    "status 200": (r) => r.status === 200,
    "has tickets array": (r) => Array.isArray(r.json("tickets")),
  });

  sleep(0.3);
}
