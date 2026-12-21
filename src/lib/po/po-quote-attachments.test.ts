import { describe, expect, it } from "vitest";
import { attachPoQuotePdfs } from "@/lib/po/po-quote-attachments";

const isAtt = (name: string) => name.endsWith(".pdf") && !name.startsWith("PO");

describe("attachPoQuotePdfs", () => {
  it("links only PDFs stamped with lnwcostAttachedPo", () => {
    const documents = [
      {
        kind: "po",
        number: "PO691220-01",
        driveFileId: "po-pdf",
        customerReferenceNo: "QO-20261100016",
      },
    ];
    const out = attachPoQuotePdfs(
      documents,
      [
        {
          id: "a",
          name: "QO-20261100016_quote.pdf",
          url: "https://drive.google.com/file/d/a/view",
        },
        {
          id: "b",
          name: "other.pdf",
          url: "https://drive.google.com/file/d/b/view",
        },
        {
          id: "c",
          name: "linked.pdf",
          url: "https://drive.google.com/file/d/c/view",
          attachedPo: "PO691220-01",
        },
      ],
      new Set(["po-pdf"]),
      isAtt,
    );
    expect(out[0]?.attachments).toEqual([
      { driveFileId: "c", name: "linked.pdf", driveUrl: "https://drive.google.com/file/d/c/view" },
    ]);
  });

  it("does not attach orphan PDFs when there is only one PO", () => {
    const documents = [{ kind: "po", number: "PO691220-01", driveFileId: "po-pdf" }];
    const out = attachPoQuotePdfs(
      documents,
      [{ id: "x", name: "0611691120.pdf", url: "https://drive.google.com/file/d/x/view" }],
      new Set(["po-pdf"]),
      isAtt,
    );
    expect(out[0]?.attachments).toBeUndefined();
  });
});