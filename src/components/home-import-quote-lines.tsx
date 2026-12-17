"use client";

import { LineItemDetail } from "@/components/ui";
import { lineItemDisplayFromParts } from "@/lib/line-item-display";
import { withoutZeroFraction, type QuoteView } from "@/lib/home-import/quote-view";

export function QuoteLinesTable({ quote }: { quote: QuoteView }) {
  if (quote.lines.length === 0) {
    return <p className="px-4 py-3 text-sm text-muted">{quote.note || "ยังไม่มีรายการในใบนี้"}</p>;
  }
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-b border-line/45 bg-[var(--glass-fill-subtle)] px-3 py-2.5 text-sm md:px-4">
        <span className="text-muted">เลขที่ใบเสนอราคา</span>
        <span className="num text-ink">{quote.docNumber || "—"}</span>
      </div>
      <div className="lnw-scrollbar-h px-2 py-2 md:px-3 md:py-2.5">
      <table className="w-full min-w-[36rem] border-collapse text-sm [&_td]:align-top [&_th]:align-top">
        <caption className="sr-only">
          รายการ {quote.seller}
          {quote.docNumber ? ` เลขที่ใบเสนอราคา ${quote.docNumber}` : ""}
        </caption>
        <thead>
          <tr className="border-b border-line/60 text-muted">
            <th scope="col" className="num w-11 px-2 py-2.5 text-left md:px-3">
              <span className="sr-only">ลำดับ</span>
            </th>
            <th scope="col" className="min-w-[14rem] px-2 py-2.5 text-left md:px-3">
              รายการ
            </th>
            <th scope="col" className="num w-[6.5rem] px-2 py-2.5 text-right md:px-3">
              จำนวน
            </th>
            <th scope="col" className="num w-[7.5rem] px-2 py-2.5 text-right md:px-3">
              ราคา/หน่วย
            </th>
            <th scope="col" className="num w-[7.5rem] px-2 py-2.5 text-right md:px-3">
              รวม
            </th>
          </tr>
        </thead>
        <tbody>
          {quote.lines.map((line, index) => {
            const display = lineItemDisplayFromParts(line.name, line.sku, line.spec);
            return (
            <tr key={`${quote.id}-line-${index}`} className="border-b border-line/35 last:border-b-0">
              <td className="num px-2 py-2.5 text-muted md:px-3">{index + 1}</td>
              <td className="max-w-[min(22rem,48vw)] px-2 py-2 md:px-3">
                <LineItemDetail
                  name={display.primary}
                  spec={display.secondary}
                  pricingMeta={{ unit: line.unit }}
                  pricingChipsAfterSpec
                  omitPricingKeys={["unitPrice", "discount", "total"]}
                />
              </td>
              <td className="num px-2 py-2.5 text-right text-ink md:px-3">
                {line.quantity}
                <span className="text-muted"> {line.unit}</span>
              </td>
              <td className="num px-2 py-2.5 text-right md:px-3">{line.unitPrice}</td>
              <td className="num px-2 py-2.5 text-right md:px-3">{line.lineAmount}</td>
            </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t border-line/70 bg-[var(--glass-fill-subtle)]">
            <td colSpan={3} className="px-2 py-2.5 text-muted md:px-3">
              รวมภาษีมูลค่าเพิ่ม 7%
            </td>
            <td colSpan={2} className="num px-2 py-2.5 text-right text-ink md:px-3">
              {quote.total > 0 ? withoutZeroFraction(quote.totalLabel) : "—"}
            </td>
          </tr>
        </tfoot>
      </table>
      </div>
    </>
  );
}
