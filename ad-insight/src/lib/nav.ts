import type { LucideIcon } from "lucide-react";
import {
  Activity, BadgeDollarSign, BarChart3, Bell, Bot, Boxes, Calculator, CalendarRange, Coins, Database, FileText,
  LayoutDashboard, Megaphone, MonitorPlay, Search, Settings, ShieldCheck, Swords, Users, Wallet,
} from "lucide-react";

/** ready: 동작 / partial: 일부 동작 (외부 데이터 필요) / planned: 미구현 */
export type NavStatus = "ready" | "partial" | "planned";
export interface NavItem { no: string; href: string; label: string; icon: LucideIcon; status: NavStatus }
export interface NavGroup { title: string; items: NavItem[] }

export const NAV: NavGroup[] = [
  { title: "한눈에 보기", items: [
    { no: "01", href: "/dashboard", label: "통합 대시보드", icon: LayoutDashboard, status: "ready" },
    { no: "02", href: "/today", label: "오늘의 성과", icon: Activity, status: "partial" },
  ] },
  { title: "점검 · AI", items: [
    { no: "15", href: "/agency", label: "광고대행사 검증", icon: ShieldCheck, status: "ready" },
    { no: "14", href: "/ai", label: "AI 광고 분석", icon: Bot, status: "ready" },
    { no: "16", href: "/alerts", label: "이상 징후 · 알림", icon: Bell, status: "ready" },
  ] },
  { title: "매출 · 수익", items: [
    { no: "03", href: "/sales", label: "매출 분석", icon: BarChart3, status: "partial" },
    { no: "08", href: "/products", label: "상품별 성과", icon: Boxes, status: "partial" },
    { no: "09", href: "/profitability", label: "수익성 분석", icon: Wallet, status: "ready" },
    { no: "19", href: "/costs", label: "상품 원가 관리", icon: Coins, status: "ready" },
  ] },
  { title: "광고", items: [
    { no: "04", href: "/ads", label: "광고 통합 분석", icon: Megaphone, status: "ready" },
    { no: "05", href: "/sa", label: "검색광고 SA", icon: Search, status: "partial" },
    { no: "06", href: "/gfa", label: "디스플레이 GFA", icon: MonitorPlay, status: "planned" },
    { no: "07", href: "/search-terms", label: "검색어 분석", icon: Search, status: "planned" },
    { no: "12", href: "/simulation", label: "광고비 시뮬레이션", icon: Calculator, status: "ready" },
  ] },
  { title: "고객 · 이벤트", items: [
    { no: "11", href: "/events", label: "이벤트 분석", icon: CalendarRange, status: "ready" },
    { no: "10", href: "/traffic", label: "고객 및 유입", icon: Users, status: "partial" },
    { no: "13", href: "/competitors", label: "경쟁사 분석", icon: Swords, status: "planned" },
  ] },
  { title: "보고서 · 관리", items: [
    { no: "17", href: "/reports", label: "보고서", icon: FileText, status: "partial" },
    { no: "18", href: "/data", label: "데이터 관리", icon: Database, status: "partial" },
    { no: "20", href: "/settings", label: "설정 · API 연결", icon: Settings, status: "ready" },
  ] },
];

export const ALL_NAV = NAV.flatMap((g) => g.items);
export const APP_NAME = "AD INSIGHT";
export const APP_ICON = BadgeDollarSign;
