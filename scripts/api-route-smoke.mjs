#!/usr/bin/env node
/**
 * Smoke-test API routes (no session cookie). Expect 401/400/403 on protected routes — never 500.
 * Usage: node scripts/api-route-smoke.mjs [baseUrl]
 */
const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith("http")) ?? "http://localhost:3000").replace(/\/$/, "");
const cookie = process.env.LNWCOST_SESSION_COOKIE?.trim() ?? "";

const routes = [
  ["GET", "/api/auth/session"],
  ["GET", "/api/auth/google"],
  ["GET", "/api/user/terms"],
  ["GET", "/api/sheets/catalog"],
  ["GET", "/api/sheets/history?spreadsheetId=bad"],
  ["GET", "/api/sheets/captured?spreadsheetId=bad"],
  ["GET", "/api/sheets/files?spreadsheetId=bad"],
  ["GET", "/api/sheets/trash"],
  ["GET", "/api/admin/abuse"],
  ["GET", "/api/drive/folder"],
  ["GET", "/api/drive/download?fileId=bad"],
  ["POST", "/api/auth/logout"],
  ["POST", "/api/auth/switch", {}],
  ["POST", "/api/user/terms", { version: "0" }],
  ["PUT", "/api/user/spreadsheet", { spreadsheetId: "" }],
  ["POST", "/api/sheets/connect", { input: "bad" }],
  ["POST", "/api/sheets/sync", { spreadsheetId: "bad", records: [] }],
  ["POST", "/api/sheets/schema", { spreadsheetId: "bad" }],
  ["POST", "/api/import/preview", { kind: "sheet", input: "https://x" }],
  ["POST", "/api/import/full", {}],
  ["POST", "/api/convert/document", {}],
  ["POST", "/api/extract", {}],
  ["POST", "/api/ocr/vision", {}],
  ["POST", "/api/ocr/paddle", {}],
  ["POST", "/api/sheets/companies", {}],
  ["POST", "/api/sheets/suppliers", {}],
  ["POST", "/api/sheets/create", {}],
  ["POST", "/api/sheets/repair", {}],
  ["POST", "/api/sheets/rename", {}],
  ["POST", "/api/sheets/issued-doc", {}],
  ["POST", "/api/sheets/purchase", {}],
  ["POST", "/api/sheets/projects", {}],
  ["POST", "/api/drive/upload", {}],
];

async function hit(method, path, body) {
  const url = `${base}${path}`;
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (cookie) headers.Cookie = cookie;
  if (method === "POST" || method === "PUT" || method === "DELETE") {
    headers.Origin = base;
  }
  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  let snippet = "";
  try {
    const text = await res.text();
    snippet = text.slice(0, 120);
  } catch {
    snippet = "";
  }
  return { status: res.status, snippet };
}

const failures = [];
for (const [method, path, body] of routes) {
  try {
    const { status, snippet } = await hit(method, path, body);
  if (status >= 500) {
      failures.push({ method, path, status, snippet });
    }
    console.log(`${method} ${path} -> ${status}`);
  } catch (e) {
    failures.push({ method, path, status: 0, snippet: String(e) });
    console.log(`${method} ${path} -> ERROR ${e}`);
  }
}

if (failures.length) {
  console.error("\n500 or network failures:");
  console.error(JSON.stringify(failures, null, 2));
  process.exit(1);
}
if (cookie) {
  const sessionRes = await hit("GET", "/api/auth/session");
  console.log(`\n(session cookie) user present: ${sessionRes.snippet.includes('"email"')}`);
}
console.log(`\nOK: no 5xx smoke${cookie ? " (with session cookie)" : " (no session)"}`);