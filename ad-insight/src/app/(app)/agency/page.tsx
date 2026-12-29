import Link from "next/link";
import { Badge, Card, CardHeader, EasyNote, PageHeader } from "@/components/ui/primitives";
import { AgencyForm } from "@/components/agency/agency-form";
import { prisma } from "@/lib/db/client";
import { getScope } from "@/lib/scope";
import { SAMPLE_AGENCY_TEXT } from "@/lib/demo/holiday";
import { appMode } from "@/lib/data/mode";
import { aiConfigured } from "@/lib/ai/client";
import { expectedPlatforms } from "@/lib/data/ad-platforms";

export default async function AgencyPage() {
  const { brands, brandIds, filters } = await getScope();
  const reports = await prisma.agencyReport.findMany({
    where: { brandId: { in: brandIds } },
    include: { verifications: { orderBy: { createdAt: "desc" }, take: 1 }, brand: true },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  const promos = await prisma.promotion.findMany({ where: { brandId: { in: brandIds } }, orderBy: { startDate: "desc" } });
  // 메타 광고를 하는 브랜드는 행사 기간을 미리 채우지 않는다 (글에 적힌 기간 → 없으면 지난주로 확인)
  const metaBrands = new Set(brands.filter((b) => expectedPlatforms(b).includes("META")).map((b) => b.id));
  const defaults = Object.fromEntries(promos.filter((p) => !metaBrands.has(p.brandId)).map((p) => [p.brandId, p.comparison as Record<string, string>]));
  const defaultBrand = filters.brand !== "all" ? filters.brand : (promos[0]?.brandId ?? brandIds[0]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="광고대행사 검증"
        desc="대행사가 보낸 보고서 · 설명 글을 넣으면, 실제 데이터와 맞는지 · 과장된 곳은 어디인지 · 사장님이 꼭 볼 것과 대행사에 물어볼 것을 정리해 드려요."
      />
      <EasyNote title="이렇게 쓰세요">
        ① 대행사가 카톡 · 메일로 보낸 설명을 복사해서 붙여넣거나 보고서 파일(엑셀 · HTML · CSV)을 올려요. 붙여넣은 글은 그 기간에 사이트에 들어온 실제 숫자(메타 · 네이버 · 자사몰)로 문장마다 확인해요. ② &quot;검증하기&quot;를 누르면 문장마다 맞는지 판정해요. ③ 아래쪽의 &quot;대행사에 보낼 메시지&quot;를 원하는 말투로
        골라 복사해서 보내면 돼요. 외부로 자동 발송하지 않아요.
        {!aiConfigured() ? " (지금은 AI 키 없이 내장 규칙으로 검사해요. 숫자 판정은 똑같이 정확해요.)" : ""}
      </EasyNote>
      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <Card>
          <CardHeader title="새로 검증하기" />
          <div className="p-4">
            <AgencyForm
              brands={brands.filter((b) => brandIds.includes(b.id)).map((b) => ({ id: b.id, name: b.name }))}
              defaultBrand={defaultBrand}
              periodDefaults={defaults}
              sampleText={appMode() === "demo" ? SAMPLE_AGENCY_TEXT : undefined}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="검증 기록" desc="지난 결과를 다시 볼 수 있어요" />
          <ul className="divide-y divide-line">
            {reports.filter((r) => r.verifications.length).length === 0 ? <li className="p-4 text-[13px] text-muted">아직 검증한 보고서가 없어요.</li> : null}
            {reports
              .filter((r) => r.verifications.length)
              .map((r) => {
                const res = r.verifications[0].result as { headline?: string };
                return (
                  <li key={r.id}>
                    <Link href={`/agency/${r.id}`} className="block px-4 py-3 hover:bg-subtle">
                      <p className="flex items-center gap-1.5 text-[13px] font-semibold">
                        {r.title} {r.isSample ? <Badge tone="warn">샘플</Badge> : null}
                      </p>
                      <p className="mt-0.5 text-[12px] text-muted">
                        {r.brand.name} · {r.createdAt.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}
                      </p>
                      {res.headline ? <p className="mt-1 text-[12px]">{res.headline}</p> : null}
                    </Link>
                  </li>
                );
              })}
          </ul>
        </Card>
      </div>
    </div>
  );
}
