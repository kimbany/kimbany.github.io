import "server-only";
import { prisma } from "@/lib/db/client";
import { allowedBrandIds, requireSession } from "@/lib/auth/session";
import { getFilters } from "@/lib/filters";

/** 현재 화면의 범위: 로그인 사용자 + 허용 브랜드 ∩ 선택 브랜드 + 기간 */
export async function getScope() {
  const session = await requireSession();
  const filters = await getFilters();
  const allowed = await allowedBrandIds(session);
  const brands = await prisma.brand.findMany({ where: { id: { in: allowed } }, orderBy: { sortOrder: "asc" } });
  const brandIds = filters.brand === "all" ? allowed : allowed.filter((id) => id === filters.brand);
  return { session, filters, brands, brandIds };
}
