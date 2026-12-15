export function LegalToc({ items }: { items: { id: string; label: string }[] }) {
  return (
    <nav className="legal-read-toc" aria-label="สารบัญ">
      <p className="legal-read-toc-title">สารบัญ</p>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <a href={`#${item.id}`}>{item.label}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}