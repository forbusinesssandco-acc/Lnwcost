import type { SyntheticEvent } from "react";
import { elementScrollsVertically } from "@/lib/page-scroll";

const SELLER_SCROLL_MARGIN = 96;

export function verticalScrollOwner(target: EventTarget | null, boundary: HTMLElement): boolean {
  let node = target instanceof Element ? target : null;
  while (node) {
    if (
      node instanceof HTMLElement &&
      elementScrollsVertically(getComputedStyle(node).overflowY, node.scrollHeight, node.clientHeight)
    ) {
      return true;
    }
    if (node === boundary) break;
    node = node.parentElement;
  }
  return false;
}

export function runAfterLayout(fn: () => void) {
  requestAnimationFrame(() => {
    requestAnimationFrame(fn);
  });
}

export function shouldScrollHomeWhenStacksEmptied(
  previousStackCount: number | null,
  nextStackCount: number,
  activeImportJobs: number,
): boolean {
  if (previousStackCount === null || activeImportJobs > 0) return false;
  return previousStackCount > 0 && nextStackCount === 0;
}

/** กลับไปด้านบนหน้าแรก — ใช้ window เดียวกันทั้งเดสก์ท็อปและมือถือ */
export function scrollHomePageToTop() {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  runAfterLayout(() => {
    window.scrollTo({ top: 0, left: 0, behavior: reduce ? "auto" : "smooth" });
  });
}

export const HOME_IMPORT_STACKS_HEAD_ID = "home-import-stacks-head";

export function homeImportStackElementId(stackId: string): string {
  return `home-import-stack-${stackId}`;
}

function scrollElementToPageStart(el: HTMLElement) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const margin = SELLER_SCROLL_MARGIN;
  const top = el.getBoundingClientRect().top + window.scrollY - margin;
  window.scrollTo({ top: Math.max(0, top), behavior: reduce ? "auto" : "smooth" });
}

/**
 * เลื่อนไปการ์ดกลุ่ม — ไม่ใช้หัวข้อ「กลุ่มที่รอบันทึก」กลางทาง
 * (อัปโหลดครั้งแรกการ์ดยังโหลดไม่ทัน ถ้าเลื่อนไปแค่หัวข้อจะดูเหมือนไม่เลื่อน)
 */
export function scrollHomeImportStackIntoView(
  stackId: string,
  onDone?: (scrolledToStack: boolean) => void,
) {
  let attempts = 0;
  const maxAttempts = 180;

  const tick = () => {
    attempts += 1;
    const stackEl = document.getElementById(homeImportStackElementId(stackId));
    if (stackEl) {
      scrollElementToPageStart(stackEl);
      onDone?.(true);
      return;
    }
    if (attempts < maxAttempts) {
      requestAnimationFrame(tick);
      return;
    }
    const head = document.getElementById(HOME_IMPORT_STACKS_HEAD_ID);
    if (head) scrollElementToPageStart(head);
    onDone?.(false);
  };

  runAfterLayout(() => {
    runAfterLayout(tick);
  });
}

function docBounds(el: HTMLElement, scrollY: number) {
  const r = el.getBoundingClientRect();
  const top = r.top + scrollY;
  return { top, height: r.height, bottom: top + r.height };
}

function visibleSpan(bounds: { top: number; bottom: number }, viewTop: number, viewBottom: number) {
  const clipTop = Math.max(viewTop, bounds.top);
  const clipBottom = Math.min(viewBottom, bounds.bottom);
  return Math.max(0, clipBottom - clipTop);
}

/** After collapse, pick a scroll position that fits the most seller rows in the inset viewport. */
function bestScrollAfterSellerCollapse(
  list: HTMLElement,
  siblings: HTMLDetailsElement[],
  closed: HTMLDetailsElement,
): number | null {
  const scrollY = window.scrollY;
  const vh = window.innerHeight;
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - vh);
  const closedIndex = siblings.indexOf(closed);
  if (closedIndex < 0) return null;

  const candidates = new Set<number>([scrollY]);
  candidates.add(docBounds(list, scrollY).top - SELLER_SCROLL_MARGIN);

  for (const row of siblings) {
    const b = docBounds(row, scrollY);
    candidates.add(b.top - SELLER_SCROLL_MARGIN);
    candidates.add(b.bottom - (vh - SELLER_SCROLL_MARGIN));
  }

  const listBounds = docBounds(list, scrollY);
  let best = scrollY;
  let bestScore = -1;

  for (const raw of candidates) {
    const targetScroll = Math.max(0, Math.min(maxScroll, raw));
    const winTop = targetScroll + SELLER_SCROLL_MARGIN;
    const winBottom = targetScroll + vh - SELLER_SCROLL_MARGIN;

    let fullRows = 0;
    let visibleOther = 0;
    for (let i = 0; i < siblings.length; i++) {
      const b = docBounds(siblings[i]!, scrollY);
      const vis = visibleSpan(b, winTop, winBottom);
      if (i === closedIndex) continue;
      visibleOther += vis;
      if (b.height > 0 && vis >= b.height * 0.92) fullRows += 1;
    }

    const listVis = visibleSpan(listBounds, winTop, winBottom);
    const score = fullRows * 1_000_000 + visibleOther + listVis * 0.01;
    if (score > bestScore) {
      bestScore = score;
      best = targetScroll;
    }
  }

  if (Math.abs(best - scrollY) < 4) return null;
  return best;
}

export function scrollDetailsOnToggle(event: SyntheticEvent<HTMLDetailsElement>) {
  const node = event.currentTarget;

  runAfterLayout(() => {
    if (node.open) {
      node.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    const list = node.parentElement;
    if (!list?.classList.contains("home-import-seller-list")) return;

    const siblings = [...list.querySelectorAll<HTMLDetailsElement>("details.home-import-seller")];
    const allCollapsed = siblings.length > 0 && siblings.every((row) => !row.open);

    if (allCollapsed) {
      const docs = list
        .closest(".home-import-stack-body")
        ?.querySelector<HTMLElement>(".home-import-documents");
      if (docs) {
        docs.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
    }

    const nextScroll = bestScrollAfterSellerCollapse(list, siblings, node);

    if (nextScroll == null) {
      node.scrollIntoView({ behavior: "smooth", block: "nearest" });
      return;
    }

    window.scrollTo({ top: nextScroll, behavior: "smooth" });
  });
}
