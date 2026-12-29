"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Upload } from "lucide-react";
import { Button, Input, Label, Select, Textarea } from "@/components/ui/primitives";

interface Props {
  brands: { id: string; name: string }[];
  defaultBrand?: string;
  periodDefaults: Record<string, Record<string, string>>;
  sampleText?: string;
}

export function AgencyForm({ brands, defaultBrand, periodDefaults, sampleText }: Props) {
  const router = useRouter();
  const [brandId, setBrandId] = useState(defaultBrand ?? brands[0]?.id ?? "");
  const d = periodDefaults[brandId] ?? {};
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [period, setPeriod] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const val = (k: string) => period[k] ?? d[k] ?? "";

  async function submit() {
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.set("brandId", brandId);
    fd.set("title", title);
    fd.set("text", text);
    for (const k of ["preStart", "preEnd", "postStart", "postEnd"]) fd.set(k, val(k));
    if (file) {
      // 파일을 먼저 메모리로 읽어 둔다. 엑셀에서 열려 있거나 고른 뒤 수정된 파일은 브라우저가 보내다가 바로 끊기 때문.
      try {
        const bytes = await file.arrayBuffer();
        fd.set("file", new Blob([bytes], { type: file.type || "application/octet-stream" }), file.name);
      } catch {
        setError("파일을 읽지 못했어요. 엑셀에서 이 파일이 열려 있으면 닫고, 파일을 '빼기'로 뺀 뒤 다시 골라 주세요.");
        setBusy(false);
        return;
      }
    }
    const started = Date.now();
    try {
      const res = await fetch("/api/report-check", { method: "POST", body: fd }).catch(() => {
        const sec = Math.round((Date.now() - started) / 1000);
        throw new Error(
          `서버와 연결이 끊겼어요 (누르고 ${sec}초 뒤). '검증 기록'에 결과가 새로 생겼는지 먼저 봐 주세요. 없으면 잠시 뒤 다시 눌러 주시고, 또 끊기면 이 문구(초 포함)를 알려 주세요.` +
            (sec < 3 ? " 금방 끊겼다면 엑셀에서 파일이 열려 있는지 확인하고 파일을 다시 골라 주세요. 광고 차단 프로그램(애드블록 등)을 쓰면 이 사이트에서는 꺼 주세요." : ""),
        );
      });
      const j = await res.json().catch(() => ({ error: `서버 응답을 읽지 못했어요 (${res.status}). 잠시 뒤 다시 시도해 주세요.` }));
      if (!res.ok) throw new Error(j.error ?? "검증에 실패했어요.");
      router.push(`/agency/${j.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
        <div>
          <Label htmlFor="brand">브랜드</Label>
          <Select id="brand" value={brandId} onChange={(e) => setBrandId(e.target.value)} className="w-full">
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="title">제목 (선택)</Label>
          <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예: 12월 2주차 리포트" />
        </div>
      </div>
      <div>
        <div className="mb-1 flex items-center justify-between">
          <Label htmlFor="agency-text" className="mb-0">
            대행사 설명 붙여넣기
          </Label>
          {sampleText ? (
            <button className="text-[12px] text-primary" onClick={() => { setText(sampleText); setTitle("[샘플] 12월 2주차 대행사 리포트"); }} type="button">
              샘플 문구 불러오기
            </button>
          ) : null}
        </div>
        <Textarea id="agency-text" rows={9} value={text} onChange={(e) => setText(e.target.value)} placeholder="대행사가 보낸 카톡 · 메일 · 보고서 내용을 그대로 붙여넣어 주세요." />
      </div>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]);
        }}
        className={`flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 py-3 text-[13px] ${drag ? "border-primary bg-blue-50" : "border-line"}`}
      >
        <Upload className="h-4 w-4 text-muted" />
        {file ? (
          <span>
            {file.name} <button type="button" className="ml-2 text-[12px] text-bad" onClick={(e) => { e.preventDefault(); setFile(null); }}>빼기</button>
          </span>
        ) : (
          <span className="text-muted">보고서 파일을 끌어다 놓거나 눌러서 선택 (엑셀 · HTML · CSV · TXT, 10MB 이하)</span>
        )}
        <input type="file" className="hidden" accept=".xlsx,.xls,.csv,.html,.htm,.txt,.pdf,.png,.jpg,.jpeg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <details className="rounded-md border border-line px-3 py-2 text-[13px]">
        <summary className="cursor-pointer text-muted">기간 (비워 두면: 글에 적힌 날짜 → 없으면 지난주 월~일. 비교는 바로 앞 같은 길이 기간)</summary>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["postStart", "보고 기간 시작"],
            ["postEnd", "보고 기간 끝"],
            ["preStart", "비교 기간 시작"],
            ["preEnd", "비교 기간 끝"],
          ].map(([k, l]) => (
            <div key={k}>
              <Label htmlFor={k}>{l}</Label>
              <Input id={k} type="date" value={val(k)} onChange={(e) => setPeriod({ ...period, [k]: e.target.value })} />
            </div>
          ))}
        </div>
      </details>
      {error ? <p className="text-[13px] text-bad">{error}</p> : null}
      <Button variant="primary" onClick={submit} disabled={busy || (!text.trim() && !file)}>
        {busy ? "검증하는 중…" : "검증하기"}
      </Button>
    </div>
  );
}
