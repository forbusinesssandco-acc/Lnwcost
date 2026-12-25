import { describe, expect, it } from "vitest";
import { signatureDatesForSheet } from "@/lib/po/signature-slots";

describe("signatureDatesForSheet", () => {
  it("pads missing third slot for sheet columns", () => {
    expect(
      signatureDatesForSheet(
        [
          { label: "ผู้รับสินค้า", name: "", signedDate: "2026-12-01" },
          { label: "ผู้รับเงิน", name: "", signedDate: "2026-12-02" },
        ],
        "inv",
      ),
    ).toEqual(["", "2026-12-02", ""]);
  });

  it("stores user-side dates per column (not counterparty)", () => {
    expect(
      signatureDatesForSheet(
        [
          { label: "ผู้สั่งซื้อ", name: "", signedDate: "2026-12-01" },
          { label: "ผู้ขาย", name: "", signedDate: "2026-12-02" },
          { label: "ผู้อนุมัติ", name: "", signedDate: "2026-12-05" },
        ],
        "po",
      ),
    ).toEqual(["2026-12-01", "", "2026-12-05"]);
  });
});