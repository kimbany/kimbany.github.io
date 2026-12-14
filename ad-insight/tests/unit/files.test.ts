import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import iconv from "iconv-lite";
import { decodeText, extractReportText, htmlToText } from "@/lib/files/extract-text";

describe("파일 텍스트 추출", () => {
  it("HTML: 스크립트 제거, 표 보존", () => {
    const t = htmlToText('<h1>리포트</h1><script>alert(1)</script><p onclick="x()">ROAS 222%</p><table><tr><th>캠페인</th><th>광고비</th></tr><tr><td>사과</td><td>279,361</td></tr></table>');
    expect(t).not.toContain("alert");
    expect(t).toContain("ROAS 222%");
    expect(t).toContain("사과 | 279,361");
  });
  it("CP949 CSV 자동 인식", () => {
    const buf = iconv.encode("캠페인,광고비\n사과,279361", "cp949");
    const r = decodeText(buf);
    expect(r.encoding).toBe("cp949");
    expect(r.text).toContain("캠페인");
  });
  it("PDF 는 붙여넣기 안내", () => {
    const r = extractReportText("a.pdf", Buffer.from("x"));
    expect(r.ok).toBe(false);
  });
});
