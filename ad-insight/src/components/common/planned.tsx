import Link from "next/link";
import type { ReactNode } from "react";
import { Badge, Card, CardHeader, EasyNote, PageHeader } from "@/components/ui/primitives";

/** 아직 만들지 않은 화면 — 무엇을 보여 줄지와 무엇이 필요한지 솔직하게 알린다 */
export function PlannedPage({ title, will, needs, easy, children }: { title: string; will: string[]; needs: { text: string; href?: string }[]; easy: ReactNode; children?: ReactNode }) {
  return (
    <div className="space-y-4">
      <PageHeader title={title} right={<Badge tone="warn">준비 중</Badge>} />
      <EasyNote>{easy}</EasyNote>
      {children}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader title="이 화면에서 보여 줄 것" />
          <ul className="list-disc space-y-1 p-4 pl-8 text-[13px]">{will.map((w) => <li key={w}>{w}</li>)}</ul>
        </Card>
        <Card>
          <CardHeader title="동작하려면 필요한 것" />
          <ul className="list-disc space-y-1 p-4 pl-8 text-[13px]">
            {needs.map((n) => (
              <li key={n.text}>{n.href ? <Link className="text-primary underline" href={n.href}>{n.text}</Link> : n.text}</li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
