import { PlannedPage } from "@/components/common/planned";

export default function Page() {
  return (
    <PlannedPage
      title="검색어 분석"
      easy="사람들이 어떤 단어를 검색해서 광고를 눌렀는지, 그 단어로 실제로 팔렸는지 보는 화면이에요. 돈만 쓰고 안 팔리는 검색어를 찾아 대행사에 '제외 키워드' 등록을 요청할 때 써요."
      will={["검색어별 광고비 · 클릭 · 전환", "돈만 쓰고 판매 0건인 검색어 목록", "브랜드 검색어(몽프루이 · 귤타민)와 일반 검색어 구분", "대행사에 보낼 제외 요청 목록"]}
      needs={[{ text: "검색광고 API 연결 (검색어 보고서 · EXPKEYWORD)", href: "/settings" }, { text: "또는 검색광고 관리시스템의 검색어 보고서 업로드 (업로드 형식 추가 예정)" }]}
    />
  );
}
