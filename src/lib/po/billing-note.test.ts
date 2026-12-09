import { describe, expect, it } from "vitest";
import {
  netPayableAfterWht,
  parseBillingIncludedInvoicesJson,
  serializeBillingIncludedInvoices,
  sumBillingIncludedInvoices,
} from "@/lib/po/billing-note";

describe("billing-note", () => {
  it("round-trips included invoices json", () => {
    const rows = [{ docNumber: "IV-001", docDate: "2026-12-01", amount: "10700" }];
    const json = serializeBillingIncludedInvoices(rows);
    expect(parseBillingIncludedInvoicesJson(json)).toEqual(rows);
  });

  it("sums invoice amounts and net after wht", () => {
    expect(
      sumBillingIncludedInvoices([
        { docNumber: "A", docDate: "", amount: "1000" },
        { docNumber: "B", docDate: "", amount: "500.50" },
      ]),
    ).toBe("1500.50");
    expect(netPayableAfterWht("10700.00", "300.00")).toBe("10400.00");
  });
});