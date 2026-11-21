import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald";

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" | "danger" }) {
  const styles = {
    primary: "bg-emerald text-white disabled:opacity-40",
    quiet: "border border-line bg-white text-ink",
    danger: "bg-amber text-white",
  }[variant];
  return (
    <button
      className={`spring min-h-12 rounded-2xl px-4 font-medium touch-manipulation disabled:transform-none ${styles} ${focus} ${className}`}
      {...props}
    />
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`min-h-12 w-full rounded-2xl border border-line bg-white px-3 text-base text-ink outline-none focus:border-emerald ${props.className ?? ""}`}
    />
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-3xl bg-white p-4 shadow-[0_8px_30px_rgba(10,10,10,0.04)] ${className}`}>{children}</section>
  );
}
