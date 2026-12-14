import { LoginForm } from "./login-form";
import { APP_NAME } from "@/lib/nav";
import { appMode } from "@/lib/data/mode";

export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6">
          <p className="text-[12px] font-semibold tracking-wider text-primary">{APP_NAME}</p>
          <h1 className="mt-1 text-[22px] font-bold">로그인</h1>
          <p className="mt-1 text-[13px] text-muted">네이버 광고 · 스마트스토어 통합 분석 (내부용)</p>
        </div>
        <LoginForm />
        {appMode() === "demo" ? (
          <p className="mt-4 text-[12px] text-muted">데모 모드입니다. 관리자 계정은 서버의 ADMIN_EMAIL / ADMIN_PASSWORD 로 만들어져요.</p>
        ) : null}
      </div>
    </div>
  );
}
