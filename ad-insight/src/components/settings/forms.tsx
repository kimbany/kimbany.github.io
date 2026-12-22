"use client";
import { useActionState, useState } from "react";
import { saveAiModel, saveBrandTargets, saveCredential } from "@/app/actions/settings";
import { Button, Input, Label, Select } from "@/components/ui/primitives";
import { AD_NETWORKS } from "@/lib/analysis/channels";

type R = { ok?: boolean; error?: string; message?: string };
const Msg = ({ s }: { s: R | null }) => (s?.error ? <p className="text-[12px] text-bad">{s.error}</p> : s?.message ? <p className="text-[12px] text-good">{s.message}</p> : null);

export function BrandTargetsForm({ brand }: { brand: { id: string; name: string; targetRoas: string; targetMarginRate: string; targetDailySales: string; agencyFeeRate: string; externalAds: string | null; naverAds: string | null } }) {
  const ext = (brand.externalAds ?? "").split(",");
  const naver = brand.naverAds === null ? ["sa", "gfa"] : brand.naverAds.split(",");
  const [s, act, pending] = useActionState(saveBrandTargets, null);
  return (
    <form action={act} className="grid gap-3 p-4 sm:grid-cols-5">
      <input type="hidden" name="brandId" value={brand.id} />
      <div className="sm:col-span-5 font-medium">{brand.name}</div>
      <div><Label htmlFor={`r-${brand.id}`}>목표 ROAS (%)</Label><Input id={`r-${brand.id}`} name="targetRoas" defaultValue={brand.targetRoas} inputMode="decimal" /></div>
      <div><Label htmlFor={`m-${brand.id}`}>목표 이익률 (%)</Label><Input id={`m-${brand.id}`} name="targetMarginRate" defaultValue={brand.targetMarginRate} inputMode="decimal" /></div>
      <div><Label htmlFor={`d-${brand.id}`}>목표 하루 매출 (원)</Label><Input id={`d-${brand.id}`} name="targetDailySales" defaultValue={brand.targetDailySales} inputMode="numeric" /></div>
      <div><Label htmlFor={`f-${brand.id}`}>대행 수수료 (광고비의 %)</Label><Input id={`f-${brand.id}`} name="agencyFeeRate" defaultValue={brand.agencyFeeRate} inputMode="decimal" /></div>
      <fieldset className="sm:col-span-5 text-[13px]">
        <legend className="mb-1 text-[12px] font-medium text-muted">이 브랜드가 하는 네이버 광고 — 광고비 합계는 여기 고른 광고의 숫자가 모두 있을 때만 내요</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" name="naverAds" value="sa" defaultChecked={naver.includes("sa")} />네이버 검색광고</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" name="naverAds" value="gfa" defaultChecked={naver.includes("gfa")} />네이버 GFA (디스플레이)</label>
        </div>
      </fieldset>
      <fieldset className="sm:col-span-4 text-[13px]">
        <legend className="mb-1 text-[12px] font-medium text-muted">
          네이버 밖에서 하는 광고 {brand.externalAds === null ? <span className="text-warn">(아직 안 정함)</span> : null} — 메타를 고르면 메타 광고비도 합계에 넣고, 유입 분석에서 facebook · criteo 같은 주소가 광고인지 공유인지 나눌 때도 써요
        </legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {AD_NETWORKS.map((n) => (
            <label key={n.key} className="inline-flex items-center gap-1.5">
              <input type="checkbox" name="externalAds" value={n.key} defaultChecked={ext.includes(n.key)} />
              {n.label}
            </label>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-muted">하나도 안 고르고 저장하면 &lsquo;외부 광고 없음&rsquo;으로 봐요.</p>
      </fieldset>
      <div className="flex items-end gap-2"><Button type="submit" disabled={pending}>저장</Button><Msg s={s} /></div>
    </form>
  );
}

export function AiModelForm({ current }: { current: string }) {
  const [s, act, pending] = useActionState(saveAiModel, null);
  return (
    <form action={act} className="flex flex-wrap items-end gap-2 p-4">
      <div><Label htmlFor="aiModel">사용할 AI 모델 이름</Label><Input id="aiModel" name="aiModel" defaultValue={current} placeholder="비우면 환경변수 OPENAI_MODEL" /></div>
      <Button type="submit" disabled={pending}>저장</Button>
      <Msg s={s} />
    </form>
  );
}

export function CredentialForm({ brands, cafe24Redirect }: { brands: { id: string; name: string }[]; cafe24Redirect: string }) {
  const [kind, setKind] = useState("NAVER_SEARCHAD");
  // 저장하면 브라우저가 입력칸을 처음 상태로 되돌린다. 종류 선택도 처음(검색광고)으로 맞춰 화면과 입력칸이 어긋나지 않게 한다.
  const [s, act, pending] = useActionState(async (prev: R | null, fd: FormData) => {
    const r = await saveCredential(prev, fd);
    if (r?.ok) setKind("NAVER_SEARCHAD");
    return r;
  }, null);
  return (
    <form action={act} className="space-y-3 p-4" autoComplete="off">
      <input type="hidden" name="kind" value={kind} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="cb">브랜드</Label>
          <Select id="cb" name="brandId" className="w-full">{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
        </div>
        <div>
          <Label htmlFor="ck">종류</Label>
          <Select id="ck" value={kind} onChange={(e) => setKind(e.target.value)} className="w-full">
            <option value="NAVER_SEARCHAD">네이버 검색광고 API</option>
            <option value="NAVER_COMMERCE">스마트스토어 커머스 API</option>
            <option value="META_ADS">메타 광고 (페이스북 · 인스타그램)</option>
            <option value="CAFE24">카페24 자사몰</option>
          </Select>
        </div>
        <div><Label htmlFor="cl">이름 (선택)</Label><Input id="cl" name="label" placeholder="예: 귤타민 검색광고" /></div>
      </div>
      {kind === "NAVER_SEARCHAD" ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <div><Label htmlFor="c1">고객 ID (CUSTOMER_ID)</Label><Input id="c1" name="customerId" inputMode="numeric" autoComplete="off" /></div>
          <div><Label htmlFor="c2">액세스 라이선스 (API KEY)</Label><Input id="c2" name="apiKey" type="password" autoComplete="new-password" /></div>
          <div><Label htmlFor="c3">비밀키 (SECRET KEY)</Label><Input id="c3" name="secretKey" type="password" autoComplete="new-password" /></div>
          <p className="text-[12px] text-muted sm:col-span-3">검색광고 관리시스템 › 도구 › API 사용 관리에서 받을 수 있어요.</p>
        </div>
      ) : kind === "CAFE24" ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <div><Label htmlFor="f1">쇼핑몰 ID</Label><Input id="f1" name="mallId" placeholder="예: monfruit (관리자 주소 앞부분)" /></div>
          <div><Label htmlFor="f2">Client ID</Label><Input id="f2" name="clientId" /></div>
          <div><Label htmlFor="f3">Client Secret Key</Label><Input id="f3" name="clientSecret" type="password" autoComplete="new-password" /></div>
          <div className="space-y-1 text-[12px] text-muted sm:col-span-3">
            <p>카페24 개발자센터 › App 관리 › 앱 › 개발정보에서 받을 수 있어요. 개발정보의 <b>Redirect URI</b> 칸에는 아래 주소를 그대로 넣어 주세요.</p>
            <p><code className="rounded bg-subtle px-1.5 py-0.5 text-fg select-all">{cafe24Redirect}</code></p>
            <p>권한은 <b>주문(Order) 읽기</b>와 <b>접속통계(Analytics) 읽기</b>만 있으면 돼요. 저장한 뒤 위 목록의 &lsquo;카페24 로그인으로 연결&rsquo;을 누르면 카페24 화면에서 한 번 동의하면 끝나요. 주문 내용 중 고객 정보는 저장하지 않고 날짜별 합계만 저장해요.</p>
          </div>
        </div>
      ) : kind === "META_ADS" ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <div><Label htmlFor="m1">광고 계정 ID</Label><Input id="m1" name="adAccountId" placeholder="act_1234567890" /></div>
          <div><Label htmlFor="m2">시스템 사용자 토큰 (ads_read)</Label><Input id="m2" name="accessToken" type="password" autoComplete="new-password" /></div>
          <div><Label htmlFor="m3">앱 시크릿 (선택)</Label><Input id="m3" name="appSecret" type="password" autoComplete="new-password" placeholder="넣으면 호출에 서명을 붙여요" /></div>
          <p className="text-[12px] text-muted sm:col-span-3">
            메타 비즈니스 설정 › 사용자 › 시스템 사용자에서 만든 토큰이에요. 권한은 <b>ads_read</b>(광고 성과 보기)만 고르세요. 광고 계정은 &lsquo;성과 보기&rsquo; 권한으로만 연결하면 돼요. 이 사이트는 메타 광고를 바꾸지 않고 성과만 읽어요.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <div><Label htmlFor="c4">애플리케이션 ID</Label><Input id="c4" name="clientId" /></div>
          <div><Label htmlFor="c5">애플리케이션 시크릿</Label><Input id="c5" name="clientSecret" type="password" autoComplete="new-password" /></div>
          <div><Label htmlFor="c6">판매자 계정 ID (비워 두세요)</Label><Input id="c6" name="accountId" placeholder="솔루션 업체용. 내 스토어면 비워 두기" /></div>
          <p className="text-[12px] text-muted sm:col-span-3">커머스API센터(apicenter.commerce.naver.com)에서 애플리케이션을 등록하면 받을 수 있어요. 주문 · 상품 &apos;조회&apos; 권한만 있으면 돼요.</p>
        </div>
      )}
      <div className="flex items-center gap-2">
        <Button type="submit" variant="primary" disabled={pending}>암호화해서 저장</Button>
        <Msg s={s} />
      </div>
      <p className="text-[12px] text-muted">비밀키는 서버에서 암호화해 저장하고, 저장한 뒤에는 화면에 다시 보여 주지 않아요. 이 사이트는 광고 입찰가 · 예산 · 켜기/끄기를 바꾸는 기능이 없어요 (조회만 해요).</p>
    </form>
  );
}
