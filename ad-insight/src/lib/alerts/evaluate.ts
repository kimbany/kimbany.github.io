/**
 * 알림 규칙 평가 (순수 함수). 가진 데이터로 판단할 수 있는 규칙만 알림을 만들고,
 * 데이터가 없어 판단할 수 없는 규칙은 needsData 로 돌려준다 (가짜로 '정상'이라고 하지 않는다).
 */
import { D, type Num } from "@/lib/calc/decimal";
import { breakEvenRoas } from "@/lib/calc/metrics";
import { won } from "@/lib/format";
import { DEFAULT_ALERT_RULES } from "./defaults";

export type Severity = "URGENT" | "WARNING" | "INFO" | "OPPORTUNITY";

export interface AlertInput {
  brandName: string;
  rangeKey: string;
  grossSales: Num | null;
  netSales: Num | null;
  adSpend: Num | null;
  adRevenueSimpleSum: Num | null;
  /** 일별 매출 (날짜 오름차순, 비어 있는 날은 null) */
  dailySales: { date: string; value: number | null }[];
  dailyAdSpend: { date: string; value: number | null }[];
  campaigns: { name: string; spend: Num; roas: Num }[];
  /** 캠페인 숫자의 기간 (예: '2026-11-14~2026-12-13'). 모르면 생략 */
  campaignPeriod?: string;
  /** 광고비 차감 전 공헌이익률(소수). 원가 미등록이면 null */
  marginRate: number | null;
  failedSyncJobs: number;
  hasInventory: boolean;
  hasHourlyBudget: boolean;
  hasRefundData: boolean;
  hasDiscountSchedule: boolean;
}

export interface RuleState {
  kind: string;
  enabled: boolean;
  params: Record<string, number>;
}

export interface NewAlert {
  ruleKind: string;
  severity: Severity;
  title: string;
  message: string;
  evidence: Record<string, string>;
  expectedImpact?: string;
  recommendation?: string;
  /** 무엇을 (어떤 데이터 · 기간) 확인했는지 */
  checked?: string;
  /** 어떤 기준으로 알림을 냈는지 */
  criterion?: string;
  dedupeKey: string;
}

const NEEDS: Record<string, string> = {
  CVR_DROP: "결제건수(커머스 API)와 방문수(통계 파일)는 들어와요. 이 알림 규칙은 아직 만들지 않았어요",
  CPC_SPIKE: "검색광고 클릭 숫자는 들어와요. 이 알림 규칙은 아직 만들지 않았어요",
  CTR_DROP: "검색광고 노출 · 클릭 숫자는 들어와요. 이 알림 규칙은 아직 만들지 않았어요",
  SOLDOUT_AD_SPEND: "상품 재고 · 품절 상태 (지금은 주문만 가져오고 재고는 안 가져와요)",
  MAIN_PRODUCT_AD_OFF: "광고 소재별 상품 연결 정보 (검색광고 API)",
  LOW_STOCK: "상품 재고 (지금은 주문만 가져오고 재고는 안 가져와요)",
  BUDGET_EARLY_EXHAUST: "시간대별 광고비 (검색광고 API 시간대 통계)",
  DISCOUNT_AFTER_EVENT: "상품 할인 일정 (아직 가져오지 않아요)",
  REFUND_SPIKE: "상품별 취소 · 환불 숫자는 주문으로 들어와요. 이 알림 규칙은 아직 만들지 않았어요",
};

function avg(xs: (number | null)[]) {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

export function evaluateAlerts(input: AlertInput, rules: RuleState[]): { alerts: NewAlert[]; needsData: { kind: string; label: string; need: string }[] } {
  const alerts: NewAlert[] = [];
  const needsData: { kind: string; label: string; need: string }[] = [];
  const label = (k: string) => DEFAULT_ALERT_RULES.find((r) => r.kind === k)?.label ?? k;
  const on = (k: string) => rules.find((r) => r.kind === k)?.enabled ?? true;
  const p = (k: string) => ({ ...(DEFAULT_ALERT_RULES.find((r) => r.kind === k)?.params ?? {}), ...(rules.find((r) => r.kind === k)?.params ?? {}) });
  const key = (k: string, target = "") => `${k}|${target}|${input.rangeKey}`;

  // 매출 대비 광고비 과다
  if (on("AD_RATIO_OVER") && input.adSpend !== null && input.netSales !== null && D(input.netSales).gt(0)) {
    const ratio = D(input.adSpend).div(D(input.netSales)).times(100);
    const max = p("AD_RATIO_OVER").maxPct;
    if (ratio.gt(max)) {
      alerts.push({
        ruleKind: "AD_RATIO_OVER",
        severity: ratio.gt(max * 1.5) ? "URGENT" : "WARNING",
        title: `${input.brandName}: 번 돈의 ${ratio.toFixed(1)}%를 광고비로 썼어요`,
        message: `순매출 ${won(input.netSales)} 중 광고비가 ${won(input.adSpend)}이에요. 기준(${max}%)보다 높아요. 원가까지 빼면 남는 게 거의 없을 수 있어요.`,
        evidence: { 광고비: won(input.adSpend), 순매출: won(input.netSales), 비율: `${ratio.toFixed(1)}%` },
        recommendation: "광고비보다 덜 판 캠페인부터 대행사에 이유를 물어보세요.",
        dedupeKey: key("AD_RATIO_OVER"),
      });
    }
  }
  // 광고 매출 > 실제 매출
  if (on("AD_REVENUE_OVER_SALES") && input.adRevenueSimpleSum !== null && input.grossSales !== null && D(input.adRevenueSimpleSum).gt(D(input.grossSales))) {
    const over = D(input.adRevenueSimpleSum).minus(D(input.grossSales));
    alerts.push({
      ruleKind: "AD_REVENUE_OVER_SALES",
      severity: "WARNING",
      title: `${input.brandName}: 광고가 말하는 매출이 실제 매출보다 ${won(over)} 많아요`,
      message: "검색광고와 GFA가 같은 주문을 각자 자기 덕분이라고 셌을 수 있어요. 광고 성과를 실제보다 좋게 보게 만들 수 있어요.",
      evidence: { "광고 전환매출 단순 합": won(input.adRevenueSimpleSum), "실제 총매출": won(input.grossSales) },
      recommendation: "대행사에 '중복 제외한 광고 매출'을 요청하세요.",
      dedupeKey: key("AD_REVENUE_OVER_SALES"),
    });
  }
  // 돈만 쓰고 판매 0건
  if (on("ZERO_CONV_SPEND")) {
    const min = p("ZERO_CONV_SPEND").minSpend;
    for (const c of input.campaigns) {
      if (D(c.roas).eq(0) && D(c.spend).gte(min)) {
        alerts.push({
          ruleKind: "ZERO_CONV_SPEND",
          severity: "URGENT",
          title: `${c.name}: 광고비 ${won(c.spend)}을 썼는데 광고로 팔린 게 0건이에요`,
          message: "이 캠페인은 돈만 나가고 광고로 확인된 판매가 없어요.",
          evidence: { 광고비: won(c.spend), ROAS: "0%" },
          expectedImpact: `그대로 두면 같은 기간마다 약 ${won(c.spend)}이 더 나가요`,
          recommendation: "대행사에 이 캠페인을 왜 켜 두는지 · 목적이 뭔지 물어보세요.",
          dedupeKey: key("ZERO_CONV_SPEND", c.name),
        });
      }
    }
  }
  // 손익분기 미달
  if (on("ROAS_BELOW_BREAKEVEN")) {
    if (input.marginRate === null || input.marginRate <= 0) {
      needsData.push({ kind: "ROAS_BELOW_BREAKEVEN", label: label("ROAS_BELOW_BREAKEVEN"), need: "상품 원가 (상품 원가 관리에서 등록)" });
    } else {
      const be = breakEvenRoas(input.marginRate, 0);
      if (be.ok) {
        for (const c of input.campaigns) {
          if (D(c.roas).gt(0) && D(c.roas).lt(be.value)) {
            alerts.push({
              ruleKind: "ROAS_BELOW_BREAKEVEN",
              severity: "WARNING",
              title: `${c.name}: 팔긴 팔았는데 원가 · 광고비 빼면 손해예요`,
              message: `이 캠페인 ROAS ${D(c.roas).toFixed(0)}%는 손익분기 ROAS ${be.value.toFixed(0)}%보다 낮아요.`,
              evidence: { ROAS: `${D(c.roas).toFixed(0)}%`, 손익분기: `${be.value.toFixed(0)}%`, 광고비: won(c.spend) },
              dedupeKey: key("ROAS_BELOW_BREAKEVEN", c.name),
            });
          }
        }
      }
    }
  }
  // 매출 급감 / 광고비 급증: 마지막 날 vs 그 전 lookback 평균
  const spike = (kind: "SALES_DROP" | "SPEND_SPIKE", series: { date: string; value: number | null }[]) => {
    if (!on(kind)) return;
    const pr = p(kind);
    const last = series.at(-1);
    const prev = avg(series.slice(-1 - pr.lookbackDays, -1).map((x) => x.value));
    if (!last || last.value === null || prev === null || prev <= 0 || series.length < 3) {
      needsData.push({ kind, label: label(kind), need: kind === "SALES_DROP" ? "기간 안의 일별 매출" : "기간 안의 일별 광고비 (검색광고 API 연결 또는 일별 보고서 업로드)" });
      return;
    }
    const change = ((last.value - prev) / prev) * 100;
    if (kind === "SALES_DROP" && change <= -pr.pct) {
      alerts.push({
        ruleKind: kind,
        severity: "WARNING",
        title: `${input.brandName}: ${last.date} 매출이 평소보다 ${Math.abs(change).toFixed(0)}% 줄었어요`,
        message: `직전 ${pr.lookbackDays}일 평균 ${won(prev)} → ${won(last.value)}`,
        evidence: { "직전 평균": won(prev), 해당일: won(last.value) },
        dedupeKey: key(kind, last.date),
      });
    }
    if (kind === "SPEND_SPIKE" && change >= pr.pct) {
      alerts.push({
        ruleKind: kind,
        severity: "WARNING",
        title: `${input.brandName}: ${last.date} 광고비가 평소보다 ${change.toFixed(0)}% 늘었어요`,
        message: `직전 ${pr.lookbackDays}일 평균 ${won(prev)} → ${won(last.value)}. 매출도 같이 늘었는지 확인하세요.`,
        evidence: { "직전 평균": won(prev), 해당일: won(last.value) },
        dedupeKey: key(kind, last.date),
      });
    }
  };
  spike("SALES_DROP", input.dailySales);
  spike("SPEND_SPIKE", input.dailyAdSpend);

  if (on("SYNC_FAILED") && input.failedSyncJobs > 0) {
    alerts.push({
      ruleKind: "SYNC_FAILED",
      severity: "WARNING",
      title: `데이터 수집이 ${input.failedSyncJobs}번 실패했어요`,
      message: "네이버에서 데이터를 못 가져왔어요. 화면의 숫자가 최신이 아닐 수 있어요.",
      evidence: { "실패 작업": String(input.failedSyncJobs) },
      recommendation: "데이터 관리 화면에서 오류 내용을 확인하세요.",
      dedupeKey: key("SYNC_FAILED"),
    });
  }

  const has: Record<string, boolean> = {
    SOLDOUT_AD_SPEND: input.hasInventory,
    LOW_STOCK: input.hasInventory,
    BUDGET_EARLY_EXHAUST: input.hasHourlyBudget,
    REFUND_SPIKE: input.hasRefundData,
    DISCOUNT_AFTER_EVENT: input.hasDiscountSchedule,
    CVR_DROP: false,
    CPC_SPIKE: false,
    CTR_DROP: false,
    MAIN_PRODUCT_AD_OFF: false,
  };
  for (const [k, ok] of Object.entries(has)) if (on(k) && !ok) needsData.push({ kind: k, label: label(k), need: NEEDS[k] });
  return { alerts: alerts.map((a) => ({ ...a, ...basisFor(a.ruleKind, p(a.ruleKind), input) })), needsData };
}

/** 알림마다 '무엇을 · 어떤 기준으로' 확인했는지 (결론은 title · message) */
function basisFor(kind: string, pr: Record<string, number>, input: AlertInput): { checked: string; criterion: string } {
  const period = input.rangeKey.replace("~", " ~ ");
  const campPeriod = input.campaignPeriod ? input.campaignPeriod.replace("~", " ~ ") : "가장 최근 캠페인 집계 기간";
  switch (kind) {
    case "AD_RATIO_OVER":
      return { checked: `${period} 순매출(스마트스토어)과 총 광고비(검색광고 + GFA)`, criterion: `광고비 ÷ 순매출이 ${pr.maxPct}%를 넘으면 '주의', ${pr.maxPct * 1.5}%를 넘으면 '긴급'.` };
    case "AD_REVENUE_OVER_SALES":
      return { checked: `${period} 검색광고 + GFA 전환매출 단순 합계와 실제 총매출`, criterion: "광고 쪽 전환매출 합계가 실제 가게 총매출보다 크면 알림. 같은 주문을 두 광고가 각자 셌을 수 있다는 뜻이고, 중복이라고 확정하지는 않아요." };
    case "ZERO_CONV_SPEND":
      return { checked: `${campPeriod} 캠페인별 광고비 · ROAS`, criterion: `광고비가 ${won(pr.minSpend)} 이상인데 ROAS가 0%(광고로 확인된 판매 0건)이면 '긴급'.` };
    case "ROAS_BELOW_BREAKEVEN":
      return { checked: `${campPeriod} 캠페인별 ROAS, 등록한 원가로 계산한 손익분기 ROAS`, criterion: "ROAS가 0%보다 크지만 손익분기 ROAS보다 낮으면 알림 (팔수록 손해일 수 있음)." };
    case "SALES_DROP":
      return { checked: `${period} 일별 총매출 (마지막 날 vs 직전 ${pr.lookbackDays}일 평균)`, criterion: `마지막 날 매출이 직전 ${pr.lookbackDays}일 평균보다 ${pr.pct}% 이상 적으면 알림.` };
    case "SPEND_SPIKE":
      return { checked: `${period} 일별 광고비 (마지막 날 vs 직전 ${pr.lookbackDays}일 평균)`, criterion: `마지막 날 광고비가 직전 ${pr.lookbackDays}일 평균보다 ${pr.pct}% 이상 많으면 알림.` };
    case "SYNC_FAILED":
      return { checked: "최근 2일 동안의 자동 수집 작업 기록", criterion: "실패한 작업이 1개 이상이면 알림." };
    default:
      return { checked: period, criterion: "" };
  }
}
