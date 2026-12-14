import { cn } from "@/lib/utils";
import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

export function Card({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-[10px] border border-line bg-card", className)} {...p} />;
}

export function CardHeader({ title, desc, right, className }: { title: ReactNode; desc?: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-3 border-b border-line px-4 py-3", className)}>
      <div className="min-w-0">
        <h3 className="text-[14px] font-semibold">{title}</h3>
        {desc ? <p className="mt-0.5 text-[12px] text-muted">{desc}</p> : null}
      </div>
      {right}
    </div>
  );
}

type Variant = "primary" | "secondary" | "ghost" | "danger";
export function Button({ variant = "secondary", size = "md", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed",
        size === "sm" ? "h-7 px-2.5 text-[12px]" : "h-9 px-3.5 text-[13px]",
        variant === "primary" && "bg-primary text-white hover:bg-blue-700",
        variant === "secondary" && "border border-line bg-card hover:bg-subtle",
        variant === "ghost" && "hover:bg-subtle",
        variant === "danger" && "bg-bad text-white hover:bg-red-700",
        className,
      )}
      {...p}
    />
  );
}

export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn("h-9 w-full rounded-md border border-line bg-card px-3 text-[13px] outline-none focus:border-primary", className)} {...p} />;
}

export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn("w-full rounded-md border border-line bg-card p-3 text-[13px] leading-relaxed outline-none focus:border-primary", className)} {...p} />;
}

export function Select({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn("h-9 rounded-md border border-line bg-card px-2.5 text-[13px] outline-none focus:border-primary", className)} {...p} />;
}

export function Label({ className, ...p }: HTMLAttributes<HTMLLabelElement> & { htmlFor?: string }) {
  return <label className={cn("mb-1 block text-[12px] font-medium text-muted", className)} {...p} />;
}

type Tone = "good" | "bad" | "warn" | "neutral" | "info";
export function Badge({ tone = "neutral", className, ...p }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium",
        tone === "good" && "bg-green-50 text-good dark:bg-green-950/40",
        tone === "bad" && "bg-red-50 text-bad dark:bg-red-950/40",
        tone === "warn" && "bg-amber-50 text-warn dark:bg-amber-950/40",
        tone === "info" && "bg-blue-50 text-primary dark:bg-blue-950/40",
        tone === "neutral" && "bg-subtle text-muted",
        className,
      )}
      {...p}
    />
  );
}

export function PageHeader({ title, desc, right }: { title: string; desc?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[20px] font-bold tracking-tight">{title}</h1>
        {desc ? <p className="mt-1 text-[13px] text-muted">{desc}</p> : null}
      </div>
      {right}
    </div>
  );
}

/** 광고를 몰라도 이해할 수 있게 덧붙이는 쉬운 설명 상자 */
export function EasyNote({ children, title = "쉽게 말하면", className }: { children: ReactNode; title?: string; className?: string }) {
  return (
    <div className={cn("rounded-md border border-blue-100 bg-blue-50/60 px-3 py-2.5 text-[13px] leading-relaxed dark:border-blue-900 dark:bg-blue-950/30", className)}>
      <span className="mr-1.5 font-semibold text-primary">{title}</span>
      {children}
    </div>
  );
}

export function Empty({ title, desc, action }: { title: string; desc?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <p className="text-[14px] font-semibold">{title}</p>
      {desc ? <p className="max-w-md text-[13px] text-muted">{desc}</p> : null}
      {action}
    </div>
  );
}
