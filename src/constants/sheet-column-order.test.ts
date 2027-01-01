import { describe, expect, it } from "vitest";
import {
  ADDRESS_HEADERS,
  BANK_HEADERS,
  COMPANY_HEADERS,
  CONTACT_HEADERS,
  CUSTOMER_HEADERS,
  GOODS_WATCH_HEADERS,
  WORK_CHECKLIST_HEADERS,
  WORK_EVENT_HEADERS,
  WORK_STATUS_HEADERS,
  HISTORY_HEADERS,
  ISSUED_DOC_KINDS,
  LINE_HEADERS,
  PO_RECEIPT_HEADERS,
  PURCHASE_HEADERS,
  PURCHASE_LINE_HEADERS,
  QUOTE_HEADERS,
  REQUIRED_TABS,
  SALES_DOC_HEADERS,
  SALES_DOC_LINE_HEADERS,
  SUPPLIER_HEADERS,
  TAB_NAMES,
} from "@/constants/sheets";
import { issuedDocLineTabTitle, issuedDocTabTitle } from "@/lib/sheets/issued-doc-tabs";

function addressBlockIndex(headers: readonly string[], prefix = ""): number {
  const key = `${prefix}address_line1`;
  return headers.indexOf(key);
}

const CANONICAL_TAB_HEADERS = new Map<string, readonly string[]>([
  [TAB_NAMES.companies, COMPANY_HEADERS],
  [TAB_NAMES.suppliers, SUPPLIER_HEADERS],
  [TAB_NAMES.customers, CUSTOMER_HEADERS],
  [TAB_NAMES.contacts, CONTACT_HEADERS],
  [TAB_NAMES.quotes, QUOTE_HEADERS],
  [TAB_NAMES.lines, LINE_HEADERS],
  [TAB_NAMES.history, HISTORY_HEADERS],
  [TAB_NAMES.banks, BANK_HEADERS],
  [TAB_NAMES.purchases, PURCHASE_HEADERS],
  [TAB_NAMES.purchaseLines, PURCHASE_LINE_HEADERS],
  [TAB_NAMES.goodsWatch, GOODS_WATCH_HEADERS],
  [TAB_NAMES.poReceipts, PO_RECEIPT_HEADERS],
  [TAB_NAMES.workChecklist, WORK_CHECKLIST_HEADERS],
  [TAB_NAMES.workEvents, WORK_EVENT_HEADERS],
  [TAB_NAMES.workStatuses, WORK_STATUS_HEADERS],
  ...ISSUED_DOC_KINDS.flatMap((kind) => {
    const doc = issuedDocTabTitle(kind);
    const line = issuedDocLineTabTitle(kind);
    if (!doc || !line) return [];
    return [
      [doc, SALES_DOC_HEADERS],
      [line, SALES_DOC_LINE_HEADERS],
    ] as const;
  }),
]);

describe("default sheet column order", () => {
  it("covers all 29 system tabs with one canonical header list each", () => {
    expect(REQUIRED_TABS.length).toBe(29);
    expect(CANONICAL_TAB_HEADERS.size).toBe(29);
    const titles = REQUIRED_TABS.map((tab) => tab.title);
    expect(new Set(titles).size).toBe(REQUIRED_TABS.length);
    for (const tab of REQUIRED_TABS) {
      const canonical = CANONICAL_TAB_HEADERS.get(tab.title);
      expect(canonical, tab.title).toBeDefined();
      expect([...tab.headers]).toEqual([...canonical!]);
    }
  });

  it("keeps structured address fields in international order on every tab", () => {
    for (const tab of REQUIRED_TABS) {
      const headers = tab.headers;
      for (const prefix of ["", "seller_", "customer_", "counterparty_"]) {
        const start = addressBlockIndex(headers, prefix);
        if (start < 0) continue;
        expect(headers.slice(start, start + ADDRESS_HEADERS.length)).toEqual(
          ADDRESS_HEADERS.map((column) => `${prefix}${column}`),
        );
      }
    }
  });

  it("groups party contact after address on master tabs", () => {
    for (const headers of [SUPPLIER_HEADERS, CUSTOMER_HEADERS, COMPANY_HEADERS]) {
      const addressStart = addressBlockIndex(headers);
      expect(addressStart).toBeGreaterThan(2);
      expect(headers.indexOf("phone")).toBeGreaterThan(headers.indexOf("address_country_code"));
    }
  });

  it("puts document identity before parties on captured quotes", () => {
    expect(QUOTE_HEADERS.indexOf("doc_number")).toBeLessThan(QUOTE_HEADERS.indexOf("supplier_name"));
    expect(QUOTE_HEADERS.indexOf("seller_address_line1")).toBeLessThan(QUOTE_HEADERS.indexOf("vat_mode"));
    expect(QUOTE_HEADERS.indexOf("customer_address_line1")).toBeLessThan(QUOTE_HEADERS.indexOf("vat_mode"));
    expect(QUOTE_HEADERS.indexOf("created_at")).toBe(QUOTE_HEADERS.length - 2);
    expect(QUOTE_HEADERS.indexOf("updated_at")).toBe(QUOTE_HEADERS.length - 1);
  });

  it("puts counterparty address before totals on every issued document tab", () => {
    for (const kind of ISSUED_DOC_KINDS) {
      const title = issuedDocTabTitle(kind);
      const tab = REQUIRED_TABS.find((entry) => entry.title === title);
      expect(tab?.headers).toEqual(SALES_DOC_HEADERS);
    }
    expect(SALES_DOC_HEADERS.indexOf("counterparty_address_line1")).toBeLessThan(SALES_DOC_HEADERS.indexOf("vat_mode"));
    expect(SALES_DOC_HEADERS.indexOf("updated_at")).toBe(SALES_DOC_HEADERS.length - 1);
  });

  it("orders line and issued-line pricing readably", () => {
    for (const headers of [LINE_HEADERS, SALES_DOC_LINE_HEADERS]) {
      expect(headers.indexOf("printed_unit_price")).toBeLessThan(headers.indexOf("line_amount"));
      expect(headers.indexOf("line_amount")).toBeLessThan(headers.indexOf("vat_rate"));
      expect(headers.at(-1)).toBe("created_at");
    }
  });

  it("keeps primary keys first on auxiliary tabs", () => {
    expect(BANK_HEADERS[0]).toBe("doc_id");
    expect(HISTORY_HEADERS[0]).toBe("history_id");
    expect(PURCHASE_HEADERS[0]).toBe("purchase_id");
    expect(GOODS_WATCH_HEADERS[0]).toBe("watch_id");
    expect(PURCHASE_LINE_HEADERS[0]).toBe("purchase_id");
    expect(PURCHASE_HEADERS.at(-1)).toBe("created_at");
    expect(GOODS_WATCH_HEADERS.at(-1)).toBe("doc_missing");
  });
});
