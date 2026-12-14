import { PlannedPage } from "@/components/common/planned";

export default function Page() {
  return (
    <PlannedPage
      title="경쟁사 분석"
      easy="다른 가게의 가격 · 행사를 참고하는 화면이에요. 네이버 이용약관상 다른 가게 페이지를 자동으로 긁어 오는 기능(크롤링)은 만들지 않아요. 직접 메모하거나, 검색광고 API 가 공식으로 주는 키워드 경쟁 정도만 쓸 거예요."
      will={["경쟁사 가격 · 행사 메모 (직접 입력)", "키워드별 경쟁 정도 (검색광고 API 키워드 도구)", "우리 가격과 비교"]}
      needs={[{ text: "검색광고 API 연결", href: "/settings" }, { text: "경쟁사 메모 입력 화면 (추가 예정)" }]}
    />
  );
}
