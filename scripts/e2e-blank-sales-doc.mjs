/**
 * E2E: หลังล็อกอิน (mock) และ IndexedDB บริษัทว่าง — กดสร้างใบสั่งซื้อไม่ควรไป /settings
 * รัน: npm run e2e:blank-sales-doc  (ต้องมี dev server ที่ E2E_BASE_URL)
 */
import puppeteer from "puppeteer-core";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const CHROME =
  process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const SUB = "e2e-blank-doc-sub";
const SHEET = "e2e-sheet-mock";

const sessionJson = {
  configured: true,
  visionConfigured: true,
  dbConfigured: false,
  user: {
    sub: SUB,
    email: "e2e@local.test",
    name: "E2E",
    spreadsheetId: SHEET,
  },
  accounts: [{ sub: SUB, email: "e2e@local.test", name: "E2E" }],
  legal: {
    requiredVersion: "2569-12-2",
    acceptedVersion: "2569-12-2",
    acceptedAt: "2026-01-01T00:00:00.000Z",
  },
};

const companyRows = {
  rows: [
    {
      company_id: "e2e-co-1",
      company_name: "บริษัท E2E จำกัด",
      tax_id: "0100000000001",
      branch: "สำนักงานใหญ่",
      branch_code: "00000",
      note: "",
      payment_terms: "",
      phone: "",
      email: "",
      bank_name: "",
      bank_account_number: "",
      bank_account_name: "",
      prompt_pay_id: "",
      quote_validity_text: "",
      quote_deposit_terms: "",
      quote_work_scope: "",
      doc_number_rules: "",
      created_at: new Date().toISOString(),
    },
  ],
};

function mockApi(url, method) {
  if (url.includes("/api/auth/session")) return sessionJson;
  if (url.includes("/api/sheets/companies")) return companyRows;
  if (url.includes("/api/")) return method === "GET" ? {} : { ok: true };
  return null;
}

async function main() {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  try {
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    page.on("request", (req) => {
      const url = req.url();
      if (!url.startsWith(BASE)) {
        req.continue();
        return;
      }
      const body = mockApi(url, req.method());
      if (body !== null) {
        req.respond({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(body),
        });
        return;
      }
      req.continue();
    });

    await page.goto(BASE, { waitUntil: "networkidle2", timeout: 120_000 });
    await page.waitForFunction(
      () => [...document.querySelectorAll("button")].some((b) => b.textContent?.includes("ใบสั่งซื้อ")),
      { timeout: 60_000 },
    );

    await page.evaluate(async (sub) => {
      const name = `lnwcost-companies:${encodeURIComponent(sub)}`;
      await new Promise((resolve, reject) => {
        const req = indexedDB.deleteDatabase(name);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
        req.onblocked = () => resolve();
      });
    }, SUB);

    const companiesResponse = page.waitForResponse(
      (r) => r.url().includes("/api/sheets/companies") && r.status() === 200,
      { timeout: 45_000 },
    );

    await page.evaluate(() => {
      const btn = [...document.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("ใบสั่งซื้อ"),
      );
      if (!btn) throw new Error("po_button_missing");
      btn.click();
    });

    await companiesResponse;

    const url = () => page.url();
    if (url().includes("/settings")) {
      console.error("FAIL: ไปหน้าตั้งค่าแทนที่จะเปิดตัวแก้ไข", url());
      process.exitCode = 1;
      return;
    }

    try {
      await page.waitForSelector("#po-company", { timeout: 90_000 });
    } catch {
      const snippet = await page.evaluate(() => document.body.innerText.slice(0, 800));
      console.error("FAIL: ไม่เห็นช่องบริษัท (#po-company)", url(), "\n---\n", snippet);
      process.exitCode = 1;
      return;
    }

    if (url().includes("/settings")) {
      console.error("FAIL: ไปหน้าตั้งค่าหลังเปิด editor", url());
      process.exitCode = 1;
      return;
    }
    console.log("PASS: ดึงบริษัทจากชีตแล้วเปิดใบสั่งซื้อบนหน้าหลัก (ไม่เด้งตั้งค่า)");
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error("FAIL:", error);
  process.exitCode = 1;
});