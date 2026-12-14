import { PlannedPage } from "@/components/common/planned";

export default function Page() {
  return (
    <PlannedPage
      title="고객 및 유입"
      easy="손님이 어디서 들어왔는지(검색 · 광고 · 직접 방문 등), 새 손님인지 다시 온 손님인지 보는 화면이에요. 고객 이름 · 연락처 · 주소는 저장하지 않고, 알아볼 수 없게 바꾼 번호로만 셉니다."
      will={["유입 경로별 방문 · 구매", "신규 vs 재구매 고객 비율", "재구매까지 걸린 기간"]}
      needs={[{ text: "스마트스토어 통계(유입 분석) 파일 업로드 — 업로드 형식 추가 예정" }, { text: "커머스 API 주문 조회 (재구매 계산용, 가명 처리)", href: "/settings" }]}
    />
  );
}
