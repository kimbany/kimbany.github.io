"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Button, Input, Label, Select } from "@/components/ui/primitives";
import { REPORT_TYPES } from "@/lib/imports/report-types";

type Preview = {
  headers: string[];
  mapping: Record<string, string>;
  fields: { key: string; label: string; required: boolean }[];
  sample: Record<string, string>[];
  rowCount: number;
  errors: { rowNo: number; message: string }[];
  errorCount: number;
  skipped: number;
  periodStart: string | null;
  periodEnd: string | null;
  duplicate: { id: string } | null;
  warning?: string | null;
  notice?: string | null;
};

export function UploadWizard({ brands }: { brands: { id: string; name: string }[] }) {
  const router = useRouter();
  const [brandId, setBrandId] = useState(brands[0]?.id ?? "");
  const [type, setType] = useState<string>(REPORT_TYPES[0].key);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const def = REPORT_TYPES.find((r) => r.key === type)!;

  async function send(step: "preview" | "commit", map?: Record<string, string>) {
    if (!file) return;
    setBusy(true);
    setMsg(null);
    const fd = new FormData();
    fd.set("brandId", brandId);
    fd.set("reportType", type);
    fd.set("step", step);
    if (map) fd.set("mapping", JSON.stringify(Object.fromEntries(Object.entries(map).filter(([, v]) => v))));
    fd.set("file", file);
    try {
      const r = await fetch("/api/imports", { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "오류");
      if (step === "preview") {
        setPreview(j);
        setMapping(j.mapping);
      } else {
        setMsg({ ok: true, text: `${j.rowCount}줄을 저장했어요${j.errorCount ? ` (오류 ${j.errorCount}줄은 빼고)` : ""}.` });
        setPreview(null);
        setFile(null);
        router.refresh();
      }
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 p-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="ub">브랜드</Label>
          <Select id="ub" value={brandId} onChange={(e) => { setBrandId(e.target.value); setPreview(null); }} className="w-full">
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </div>
        <div>
          <Label htmlFor="ut">보고서 종류</Label>
          <Select id="ut" value={type} onChange={(e) => { setType(e.target.value); setPreview(null); }} className="w-full">
            {REPORT_TYPES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </Select>
        </div>
        <div>
          <Label htmlFor="uf">파일 (CSV · XLSX, 10MB 이하)</Label>
          <Input id="uf" type="file" accept=".csv,.tsv,.xlsx,.xls" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); }} />
        </div>
      </div>
      <p className="text-[12px] text-muted">{def.easy}. 필요한 칸: {def.fields.map((f) => `${f.label}${f.required ? "(필수)" : ""}`).join(", ")}</p>
      <Button variant="primary" disabled={!file || busy} onClick={() => send("preview")}>
        {busy && !preview ? "읽는 중…" : "1. 미리보기"}
      </Button>

      {preview ? (
        <div className="space-y-3 rounded-lg border border-line p-3" data-testid="upload-preview">
          <div className="text-[13px] font-medium">2. 칸 연결 확인 — 파일의 어느 칸이 무엇인지 맞는지 봐 주세요</div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {preview.fields.map((f) => (
              <div key={f.key}>
                <Label htmlFor={`m-${f.key}`}>{f.label}{f.required ? " *" : ""}</Label>
                <Select id={`m-${f.key}`} value={mapping[f.key] ?? ""} onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value })} className="w-full">
                  <option value="">(연결 안 함)</option>
                  {preview.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                </Select>
              </div>
            ))}
          </div>
          <Button size="sm" disabled={busy} onClick={() => send("preview", mapping)}>연결 바꾼 대로 다시 확인</Button>
          <div className="flex flex-wrap gap-2 text-[12px]">
            <Badge tone="good">저장 가능 {preview.rowCount}줄</Badge>
            {preview.errorCount ? <Badge tone="bad">오류 {preview.errorCount}줄</Badge> : null}
            {preview.skipped ? <Badge>합계 줄 {preview.skipped}개 건너뜀</Badge> : null}
            {preview.periodStart ? <Badge tone="info">{preview.periodStart} ~ {preview.periodEnd}</Badge> : null}
            {preview.duplicate ? <Badge tone="warn">이미 올린 파일이에요</Badge> : null}
          </div>
          {preview.notice ? <p className="rounded-md bg-primary/10 px-3 py-2 text-[13px]">ℹ️ {preview.notice}</p> : null}
          {preview.warning ? <p className="rounded-md bg-bad/10 px-3 py-2 text-[13px] text-bad">⚠️ {preview.warning}</p> : null}
          {preview.errors.length ? (
            <ul className="max-h-40 overflow-y-auto text-[12px] text-bad">
              {preview.errors.map((e, i) => <li key={i}>{e.rowNo ? `${e.rowNo}번째 줄: ` : ""}{e.message}</li>)}
            </ul>
          ) : null}
          {preview.sample.length ? (
            <div className="overflow-x-auto">
              <table className="text-[12px]">
                <thead><tr>{preview.fields.filter((f) => mapping[f.key]).map((f) => <th key={f.key} className="px-2 py-1 text-left text-muted">{f.label}</th>)}</tr></thead>
                <tbody>
                  {preview.sample.map((r, i) => (
                    <tr key={i}>{preview.fields.filter((f) => mapping[f.key]).map((f) => <td key={f.key} className="num px-2 py-1">{r[f.key] ?? ""}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <Button variant="primary" disabled={busy || !preview.rowCount || !!preview.duplicate || !!preview.warning} onClick={() => send("commit", mapping)}>
            3. 저장하기
          </Button>
        </div>
      ) : null}
      {msg ? <p className={`text-[13px] ${msg.ok ? "text-good" : "text-bad"}`}>{msg.text}</p> : null}
    </div>
  );
}
