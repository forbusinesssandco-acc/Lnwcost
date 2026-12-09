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
        0,
      ),
    ).toEqual(["2026-12-01", "", ""]);
  });

  it("keeps only company signature date column", () => {
    expect(
      signatureDatesForSheet(
        [
          { label: "ผู้รับสินค้า", name: "", signedDate: "2026-12-01" },
          { label: "ผู้รับเงิน", name: "", signedDate: "2026-12-08" },
          { label: "ผู้อนุมัติ", name: "", signedDate: "2026-12-05" },
        ],
        1,
      ),
    ).toEqual(["", "2026-12-08", ""]);
  });
});