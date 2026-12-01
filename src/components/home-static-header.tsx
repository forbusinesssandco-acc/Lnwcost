/** Server-rendered LCP shell — matches `PageHeader` typography without client JS. */
export function HomeStaticHeader() {
  return (
    <section className="bento-tile bento-span-6">
      <header className="flex items-center gap-3">
        <span className="inline-flex shrink-0 text-ink" aria-hidden>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            focusable="false"
          >
            <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
            <path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          </svg>
        </span>
        <h1 className="text-[1.75rem] leading-tight text-balance md:text-[2rem]">หน้าหลัก</h1>
      </header>
    </section>
  );
}