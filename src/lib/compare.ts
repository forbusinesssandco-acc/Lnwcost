import Decimal from "decimal.js";
import { namesComparable } from "@/lib/fuzzy-match";

export interface PriceOffer {
  supplierId: string;
  supplierName: string;
  itemName: string;
  standardUnit: string;
  unitPrice: string;
  recordedAt: string;
  sku?: string;
}

export interface SupplierPriceRow {
  supplierId: string;
  supplierName: string;
  unitPrice: string;
  previousPrice: string | null;
  increased: boolean;
}

export interface PriceGroup {
  title: string;
  standardUnit: string;
  bestSupplierId: string;
  bestPrice: string;
  rows: SupplierPriceRow[];
}

export function analyzePrices(offers: PriceOffer[]): PriceGroup[] {
  const groups: { seed: string; unit: string; sku: string; offers: PriceOffer[] }[] = [];
  const ordered = [...offers].sort((left, right) => left.recordedAt.localeCompare(right.recordedAt));

  for (const offer of ordered) {
    const code = (offer.sku ?? "").trim().toLowerCase();
    const existing = groups.find((group) => {
      if (group.unit !== offer.standardUnit) return false;
      const groupCode = group.sku.trim().toLowerCase();
      if (groupCode && code) return groupCode === code;
      return namesComparable(group.seed, offer.itemName);
    });
    if (existing) {
      existing.offers.push(offer);
      if (!existing.sku && code) existing.sku = offer.sku?.trim() ?? "";
    } else groups.push({ seed: offer.itemName, unit: offer.standardUnit, sku: offer.sku?.trim() ?? "", offers: [offer] });
  }

  return groups.map((group) => {
    const bySupplier = new Map<string, PriceOffer[]>();
    for (const offer of group.offers) {
      const list = bySupplier.get(offer.supplierId) ?? [];
      list.push(offer);
      bySupplier.set(offer.supplierId, list);
    }

    const rows: SupplierPriceRow[] = [...bySupplier.values()].map((list) => {
      const sorted = [...list].sort((left, right) => left.recordedAt.localeCompare(right.recordedAt));
      const latest = sorted.at(-1)!;
      const previous = sorted.length > 1 ? sorted[sorted.length - 2] : undefined;
      const increased = previous ? new Decimal(latest.unitPrice).gt(previous.unitPrice) : false;
      return {
        supplierId: latest.supplierId,
        supplierName: latest.supplierName,
        unitPrice: latest.unitPrice,
        previousPrice: previous?.unitPrice ?? null,
        increased,
      };
    });

    const best = rows.reduce((lowest, row) =>
      new Decimal(row.unitPrice).lt(lowest.unitPrice) ? row : lowest,
    );
    const newest = [...group.offers].sort((left, right) => right.recordedAt.localeCompare(left.recordedAt))[0];

    return {
      title: newest?.itemName ?? group.seed,
      standardUnit: group.unit,
      bestSupplierId: best.supplierId,
      bestPrice: best.unitPrice,
      rows,
    };
  });
}
