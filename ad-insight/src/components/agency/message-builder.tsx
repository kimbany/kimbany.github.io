"use client";
import { useState } from "react";
import { Copy } from "lucide-react";
import { TONE_LABEL, type Tone, type VerificationResult, buildAgencyMessage } from "@/lib/agency/verify";
import { Button, Textarea } from "@/components/ui/primitives";

export function MessageBuilder({ result }: { result: VerificationResult }) {
  const [tone, setTone] = useState<Tone>("polite");
  const [copied, setCopied] = useState(false);
  const [text, setText] = useState(() => buildAgencyMessage(result, "polite"));
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-semibold">대행사에 보낼 메시지</span>
        <div className="flex overflow-hidden rounded-md border border-line text-[12px]" role="group" aria-label="말투">
          {(Object.keys(TONE_LABEL) as Tone[]).map((t) => (
            <button
              key={t}
              onClick={() => {
                setTone(t);
                setText(buildAgencyMessage(result, t));
              }}
              className={`px-2.5 py-1 ${tone === t ? "bg-fg text-bg" : "hover:bg-subtle"}`}
            >
              {TONE_LABEL[t]}
            </button>
          ))}
        </div>
        <Button
          size="sm"
          className="ml-auto"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          <Copy className="h-3 w-3" /> {copied ? "복사했어요" : "복사"}
        </Button>
      </div>
      <Textarea rows={12} value={text} onChange={(e) => setText(e.target.value)} aria-label="대행사 메시지" />
      <p className="mt-1 text-[11px] text-muted">자동으로 보내지 않아요. 고쳐 쓴 뒤 복사해서 카톡 · 메일로 보내세요.</p>
    </div>
  );
}
