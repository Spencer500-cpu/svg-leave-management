"use client";

import { useState } from "react";
import { Bell, CalendarDays, ChevronRight, ClipboardCheck, FileText, LayoutDashboard, LogOut, Plus, Search, Upload, UserRound } from "lucide-react";

type Role = "Employee" | "HOD" | "HR" | "Executive";

const applications = [
  { id: "LV-2026-0142", employee: "Tariro Moyo", category: "Annual / Vacation", from: "12 Dec 2026", to: "16 Dec 2026", days: 5, status: "Awaiting HOD" },
  { id: "LV-2026-0139", employee: "Chipo Dube", category: "Sick", from: "08 Dec 2026", to: "10 Dec 2026", days: 3, status: "Awaiting HR" },
  { id: "LV-2026-0135", employee: "Rudo Nyathi", category: "Study / Examination", from: "20 Dec 2026", to: "23 Dec 2026", days: 4, status: "Pending Processing" },
];

export default function Home() {
  const [role, setRole] = useState<Role>("Employee");
  const [view, setView] = useState("Dashboard");
  const [showForm, setShowForm] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const nav = role === "Employee"
    ? ["Dashboard", "Apply for leave", "My applications", "Leave balance"]
    : role === "HOD"
      ? ["Dashboard", "Recommendations", "Department applications", "History"]
      : role === "HR"
        ? ["Dashboard", "Applications", "Processing queue", "Reports"]
        : ["Dashboard", "Executive approvals", "Approved applications"];

  return (
    <div className="min-h-screen bg-[#f4f7f6] text-[#17221f]">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-[#dfe7e3] bg-white md:flex">
        <div className="flex h-20 items-center gap-3 px-6">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#155e54] text-sm font-bold text-white">SV</div>
          <div><div className="text-sm font-bold tracking-wide">SWAN VALLEY</div><div className="text-xs text-[#718079]">Leave Management</div></div>
        </div>
        <nav className="mt-4 flex-1 space-y-1 px-3">
          {nav.map((item) => (
            <button key={item} onClick={() => setView(item)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm ${view === item ? "bg-[#e7f1ee] font-semibold text-[#155e54]" : "text-[#64736d] hover:bg-[#f5f8f7]"}`}>
              {item === "Dashboard" ? <LayoutDashboard size={18} /> : item.includes("leave") || item.includes("Leave") ? <CalendarDays size={18} /> : <FileText size={18} />}{item}
            </button>
          ))}
        </nav>
        <div className="border-t border-[#e7ece9] p-4">
          <div className="mb-3 flex items-center gap-3 px-2"><div className="grid h-9 w-9 place-items-center rounded-full bg-[#dbe8e4]"><UserRound size={17} /></div><div><div className="text-sm font-semibold">Tariro Moyo</div><div className="text-xs text-[#718079]">{role}</div></div></div>
          <button className="flex w-full items-center gap-3 px-3 py-2 text-sm text-[#718079]"><LogOut size={17} /> Sign out</button>
        </div>
      </aside>

      <main className="md:ml-64">
        <header className="sticky top-0 z-10 flex h-20 items-center justify-between border-b border-[#dfe7e3] bg-white px-5 md:px-8">
          <div><div className="text-lg font-bold">Good morning, Tariro</div><div className="text-xs text-[#718079]">Tuesday, 8 December 2026</div></div>
          <div className="flex items-center gap-3">
            <select value={role} onChange={(e) => { setRole(e.target.value as Role); setView("Dashboard"); }} className="rounded-lg border border-[#dce5e1] bg-white px-3 py-2 text-sm outline-none"><option>Employee</option><option>HOD</option><option>HR</option><option>Executive</option></select>
            <button className="relative grid h-10 w-10 place-items-center rounded-lg border border-[#dce5e1]"><Bell size={18} /><span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#de7b5e]" /></button>
          </div>
        </header>

        <div className="mx-auto max-w-6xl p-5 md:p-8">
          {submitted && <div className="mb-6 flex items-center justify-between rounded-xl border border-[#b9d7cd] bg-[#edf7f3] px-5 py-4"><div><div className="font-semibold text-[#155e54]">Application submitted successfully</div><div className="text-sm text-[#61736c]">Reference LV-2026-0143 has been routed for review.</div></div><button onClick={() => setSubmitted(false)} className="text-sm font-semibold text-[#155e54]">Dismiss</button></div>}
          <div className="mb-6 flex items-end justify-between">
            <div><div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#718079]">{role} portal</div><h1 className="mt-1 text-2xl font-bold">{view}</h1></div>
            {role === "Employee" && <button onClick={() => setShowForm(true)} className="flex items-center gap-2 rounded-lg bg-[#155e54] px-4 py-3 text-sm font-semibold text-white"><Plus size={18} /> Apply for leave</button>}
          </div>
          {role === "Employee" ? <EmployeeView onOpenForm={() => setShowForm(true)} /> : <ReviewView role={role} />}
        </div>
      </main>
      {showForm && <LeaveForm onClose={() => setShowForm(false)} onSubmit={() => { setSubmitted(true); setShowForm(false); setView("My applications"); }} />}
    </div>
  );
}

function EmployeeView({ onOpenForm }: { onOpenForm: () => void }) {
  return <>
    <div className="grid gap-4 sm:grid-cols-3">
      <StatCard label="Annual leave balance" value="18" unit="days" tone="green" />
      <StatCard label="Pending applications" value="2" unit="applications" tone="amber" />
      <StatCard label="Leave taken this year" value="12" unit="days" tone="blue" />
    </div>
    <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
      <section className="rounded-xl border border-[#dfe7e3] bg-white"><div className="flex items-center justify-between border-b border-[#edf1ef] px-5 py-4"><h2 className="font-bold">Recent applications</h2><button className="text-sm font-semibold text-[#155e54]">View all</button></div><div className="divide-y divide-[#edf1ef]">{applications.map((item) => <ApplicationRow key={item.id} item={item} />)}</div></section>
      <section className="rounded-xl border border-[#dfe7e3] bg-white p-5"><h2 className="font-bold">Leave calendar</h2><div className="mt-5 grid grid-cols-7 gap-1 text-center text-xs">{["M","T","W","T","F","S","S"].map((d, i) => <b key={i} className="pb-2 text-[#718079]">{d}</b>)}{Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <button key={d} className={`aspect-square rounded-md ${d === 8 ? "bg-[#155e54] font-bold text-white" : d >= 12 && d <= 16 ? "bg-[#f1cdbf] text-[#8b4b35]" : "hover:bg-[#edf3f1]"}`}>{d}</button>)}</div><button onClick={onOpenForm} className="mt-5 w-full rounded-lg border border-[#dce5e1] py-3 text-sm font-semibold text-[#155e54]">Plan leave</button></section>
    </div>
  </>;
}

function ReviewView({ role }: { role: Role }) {
  const title = role === "HOD" ? "Department applications" : role === "HR" ? "Applications requiring action" : "Executive approvals";
  return <section className="rounded-xl border border-[#dfe7e3] bg-white"><div className="flex flex-col gap-3 border-b border-[#edf1ef] px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><h2 className="font-bold">{title}</h2><div className="flex gap-2"><div className="flex items-center gap-2 rounded-lg border border-[#dce5e1] px-3"><Search size={15} /><input className="w-32 py-2 text-sm outline-none" placeholder="Search" /></div><button className="rounded-lg border border-[#dce5e1] px-3 py-2 text-sm">Filter</button></div></div><div className="divide-y divide-[#edf1ef]">{applications.map((item) => <ApplicationRow key={item.id} item={item} review />)}</div></section>;
}

function StatCard({ label, value, unit, tone }: { label: string; value: string; unit: string; tone: string }) {
  const colors: Record<string, string> = { green: "bg-[#e7f1ee] text-[#155e54]", amber: "bg-[#fff1df] text-[#9a6527]", blue: "bg-[#e8eef8] text-[#4d6587]" };
  return <div className="rounded-xl border border-[#dfe7e3] bg-white p-5"><div className={`grid h-10 w-10 place-items-center rounded-lg ${colors[tone]}`}><CalendarDays size={20} /></div><div className="mt-5 text-sm text-[#718079]">{label}</div><div className="mt-1 text-3xl font-bold">{value} <span className="text-sm font-normal text-[#718079]">{unit}</span></div></div>;
}

function ApplicationRow({ item, review = false }: { item: typeof applications[number]; review?: boolean }) {
  return <button className="flex w-full items-center gap-4 px-5 py-4 text-left transition hover:bg-[#fafcfb]"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#edf3f1] text-[#155e54]"><FileText size={18} /></div><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><b className="text-sm">{item.employee}</b>{review && <span className="text-xs text-[#718079]">{item.id}</span>}</div><div className="mt-1 text-xs text-[#718079]">{item.category} · {item.from} – {item.to} · {item.days} days</div></div><span className="hidden rounded-full bg-[#fff1df] px-3 py-1 text-xs font-semibold text-[#9a6527] sm:block">{item.status}</span><ChevronRight size={18} className="text-[#a1aca7]" /></button>;
}

function LeaveForm({ onClose, onSubmit }: { onClose: () => void; onSubmit: () => void }) {
  return <div className="fixed inset-0 z-40 flex items-end justify-end bg-[#10241f]/40 md:items-stretch"><div className="h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-2xl md:h-auto md:w-[620px] md:rounded-none">
    <div className="sticky top-0 z-10 flex h-20 items-center justify-between border-b border-[#e7ece9] bg-white px-6"><div><div className="text-xs text-[#718079]">New application</div><h2 className="text-xl font-bold">Apply for leave</h2></div><button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-lg border border-[#dce5e1]">×</button></div>
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }} className="space-y-6 p-6">
      <section><h3 className="mb-4 text-sm font-bold">Leave details</h3><div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm text-[#64736d] sm:col-span-2">Leave category<select required className="mt-2 w-full rounded-lg border border-[#dce5e1] px-3 py-3 text-[#17221f]"><option>Annual / Vacation</option><option>Sick</option><option>Special</option><option>Maternity</option><option>Unpaid</option><option>Study / Examination</option><option>Other contractual / CBA leave</option></select></label>
        <label className="text-sm text-[#64736d]">From<input required type="date" className="mt-2 w-full rounded-lg border border-[#dce5e1] px-3 py-3" /></label>
        <label className="text-sm text-[#64736d]">To<input required type="date" className="mt-2 w-full rounded-lg border border-[#dce5e1] px-3 py-3" /></label>
        <label className="text-sm text-[#64736d]">Resumption date<input required type="date" className="mt-2 w-full rounded-lg border border-[#dce5e1] px-3 py-3" /></label>
        <label className="text-sm text-[#64736d]">Days requested<input type="number" min="1" defaultValue="5" className="mt-2 w-full rounded-lg border border-[#dce5e1] px-3 py-3" /></label>
      </div></section>
      <section><h3 className="mb-4 text-sm font-bold">Additional information</h3><label className="text-sm text-[#64736d]">Reason / comments<textarea rows={3} className="mt-2 w-full rounded-lg border border-[#dce5e1] px-3 py-3" placeholder="Provide relevant details..." /></label><label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-[#dce5e1] px-4 py-6 text-sm text-[#718079]"><Upload size={22} className="mb-2 text-[#155e54]" />Upload supporting document<input type="file" className="hidden" /></label></section>
      <div className="flex justify-end gap-3 border-t border-[#edf1ef] pt-5"><button type="button" onClick={onClose} className="rounded-lg border border-[#dce5e1] px-5 py-3 text-sm font-semibold">Cancel</button><button type="submit" className="flex items-center gap-2 rounded-lg bg-[#155e54] px-5 py-3 text-sm font-semibold text-white"><ClipboardCheck size={17} /> Submit application</button></div>
    </form>
  </div></div>;
}
