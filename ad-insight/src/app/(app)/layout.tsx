import { LogOut } from "lucide-react";
import { logout } from "@/app/actions/auth";
import { FilterBar } from "@/components/filters/filter-bar";
import { MobileNav, Sidebar } from "@/components/layout/sidebar";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Badge } from "@/components/ui/primitives";
import { appMode } from "@/lib/data/mode";
import { getScope } from "@/lib/scope";

const ROLE_LABEL = { SUPER_ADMIN: "최고 관리자", ADMIN: "관리자", ANALYST: "분석 담당자", VIEWER: "조회 전용" } as const;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { session, filters, brands } = await getScope();
  const demo = appMode() === "demo";
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 border-b border-line bg-card/95 backdrop-blur">
          <div className="flex flex-wrap items-center gap-3 px-4 py-2 lg:px-6">
            <MobileNav />
            <FilterBar
              brands={brands.map((b) => ({ id: b.id, name: b.name, color: b.color }))}
              brand={filters.brand}
              preset={filters.preset}
              compare={filters.compare}
              range={filters.range}
              compareRange={filters.compareRange}
            />
            <div className="ml-auto flex items-center gap-2">
              {demo ? (
                <Badge tone="warn" title="데모 데이터가 함께 표시됩니다. 운영 모드(APP_MODE=live)에서는 실제 데이터만 보여요.">
                  데모 모드
                </Badge>
              ) : (
                <Badge tone="good">운영 모드</Badge>
              )}
              <ThemeToggle />
              <span className="hidden text-[12px] text-muted sm:inline">
                {session.name} · {ROLE_LABEL[session.role]}
              </span>
              <form action={logout}>
                <button aria-label="로그아웃" className="rounded p-1.5 text-muted hover:bg-subtle">
                  <LogOut className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-[1680px] px-4 py-5 lg:px-6">{children}</main>
      </div>
    </div>
  );
}
