"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { APP_ICON, APP_NAME, NAV } from "@/lib/nav";
import { cn } from "@/lib/utils";

export function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem("adi-sidebar") ?? "{}");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 저장된 사이드바 상태 복원 (브라우저에서만 가능)
      setCollapsed(!!s.collapsed);
      setClosed(s.closed ?? {});
    } catch {}
  }, []);
  const save = (c: boolean, g: Record<string, boolean>) => localStorage.setItem("adi-sidebar", JSON.stringify({ collapsed: c, closed: g }));
  const Icon = APP_ICON;

  return (
    <aside className={cn("sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-card md:flex", collapsed ? "w-[56px]" : "w-[228px]")}>
      <div className="flex h-12 items-center justify-between border-b border-line px-3">
        {!collapsed && (
          <Link href="/dashboard" className="flex items-center gap-2 text-[13px] font-bold tracking-wide">
            <Icon className="h-4 w-4 text-primary" /> {APP_NAME}
          </Link>
        )}
        <button
          aria-label={collapsed ? "사이드바 펼치기" : "사이드바 접기"}
          className="rounded p-1 text-muted hover:bg-subtle"
          onClick={() => {
            setCollapsed(!collapsed);
            save(!collapsed, closed);
          }}
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
      </div>
      <nav className="flex-1 overflow-y-auto px-2 py-2">
        {NAV.map((g) => (
          <div key={g.title} className="mb-1">
            {!collapsed && (
              <button
                className="flex w-full items-center justify-between px-2 py-1.5 text-[11px] font-semibold text-muted"
                onClick={() => {
                  const next = { ...closed, [g.title]: !closed[g.title] };
                  setClosed(next);
                  save(collapsed, next);
                }}
              >
                {g.title}
                <ChevronDown className={cn("h-3 w-3 transition-transform", closed[g.title] && "-rotate-90")} />
              </button>
            )}
            {(!closed[g.title] || collapsed) &&
              g.items.map((it) => {
                const active = pathname === it.href || pathname.startsWith(`${it.href}/`);
                const I = it.icon;
                return (
                  <Link
                    key={it.href}
                    href={it.href}
                    title={it.label}
                    className={cn(
                      "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px]",
                      active ? "bg-blue-50 font-semibold text-primary dark:bg-blue-950/40" : "text-fg hover:bg-subtle",
                    )}
                  >
                    <I className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="flex-1 truncate">{it.label}</span>}
                    {!collapsed && it.status === "planned" && <span className="text-[10px] text-muted">준비 중</span>}
                  </Link>
                );
              })}
          </div>
        ))}
      </nav>
    </aside>
  );
}

/** 작은 화면용 메뉴 */
export function MobileNav() {
  const pathname = usePathname();
  return (
    <select
      aria-label="메뉴"
      className="h-8 rounded-md border border-line bg-card px-2 text-[13px] md:hidden"
      value={NAV.flatMap((g) => g.items).find((i) => pathname.startsWith(i.href))?.href ?? ""}
      onChange={(e) => (window.location.href = e.target.value)}
    >
      {NAV.map((g) => (
        <optgroup key={g.title} label={g.title}>
          {g.items.map((i) => (
            <option key={i.href} value={i.href}>
              {i.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
