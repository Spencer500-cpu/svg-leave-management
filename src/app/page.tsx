"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell, CalendarDays, ChevronRight, ClipboardList, Download, FileText,
  LayoutDashboard, LogOut, Plus, Printer, Search, Settings, ShieldCheck,
  UserRound, Users, X,
} from "lucide-react";

type Role = "EMPLOYEE" | "HOD" | "HR" | "EXECUTIVE_CHAIRPERSON";
type User = {
  id: string; employeeNo: string; name: string; email: string; role: Role;
  employeeCategory: "NON_EXECUTIVE" | "EXECUTIVE_MANAGEMENT"; departmentId: string | null;
  departmentName: string | null; jobTitle: string; mustChangePassword: boolean;
};
type Application = {
  id: string; reference: string; employeeCategory: string; leaveCategory: string;
  startDate: string; endDate: string; resumptionDate: string; daysRequested: string | number;
  balanceBefore: string | null; projectedBalance: string | null; reason: string;
  contactAddress: string; contactNumber: string; status: string; belinaReference: string | null;
  createdAt: string; employeeName: string; employeeNo: string; employeeEmail: string;
  jobTitle: string; nationalId: string; workLocation: string; departmentName: string;
  hodName: string | null;
  hasAttachment: boolean; attachmentId: string | null;
};
type TimelineAction = { action: string; decision: string | null; comments: string; createdAt: string; actorName: string; actorRole: Role };
type UserAccount = { id: string; employeeNo: string; name: string; email: string; role: Role; employeeCategory: string; departmentName: string | null };
type HODOption = { id: string; name: string; departmentName: string | null };
type SessionData = { user: User | null; balances?: Array<{ leave_category: string; leave_year: number; balance_days: string }> };

const categoryLabels: Record<string, string> = {
  ANNUAL: "Annual / Vacation", SICK: "Sick", SPECIAL: "Special", MATERNITY: "Maternity",
  UNPAID: "Unpaid", STUDY: "Study / Examination", OTHER: "Other contractual / CBA",
};
const roleLabels: Record<Role, string> = {
  EMPLOYEE: "Employee", HOD: "Head of Department", HR: "Human Resources", EXECUTIVE_CHAIRPERSON: "Executive Chairperson",
};
const signInOptions = [
  { role: "HOD", title: "HOD", description: "Department leave recommendations", Icon: Users },
  { role: "EXECUTIVE_CHAIRPERSON", title: "EXECUTIVE", description: "Executive leave approvals", Icon: ClipboardList },
  { role: "EMPLOYEE", title: "EMPLOYEE", description: "Leave applications and balances", Icon: UserRound },
  { role: "HR", title: "HR", description: "Human Resources and leave records", Icon: ShieldCheck },
] satisfies Array<{ role: Role; title: string; description: string; Icon: typeof UserRound }>;
const publicDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
const statusLabels: Record<string, string> = {
  AWAITING_HOD_RECOMMENDATION: "Awaiting HOD recommendation",
  HOD_RECOMMENDED: "HOD recommended · awaiting HR",
  HOD_NOT_RECOMMENDED: "HOD not recommended · awaiting HR",
  AWAITING_HR_REVIEW: "Awaiting HR review",
  HR_APPROVED: "HR approved",
  HR_DECLINED: "HR declined",
  AWAITING_EXECUTIVE_APPROVAL: "Awaiting Executive Chairperson",
  EXECUTIVE_APPROVED: "Executive approved",
  EXECUTIVE_DECLINED: "Executive declined",
  PENDING_HR_PROCESSING: "Pending HR processing in Belina",
  RECORDED_IN_BELINA: "Recorded in Belina",
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data as T;
}

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [balances, setBalances] = useState<SessionData["balances"]>([]);
  const [hods, setHods] = useState<HODOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [view, setView] = useState("Dashboard");
  const [applications, setApplications] = useState<Application[]>([]);
  const [accounts, setAccounts] = useState<UserAccount[]>([]);
  const [summary, setSummary] = useState<Record<string, number | boolean | string> | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selected, setSelected] = useState<Application | null>(null);
  const [timeline, setTimeline] = useState<TimelineAction[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const loadSession = useCallback(async () => {
    try {
      const data = await api<SessionData>("/api/auth/session");
      setUser(data.user);
      setBalances(data.balances || []);
      if (data.user?.role === "EMPLOYEE" && data.user.employeeCategory === "NON_EXECUTIVE" && !data.user.mustChangePassword) {
        const hodData = await api<{ hods: HODOption[] }>("/api/hods");
        setHods(hodData.hods);
      } else {
        setHods([]);
      }
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Could not load your account.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadApplications = useCallback(async () => {
    if (!user || user.mustChangePassword) return;
    const params = new URLSearchParams();
    if (search.trim()) params.set("q", search.trim());
    if (statusFilter) params.set("status", statusFilter);
    const data = await api<{ applications: Application[] }>(`/api/applications?${params}`);
    setApplications(data.applications);
  }, [user, search, statusFilter]);

  const loadAdmin = useCallback(async () => {
    if (user?.role !== "HR" || user.mustChangePassword) return;
    const [userData, summaryData] = await Promise.all([
      api<{ users: UserAccount[] }>("/api/hr/users"),
      api<{ summary: Record<string, number>; notificationsConfigured: boolean; belina: { mode: string; message: string } }>("/api/hr/summary"),
    ]);
    setAccounts(userData.users);
    setSummary({ ...summaryData.summary, notificationsConfigured: summaryData.notificationsConfigured, belinaMessage: summaryData.belina.message });
  }, [user]);

  // Public demo visitors must choose a role each time they open the app.
  useEffect(() => {
    if (!publicDemoMode) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Fetching session state on mount is external synchronization.
      void loadSession();
      return;
    }

    let active = true;
    void api("/api/auth/logout", { method: "POST" })
      .then(() => {
        if (active) return loadSession();
      })
      .catch((issue) => {
        if (!active) return;
        setError(issue instanceof Error ? `Could not reset the demo session: ${issue.message}` : "Could not reset the demo session.");
        setUser(null);
        setLoading(false);
      });
    return () => { active = false; };
  }, [loadSession]);
  useEffect(() => {
    if (!user || user.mustChangePassword) return;
    // Data is fetched from the API when the authenticated user or filters change.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    Promise.all([loadApplications(), loadAdmin()]).catch((issue) => {
      setError(issue instanceof Error ? issue.message : "Could not load leave records.");
    });
  }, [loadApplications, loadAdmin, user]);

  const refresh = async () => {
    setError("");
    try {
      await Promise.all([loadSession(), loadApplications(), loadAdmin()]);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Could not refresh the dashboard.");
    }
  };

  async function signOut() {
    setBusy(true);
    try {
      await api("/api/auth/logout", { method: "POST" });
      setUser(null);
      setHods([]);
      setApplications([]);
      setView("Dashboard");
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Sign out failed.");
    } finally {
      setBusy(false);
    }
  }

  async function openApplication(app: Application) {
    setSelected(app);
    setError("");
    try {
      const data = await api<{ application: Application; actions: TimelineAction[] }>(`/api/applications/${app.id}/action`);
      setSelected(data.application);
      setTimeline(data.actions);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Could not load application details.");
    }
  }

  async function makeDecision(action: string, comments: string, belinaReference?: string) {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await api(`/api/applications/${selected.id}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, comments, belinaReference }),
      });
      setNotice("Application updated. Its progress has been recorded in the audit history.");
      setSelected(null);
      await Promise.all([loadApplications(), loadAdmin()]);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Could not update the application.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Centered><p>Loading your secure leave portal…</p></Centered>;
  if (!user) return <LoginScreen initialError={error} onSignedIn={async () => { setError(""); setLoading(true); await loadSession(); }} />;
  if (user.mustChangePassword) return <PasswordScreen user={user} onChanged={async () => { setLoading(true); await loadSession(); }} />;

  const nav = user.role === "EMPLOYEE"
    ? ["Dashboard", "My applications", "Leave balance"]
    : user.role === "HOD"
      ? ["Dashboard", "Recommendations", "Department applications"]
      : user.role === "HR"
        ? ["Dashboard", "Applications", "Processing queue", "Staff & balances"]
        : ["Dashboard", "Executive approvals"];
  const showApplicationList = ["My applications", "Recommendations", "Department applications", "Applications", "Processing queue", "Executive approvals"].includes(view);
  const visibleApplications = applications.filter((app) => {
    if (view === "Recommendations") return app.status === "AWAITING_HOD_RECOMMENDATION";
    if (view === "Processing queue") return app.status === "PENDING_HR_PROCESSING";
    if (view === "Executive approvals") return app.status === "AWAITING_EXECUTIVE_APPROVAL";
    return true;
  });

  return (
    <div className="min-h-screen bg-[#f4f7f6] text-[#17221f]">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-[#dfe7e3] bg-white md:flex">
        <div className="flex h-24 flex-col items-start justify-center gap-1 px-5">
          <Image src="/swan-valley-group-logo.png" alt="Swan Valley Group" width={1024} height={295} priority className="h-auto w-[216px]" />
          <span className="pl-1 text-xs text-[#718079]">Digital Leave Management</span>
        </div>
        <nav className="mt-4 flex-1 space-y-1 px-3">
          {nav.map((item) => <button key={item} onClick={() => setView(item)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm ${view === item ? "bg-[#e5f4fa] font-semibold text-[#0077a8]" : "text-[#64736d] hover:bg-[#f5f8f7]"}`}>
            {item === "Dashboard" ? <LayoutDashboard size={18} /> : item === "Staff & balances" ? <Users size={18} /> : item.includes("balance") ? <CalendarDays size={18} /> : <ClipboardList size={18} />}{item}
          </button>)}
        </nav>
        <div className="border-t border-[#e7ece9] p-4">
          <div className="mb-3 flex items-center gap-3 px-2"><div className="grid h-9 w-9 place-items-center rounded-full bg-[#d9eef7]"><UserRound size={17} /></div><div className="min-w-0"><div className="truncate text-sm font-semibold">{user.name}</div><div className="truncate text-xs text-[#718079]">{roleLabels[user.role]}</div></div></div>
          <button onClick={signOut} disabled={busy} className="flex w-full items-center gap-3 px-3 py-2 text-sm text-[#718079]"><LogOut size={17} /> Sign out</button>
        </div>
      </aside>

      <main className="pb-28 md:ml-64 md:pb-0">
        {publicDemoMode && <div role="status" className="bg-[#fff4dd] px-5 py-3 text-center text-sm text-[#725016] md:px-8">Demo only: use fictional information. Changes are shared with other visitors and may be reset.</div>}
        <header className="sticky top-0 z-10 flex min-h-20 items-center justify-between gap-3 border-b border-[#dfe7e3] bg-white px-4 py-3 sm:px-5 md:px-8">
          <div className="min-w-0"><div className="max-w-[52vw] truncate text-lg font-bold sm:max-w-none">Welcome, {user.name.split(" ")[0]}</div><div className="max-w-[52vw] truncate text-xs text-[#718079] sm:max-w-none">{user.departmentName || roleLabels[user.role]}</div></div>
          <div className="flex items-center gap-2"><span className="hidden text-xs text-[#718079] sm:inline">{user.employeeNo}</span><button aria-label="Refresh dashboard" onClick={refresh} className="grid h-10 w-10 place-items-center rounded-lg border border-[#dce5e1]"><Bell size={18} /></button><button onClick={signOut} className="rounded-lg border border-[#dce5e1] px-3 py-2 text-sm md:hidden">Sign out</button></div>
        </header>

        <div className="mx-auto max-w-6xl p-4 sm:p-5 md:p-8">
          {error && <div role="alert" className="mb-5 flex items-start justify-between gap-3 rounded-lg border border-[#efc8bc] bg-[#fff4f0] px-4 py-3 text-sm text-[#8b4b35]"><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError("")}><X size={17} /></button></div>}
          {notice && <div role="status" className="mb-5 flex items-start justify-between gap-3 rounded-lg border border-[#b3dcea] bg-[#edf8fc] px-4 py-3 text-sm text-[#0077a8]"><span>{notice}</span><button aria-label="Dismiss message" onClick={() => setNotice("")}><X size={17} /></button></div>}
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div><div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#718079]">{roleLabels[user.role]} portal</div><h1 className="mt-1 text-2xl font-bold">{view}</h1></div>
            {user.role === "EMPLOYEE" && <button onClick={() => setView("New application")} className="flex items-center gap-2 rounded-lg bg-[#0077a8] px-4 py-3 text-sm font-semibold text-white"><Plus size={18} /> Apply for leave</button>}
          </div>

          {view === "New application" && <LeaveApplicationForm user={user} hods={hods} onCancel={() => setView("Dashboard")} onCreated={async () => { setView("My applications"); setNotice("Leave application submitted and routed to the correct reviewer."); await loadApplications(); }} />}
          {view === "Staff & balances" && user.role === "HR" && <HRAdmin accounts={accounts} onCreated={async (temporaryPassword) => { setNotice(`Account created. Temporary password: ${temporaryPassword} — share it with the employee securely. They must change it at first sign-in.`); await loadAdmin(); }} onBalanceSaved={async () => { setNotice("Leave balance updated and recorded in the audit trail."); await loadSession(); }} />}
          {view === "Leave balance" && user.role === "EMPLOYEE" && <BalanceView balances={balances || []} />}
          {showApplicationList && <ApplicationList applications={visibleApplications} user={user} search={search} setSearch={setSearch} statusFilter={statusFilter} setStatusFilter={setStatusFilter} onOpen={openApplication} />}
          {view === "Dashboard" && <Dashboard user={user} applications={applications} balances={balances || []} summary={summary} onOpen={openApplication} onNavigate={setView} />}
          {!["Dashboard", "New application", "Staff & balances", "Leave balance", ...nav].includes(view) && <Dashboard user={user} applications={applications} balances={balances || []} summary={summary} onOpen={openApplication} onNavigate={setView} />}
        </div>
      </main>

      <nav
        aria-label="Primary navigation"
        className="mobile-navigation fixed inset-x-0 bottom-0 z-30 grid border-t border-[#dfe7e3] bg-white/95 px-2 pt-2 backdrop-blur md:hidden"
        style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}
      >
        {nav.map((item) => {
          const Icon = item === "Dashboard"
            ? LayoutDashboard
            : item === "Staff & balances"
              ? Users
              : item.includes("balance")
                ? CalendarDays
                : ClipboardList;
          return <button
            key={item}
            type="button"
            aria-current={view === item ? "page" : undefined}
            onClick={() => setView(item)}
            className={`flex min-w-0 min-h-14 flex-col items-center justify-center gap-1 rounded-lg px-1 text-center text-[0.65rem] leading-tight ${view === item ? "font-semibold text-[#0077a8]" : "text-[#64736d]"}`}
          >
            <Icon size={18} aria-hidden="true" />
            <span className="break-words">{item}</span>
          </button>;
        })}
      </nav>

      {selected && <ApplicationDetails application={selected} timeline={timeline} user={user} busy={busy} onClose={() => setSelected(null)} onDecision={makeDecision} />}
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <main className="grid min-h-screen place-items-center bg-[#f4f7f6] p-4 text-[#17221f] sm:p-6">{children}</main>;
}

function LoginScreen({ onSignedIn, initialError }: { onSignedIn: () => Promise<void>; initialError: string }) {
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);
  const selectedOption = signInOptions.find((option) => option.role === selectedRole);
  const displayedError = error || initialError;
  async function chooseRole(role: Role) {
    setSelectedRole(role);
    setError("");
    if (!publicDemoMode) return;
    setBusy(true);
    try {
      await api("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      await onSignedIn();
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Could not enter the demo.");
    } finally {
      setBusy(false);
    }
  }
  return <Centered><section className="w-full max-w-2xl rounded-2xl border border-[#dfe7e3] bg-white p-4 shadow-sm sm:p-8">
    <div className="mb-7"><Image src="/swan-valley-group-logo.png" alt="Swan Valley Group" width={1024} height={295} priority className="h-auto w-full max-w-[320px]" /><div className="mt-1 text-xs text-[#718079]">Digital Leave Management</div></div>
    {(!selectedRole || publicDemoMode) ? <>
      <h1 className="text-2xl font-bold">Who is signing in?</h1>
      <p className="mt-2 text-sm text-[#718079]">{publicDemoMode ? "Select your role to enter the public demo." : "Choose your role to continue with your work account."}</p>
      {publicDemoMode && <p className="mt-4 rounded-lg bg-[#fff4dd] p-3 text-sm text-[#725016]">Demo only: use fictional information. Your changes are shared with other visitors and may be reset.</p>}
      {publicDemoMode && displayedError && <p role="alert" className="mt-4 rounded-lg bg-[#fff4f0] p-3 text-sm text-[#8b4b35]">{displayedError}</p>}
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {signInOptions.map(({ role, title, description, Icon }) => <button
          key={role}
          type="button"
          onClick={() => { void chooseRole(role); }}
          disabled={busy}
          className="flex min-h-24 items-center gap-4 rounded-xl border border-[#dce5e1] p-4 text-left transition hover:border-[#0077a8] hover:bg-[#f1f9fc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0077a8] disabled:cursor-wait disabled:opacity-60"
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[#e5f4fa] text-[#0077a8]"><Icon size={20} /></span>
          <span className="min-w-0 flex-1"><span className="block font-semibold">{busy && selectedRole === role ? "Entering…" : title}</span><span className="mt-1 block text-sm text-[#718079]">{description}</span></span>
          <ChevronRight size={18} className="shrink-0 text-[#718079]" />
        </button>)}
      </div>
      {!publicDemoMode && <p className="mt-5 text-sm text-[#718079]">Select a role, then sign in using your registered work account.</p>}
    </> : <form onSubmit={async (event) => {
      event.preventDefault(); setBusy(true); setError("");
      try {
        await api("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, role: selectedRole }),
        });
        await onSignedIn();
      } catch (issue) {
        setError(issue instanceof Error ? issue.message : "Sign-in failed.");
      } finally {
        setBusy(false);
      }
    }}>
      <button type="button" onClick={() => { setSelectedRole(null); setPassword(""); setError(""); }} className="mb-5 text-sm font-medium text-[#0077a8] hover:underline">← Choose a different role</button>
      <h1 className="text-2xl font-bold">Sign in as {selectedOption?.title}</h1>
      <p className="mt-2 text-sm text-[#718079]">Use your registered work email and password.</p>
      {displayedError && <p role="alert" className="mt-4 rounded-lg bg-[#fff4f0] p-3 text-sm text-[#8b4b35]">{displayedError}</p>}
      <label className="mt-5 block text-sm font-medium">Work email<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 w-full rounded-lg border border-[#dce5e1] px-3 py-3" /></label>
      <label className="mt-4 block text-sm font-medium">Password<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-2 w-full rounded-lg border border-[#dce5e1] px-3 py-3" /></label>
      <button disabled={busy} className="mt-6 w-full rounded-lg bg-[#0077a8] px-4 py-3 font-semibold text-white disabled:opacity-60">{busy ? "Signing in…" : "Sign in securely"}</button>
    </form>}
  </section></Centered>;
}

function PasswordScreen({ user, onChanged }: { user: User; onChanged: () => Promise<void> }) {
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNext] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return <Centered><form onSubmit={async (event) => {
    event.preventDefault(); setBusy(true); setError("");
    try { await api("/api/auth/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ currentPassword, newPassword }) }); await onChanged(); }
    catch (issue) { setError(issue instanceof Error ? issue.message : "Could not update password."); }
    finally { setBusy(false); }
  }} className="w-full max-w-md rounded-2xl border border-[#dfe7e3] bg-white p-4 sm:p-8">
    <ShieldCheck className="mb-4 text-[#0077a8]" size={28} /><h1 className="text-2xl font-bold">Set your password</h1><p className="mt-2 text-sm text-[#718079]">Welcome, {user.name}. Change your temporary password to continue.</p>
    {error && <p role="alert" className="mt-4 text-sm text-[#8b4b35]">{error}</p>}
    <label className="mt-5 block text-sm">Temporary password<input required type="password" value={currentPassword} onChange={(e) => setCurrent(e.target.value)} className="mt-2 w-full rounded-lg border border-[#dce5e1] px-3 py-3" /></label>
    <label className="mt-4 block text-sm">New password (at least 12 characters)<input required minLength={12} type="password" value={newPassword} onChange={(e) => setNext(e.target.value)} className="mt-2 w-full rounded-lg border border-[#dce5e1] px-3 py-3" /></label>
    <button disabled={busy} className="mt-6 w-full rounded-lg bg-[#0077a8] py-3 font-semibold text-white">{busy ? "Updating…" : "Change password"}</button>
  </form></Centered>;
}

function Dashboard({ user, applications, balances, summary, onOpen, onNavigate }: {
  user: User; applications: Application[]; balances: NonNullable<SessionData["balances"]>;
  summary: Record<string, number | boolean | string> | null;
  onOpen: (application: Application) => void; onNavigate: (view: string) => void;
}) {
  const tasks = applications.filter((app) => user.role === "EMPLOYEE"
    ? app.employeeNo === user.employeeNo
    : user.role === "HOD" ? app.status === "AWAITING_HOD_RECOMMENDATION"
    : user.role === "EXECUTIVE_CHAIRPERSON" ? app.status === "AWAITING_EXECUTIVE_APPROVAL"
    : !["RECORDED_IN_BELINA", "HR_DECLINED", "EXECUTIVE_DECLINED"].includes(app.status));
  const annual = balances.find((item) => item.leave_category === "ANNUAL");
  return <>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <StatCard label={user.role === "EMPLOYEE" ? "Annual leave balance" : "Applications requiring action"} value={user.role === "EMPLOYEE" ? (annual?.balance_days ?? "Not entered") : String(tasks.length)} unit={user.role === "EMPLOYEE" && annual ? "days" : user.role === "EMPLOYEE" ? "Verify with HR / Belina" : "applications"} tone="green" />
      <StatCard label="Open applications" value={String(applications.filter((app) => !["RECORDED_IN_BELINA", "HR_DECLINED", "EXECUTIVE_DECLINED"].includes(app.status)).length)} unit="applications" tone="amber" />
      <StatCard label="Completed this year" value={String(applications.filter((app) => app.status === "RECORDED_IN_BELINA").length)} unit="recorded in Belina" tone="blue" />
    </div>
    {user.role === "HR" && summary && <div className="mt-5 grid gap-3 md:grid-cols-2">
      <div className="rounded-xl border border-[#ead8b9] bg-[#fff9ed] p-4 text-sm text-[#785c31]"><b>Belina integration is not configured.</b> {summary.belinaMessage}</div>
      <div className={`rounded-xl border p-4 text-sm ${summary.notificationsConfigured ? "border-[#b3dcea] bg-[#edf8fc] text-[#0077a8]" : "border-[#ead8b9] bg-[#fff9ed] text-[#785c31]"}`}><b>Email notifications {summary.notificationsConfigured ? "configured" : "not configured"}.</b> {String(summary.pendingEmails || 0)} queued.</div>
    </div>}
    <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
      <ApplicationList applications={tasks.slice(0, 8)} user={user} search="" setSearch={() => undefined} statusFilter="" setStatusFilter={() => undefined} onOpen={onOpen} compact />
      {user.role === "EMPLOYEE" ? <CalendarCard onApply={() => onNavigate("New application")} /> : <QuickLinks role={user.role} onNavigate={onNavigate} />}
    </div>
  </>;
}

function StatCard({ label, value, unit, tone }: { label: string; value: string; unit: string; tone: string }) {
  const colors: Record<string, string> = { green: "bg-[#e5f4fa] text-[#0077a8]", amber: "bg-[#fff1df] text-[#9a6527]", blue: "bg-[#e8eef8] text-[#4d6587]" };
  return <div className="rounded-xl border border-[#dfe7e3] bg-white p-5"><div className={`grid h-10 w-10 place-items-center rounded-lg ${colors[tone]}`}><CalendarDays size={20} /></div><div className="mt-5 text-sm text-[#718079]">{label}</div><div className="mt-1 text-2xl font-bold">{value}<span className="ml-1 text-xs font-normal text-[#718079]">{unit}</span></div></div>;
}

function ApplicationList({ applications, user, search, setSearch, statusFilter, setStatusFilter, onOpen, compact = false }: {
  applications: Application[]; user: User; search: string; setSearch: (value: string) => void;
  statusFilter: string; setStatusFilter: (value: string) => void; onOpen: (application: Application) => void; compact?: boolean;
}) {
  const showSearch = !compact && ["HR", "HOD"].includes(user.role);
  return <section className="overflow-hidden rounded-xl border border-[#dfe7e3] bg-white">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf1ef] px-5 py-4"><h2 className="font-bold">{compact ? "Recent applications" : "Leave applications"}</h2>
      {showSearch && <div className="flex w-full flex-wrap gap-2 sm:w-auto"><label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-[#dce5e1] px-3 sm:flex-none"><Search size={15} /><input value={search} onChange={(e) => setSearch(e.target.value)} className="min-w-0 w-full py-2 text-sm outline-none sm:w-36" placeholder="Search records" /></label><select aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="min-w-0 max-w-full flex-1 rounded-lg border border-[#dce5e1] px-3 py-2 text-sm sm:flex-none"><option value="">All statuses</option>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>}
    </div>
    {applications.length ? <div className="divide-y divide-[#edf1ef]">{applications.map((app) => <button key={app.id} onClick={() => onOpen(app)} className="flex w-full items-center gap-3 px-5 py-4 text-left transition hover:bg-[#fafcfb]">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#eaf6fa] text-[#0077a8]"><FileText size={18} /></div>
      <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="text-sm">{user.role === "EMPLOYEE" ? app.reference : app.employeeName}</b>{user.role !== "EMPLOYEE" && <span className="text-xs text-[#718079]">{app.reference}</span>}</div><div className="mt-1 text-xs text-[#718079]">{categoryLabels[app.leaveCategory] || app.leaveCategory} · {formatDate(app.startDate)} – {formatDate(app.endDate)} · {app.daysRequested} days</div><div className="mt-1 text-xs font-medium text-[#0077a8]">{statusLabels[app.status] || app.status.replaceAll("_", " ")}</div></div>
      {app.hasAttachment && <span title="Supporting document attached"><Download size={16} className="text-[#718079]" /></span>}<ChevronRight size={18} className="shrink-0 text-[#a1aca7]" />
    </button>)}</div> : <div className="px-5 py-10 text-center text-sm text-[#718079]">No applications found.</div>}
  </section>;
}

function CalendarCard({ onApply }: { onApply: () => void }) {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), 1);
  const days = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const blanks = (start.getDay() + 6) % 7;
  return <section className="rounded-xl border border-[#dfe7e3] bg-white p-5"><h2 className="font-bold">{today.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2><div className="mt-5 grid grid-cols-7 gap-1 text-center text-xs">{["M","T","W","T","F","S","S"].map((day, i) => <b key={`d-${i}`} className="pb-2 text-[#718079]">{day}</b>)}{Array.from({ length: blanks }, (_, i) => <span key={`b-${i}`} />)}{Array.from({ length: days }, (_, i) => i + 1).map((day) => <span key={day} className={`grid aspect-square place-items-center rounded-md ${day === today.getDate() ? "bg-[#0077a8] font-bold text-white" : ""}`}>{day}</span>)}</div><button onClick={onApply} className="mt-5 w-full rounded-lg border border-[#dce5e1] py-3 text-sm font-semibold text-[#0077a8]">Apply for leave</button></section>;
}

function QuickLinks({ role, onNavigate }: { role: Role; onNavigate: (view: string) => void }) {
  const links = role === "HR" ? [["Applications", "Review all leave requests"], ["Processing queue", "Record approved leave in Belina"], ["Staff & balances", "Manage employee access and balances"]] : role === "HOD" ? [["Recommendations", "Review your department queue"], ["Department applications", "Search historical requests"]] : [["Executive approvals", "Review HR-forwarded requests"]];
  return <section className="rounded-xl border border-[#dfe7e3] bg-white p-5"><h2 className="font-bold">Work queues</h2><div className="mt-3 space-y-2">{links.map(([title, detail]) => <button key={title} onClick={() => onNavigate(title)} className="flex w-full items-center justify-between rounded-lg border border-[#edf1ef] p-3 text-left hover:bg-[#fafcfb]"><span><span className="block text-sm font-semibold">{title}</span><span className="text-xs text-[#718079]">{detail}</span></span><ChevronRight size={17} /></button>)}</div></section>;
}

function BalanceView({ balances }: { balances: NonNullable<SessionData["balances"]> }) {
  return <section className="rounded-xl border border-[#dfe7e3] bg-white">
    <div className="border-b border-[#edf1ef] p-5"><h2 className="font-bold">Leave balances · {new Date().getFullYear()}</h2><p className="mt-1 text-sm text-[#718079]">Belina remains the authoritative source. Confirm balances with HR before planning leave.</p></div>
    {balances.length ? <div className="divide-y divide-[#edf1ef]">{balances.map((entry) => <div key={entry.leave_category} className="flex justify-between px-5 py-4 text-sm"><span>{categoryLabels[entry.leave_category] || entry.leave_category}</span><b>{entry.balance_days} days</b></div>)}</div> : <p className="p-5 text-sm text-[#718079]">HR has not entered balances for this year yet. Contact HR to verify your Belina balance.</p>}
  </section>;
}

function LeaveApplicationForm({ user, hods, onCancel, onCreated }: { user: User; hods: HODOption[]; onCancel: () => void; onCreated: () => Promise<void> }) {
  const [category, setCategory] = useState("ANNUAL");
  const [hodUserId, setHodUserId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return <form onSubmit={async (event) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const form = new FormData(event.currentTarget);
      await api("/api/applications", { method: "POST", body: form });
      await onCreated();
    } catch (issue) { setError(issue instanceof Error ? issue.message : "Could not submit application."); }
    finally { setBusy(false); }
  }} className="mx-auto max-w-3xl space-y-6 rounded-xl border border-[#dfe7e3] bg-white p-5 md:p-7">
    <div><h2 className="font-bold">Employee details</h2><div className="mt-3 grid gap-3 text-sm sm:grid-cols-2"><Info label="Full name" value={user.name} /><Info label="Employee number" value={user.employeeNo} /><Info label="Department" value={user.departmentName || "Not assigned"} /><Info label="Designation" value={user.jobTitle || "Not recorded"} /></div><p className="mt-3 text-xs text-[#718079]">These details come from your account profile. Ask HR to correct any errors.</p></div>
    <div><h2 className="mb-3 font-bold">Leave request</h2><div className="grid gap-4 sm:grid-cols-2">
      <label className="text-sm sm:col-span-2">Leave category<select name="leaveCategory" value={category} onChange={(e) => setCategory(e.target.value)} className="mt-2 w-full rounded-lg border border-[#dce5e1] px-3 py-3">{Object.entries(categoryLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
      {user.employeeCategory === "NON_EXECUTIVE" && <label className="text-sm sm:col-span-2">Head of Department (HOD)<select name="hodUserId" required value={hodUserId} onChange={(e) => setHodUserId(e.target.value)} className="mt-2 w-full rounded-lg border border-[#dce5e1] px-3 py-3"><option value="">Select your HOD</option>{hods.map((hod) => <option value={hod.id} key={hod.id}>{hod.name}</option>)}</select>{hods.length === 0 && <span className="mt-2 block text-sm text-[#8b4b35]">No active HOD is available for your department. Contact HR before submitting.</span>}</label>}
      <DateField name="startDate" label="From" /><DateField name="endDate" label="To" /><DateField name="resumptionDate" label="Resumption date" />
      <label className="text-sm">Days requested<input name="daysRequested" required type="number" min="0.5" step="0.5" max="366" className="mt-2 w-full rounded-lg border border-[#dce5e1] px-3 py-3" /></label>
      {["ANNUAL", "STUDY", "OTHER"].includes(category) && <p className="text-xs text-[#718079] sm:col-span-2">Your balance is entered and verified by HR from Belina; no entitlement or working-day calculation is assumed by this system.</p>}
      <label className="text-sm sm:col-span-2">Reason {["UNPAID", "OTHER"].includes(category) && <span className="text-[#b74e37]">(required)</span>}<textarea name="reason" required={["UNPAID", "OTHER"].includes(category)} rows={3} className="mt-2 w-full rounded-lg border border-[#dce5e1] px-3 py-3" /></label>
      <label className="text-sm sm:col-span-2">Contact address while on leave<textarea name="contactAddress" rows={2} className="mt-2 w-full rounded-lg border border-[#dce5e1] px-3 py-3" /></label>
      <label className="text-sm">Contact number<input name="contactNumber" className="mt-2 w-full rounded-lg border border-[#dce5e1] px-3 py-3" /></label>
      <label className="text-sm sm:col-span-2">Supporting document (PDF, JPEG or PNG; max 4 MB)<input name="supportingDocument" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="mt-2 block w-full rounded-lg border border-dashed border-[#dce5e1] p-3 text-sm" /></label>
    </div></div>
    <label className="flex items-start gap-3 text-sm"><input name="employeeDeclaration" value="true" required type="checkbox" className="mt-1 accent-[#0077a8]" /><span>I declare that the information provided is true and complete. This submission is my electronic acknowledgement.</span></label>
    {error && <p role="alert" className="text-sm text-[#8b4b35]">{error}</p>}
    <div className="flex flex-col-reverse gap-3 border-t border-[#edf1ef] pt-5 sm:flex-row sm:justify-end"><button type="button" onClick={onCancel} className="w-full rounded-lg border border-[#dce5e1] px-5 py-3 text-sm font-semibold sm:w-auto">Cancel</button><button disabled={busy || (user.employeeCategory === "NON_EXECUTIVE" && hods.length === 0)} className="w-full rounded-lg bg-[#0077a8] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60 sm:w-auto">{busy ? "Submitting…" : "Submit application"}</button></div>
  </form>;
}

function DateField({ name, label }: { name: string; label: string }) {
  return <label className="text-sm">{label}<input required name={name} type="date" className="mt-2 w-full rounded-lg border border-[#dce5e1] px-3 py-3" /></label>;
}
function Info({ label, value }: { label: string; value: string }) {
  return <div><div className="text-xs text-[#718079]">{label}</div><div className="font-medium">{value}</div></div>;
}

function ApplicationDetails({ application, timeline, user, busy, onClose, onDecision }: {
  application: Application; timeline: TimelineAction[]; user: User; busy: boolean;
  onClose: () => void; onDecision: (action: string, comments: string, reference?: string) => Promise<void>;
}) {
  const [comments, setComments] = useState("");
  const [reference, setReference] = useState("");
  const actions = useMemo(() => {
    if (user.role === "HOD" && application.status === "AWAITING_HOD_RECOMMENDATION") return [["RECOMMEND", "Recommend", "primary"], ["NOT_RECOMMEND", "Not recommend", "danger"]];
    if (user.role === "HR" && ["HOD_RECOMMENDED", "HOD_NOT_RECOMMENDED"].includes(application.status)) return [["HR_APPROVE", "Approve", "primary"], ["HR_DECLINE", "Decline", "danger"]];
    if (user.role === "HR" && application.status === "AWAITING_HR_REVIEW") return [["FORWARD_EXECUTIVE", "Forward to Chairperson", "primary"], ["HR_DECLINE", "Decline", "danger"]];
    if (user.role === "EXECUTIVE_CHAIRPERSON" && application.status === "AWAITING_EXECUTIVE_APPROVAL") return [["EXECUTIVE_APPROVE", "Approve", "primary"], ["EXECUTIVE_DECLINE", "Decline", "danger"]];
    if (user.role === "HR" && application.status === "PENDING_HR_PROCESSING") return [["RECORD_IN_BELINA", "Mark recorded in Belina", "primary"]];
    return [];
  }, [application.status, user.role]);

  return <div className="print-backdrop fixed inset-0 z-40 flex items-end justify-center bg-[#10241f]/50 md:items-center md:p-6">
    <div className="print-panel max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl bg-white shadow-2xl md:rounded-2xl">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-[#e7ece9] bg-white px-5 py-4"><div><div className="text-xs text-[#718079]">{application.reference}</div><h2 className="text-xl font-bold">{categoryLabels[application.leaveCategory] || application.leaveCategory}</h2></div><div className="no-print flex gap-2"><button onClick={() => window.print()} aria-label="Print application" className="grid h-9 w-9 place-items-center rounded-lg border border-[#dce5e1]"><Printer size={17} /></button><button onClick={onClose} aria-label="Close details" className="grid h-9 w-9 place-items-center rounded-lg border border-[#dce5e1]"><X size={17} /></button></div></header>
      <div className="space-y-6 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><span className="rounded-full bg-[#e5f4fa] px-3 py-1 text-sm font-semibold text-[#0077a8]">{statusLabels[application.status] || application.status}</span><span className="text-xs text-[#718079]">Created {formatDate(application.createdAt)}</span></div>
        <section><h3 className="mb-3 font-bold">Employee</h3><div className="grid gap-3 sm:grid-cols-2"><Info label="Name" value={application.employeeName} /><Info label="Employee no." value={application.employeeNo} /><Info label="Email" value={application.employeeEmail} /><Info label="Department" value={application.departmentName || "Not assigned"} /><Info label="Assigned HOD" value={application.hodName || (application.employeeCategory === "EXECUTIVE_MANAGEMENT" ? "Not required" : "Not assigned")} /><Info label="Designation" value={application.jobTitle || "Not recorded"} /><Info label="Work location" value={application.workLocation || "Not recorded"} /></div></section>
        <section><h3 className="mb-3 font-bold">Request</h3><div className="grid gap-3 sm:grid-cols-2"><Info label="Leave dates" value={`${formatDate(application.startDate)} – ${formatDate(application.endDate)}`} /><Info label="Resumption" value={formatDate(application.resumptionDate)} /><Info label="Days requested" value={String(application.daysRequested)} /><Info label="Balance before" value={application.balanceBefore == null ? "Verify with Belina" : `${application.balanceBefore} days`} /><Info label="Projected balance" value={application.projectedBalance == null ? "Not calculated" : `${application.projectedBalance} days`} /></div>{application.reason && <p className="mt-3 whitespace-pre-wrap text-sm"><b>Reason:</b> {application.reason}</p>}{application.contactAddress && <p className="mt-2 text-sm"><b>Contact while on leave:</b> {application.contactAddress} {application.contactNumber}</p>}</section>
        {application.hasAttachment && application.attachmentId && <a className="no-print inline-flex items-center gap-2 rounded-lg border border-[#dce5e1] px-4 py-2 text-sm font-semibold text-[#0077a8]" href={`/api/files/${application.attachmentId}`}><Download size={16} /> Download supporting document</a>}
        <section><h3 className="mb-3 font-bold">Audit trail</h3><ol className="space-y-3 border-l-2 border-[#dce5e1] pl-4">{timeline.map((item, index) => <li key={`${item.createdAt}-${index}`} className="relative"><span className="absolute -left-[22px] top-1 h-3 w-3 rounded-full bg-[#0077a8]" /><div className="text-sm font-semibold">{item.decision || item.action.replaceAll("_", " ")}</div><div className="text-xs text-[#718079]">{item.actorName} · {roleLabels[item.actorRole] || item.actorRole} · {formatDate(item.createdAt)}</div>{item.comments && <p className="mt-1 whitespace-pre-wrap text-sm">{item.comments}</p>}</li>)}</ol></section>
        {actions.length > 0 && <section className="no-print rounded-xl border border-[#dfe7e3] bg-[#f8faf9] p-4"><h3 className="font-bold">Record your decision</h3>
          {actions.some(([action]) => ["NOT_RECOMMEND", "HR_DECLINE", "EXECUTIVE_DECLINE"].includes(action)) && <label className="mt-3 block text-sm">Comments {actions.some(([action]) => ["NOT_RECOMMEND", "HR_DECLINE", "EXECUTIVE_DECLINE"].includes(action)) && <span className="text-[#b74e37]">(required for decline)</span>}<textarea value={comments} onChange={(e) => setComments(e.target.value)} rows={3} className="mt-2 w-full rounded-lg border border-[#dce5e1] bg-white px-3 py-3" /></label>}
          {application.status === "PENDING_HR_PROCESSING" && <label className="mt-3 block text-sm">Belina record/reference<input required value={reference} onChange={(e) => setReference(e.target.value)} className="mt-2 w-full rounded-lg border border-[#dce5e1] bg-white px-3 py-3" placeholder="Enter HR / payroll reference" /></label>}
          <div className="mt-4 flex flex-wrap gap-2">{actions.map(([action, label, tone]) => <button key={action} disabled={busy || (["NOT_RECOMMEND", "HR_DECLINE", "EXECUTIVE_DECLINE"].includes(action) && !comments.trim()) || (action === "RECORD_IN_BELINA" && !reference.trim())} onClick={() => onDecision(action, comments, reference)} className={`rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50 ${tone === "danger" ? "border border-[#e5b7a9] text-[#9d4933]" : "bg-[#0077a8] text-white"}`}>{label}</button>)}</div>
        </section>}
      </div>
    </div>
  </div>;
}

function HRAdmin({ accounts, onCreated, onBalanceSaved }: {
  accounts: UserAccount[]; onCreated: (temporaryPassword: string) => Promise<void>; onBalanceSaved: () => Promise<void>;
}) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [userId, setUserId] = useState("");
  const [category, setCategory] = useState("ANNUAL");
  const [balance, setBalance] = useState("");
  const [busy, setBusy] = useState(false);
  const currentYear = new Date().getFullYear();
  return <div className="grid gap-6 lg:grid-cols-2">
    <form onSubmit={async (event) => {
      event.preventDefault(); setBusy(true); setError(""); setMessage("");
      try {
        const form = new FormData(event.currentTarget);
        const result = await api<{ temporaryPassword: string }>("/api/hr/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(form)) });
        setMessage("New employee account created.");
        await onCreated(result.temporaryPassword);
        event.currentTarget.reset();
      } catch (issue) { setError(issue instanceof Error ? issue.message : "Could not create employee account."); }
      finally { setBusy(false); }
    }} className="rounded-xl border border-[#dfe7e3] bg-white p-5">
      <h2 className="mb-4 flex items-center gap-2 font-bold"><Users size={18} /> Add employee account</h2>
      <div className="grid gap-3 sm:grid-cols-2">{[
        ["employeeNo", "Employee number"], ["name", "Full name"], ["email", "Work email"], ["departmentName", "Department"], ["jobTitle", "Job title"], ["contactNumber", "Contact number"],
      ].map(([name, label]) => <label key={name} className="text-sm">{label}<input required={["employeeNo", "name", "email"].includes(name)} name={name} type={name === "email" ? "email" : "text"} className="mt-1 w-full rounded-lg border border-[#dce5e1] px-3 py-2" /></label>)}
        <label className="text-sm">Role<select name="role" className="mt-1 w-full rounded-lg border border-[#dce5e1] px-3 py-2"><option value="EMPLOYEE">Employee</option><option value="HOD">Head of Department</option><option value="HR">HR</option><option value="EXECUTIVE_CHAIRPERSON">Executive Chairperson</option></select></label>
        <label className="text-sm">Employee category<select name="employeeCategory" className="mt-1 w-full rounded-lg border border-[#dce5e1] px-3 py-2"><option value="NON_EXECUTIVE">Non-executive</option><option value="EXECUTIVE_MANAGEMENT">Executive Management</option></select></label>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-[#8b4b35]">{error}</p>}{message && <p role="status" className="mt-3 text-sm text-[#0077a8]">{message}</p>}
      <button disabled={busy} className="mt-4 rounded-lg bg-[#0077a8] px-4 py-2 text-sm font-semibold text-white">{busy ? "Creating…" : "Create account"}</button>
    </form>

    <form onSubmit={async (event) => {
      event.preventDefault(); setBusy(true); setError(""); setMessage("");
      try {
        await api("/api/hr/balances", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, leaveCategory: category, leaveYear: currentYear, balanceDays: balance }) });
        setBalance(""); setMessage("Balance saved; the change is audited."); await onBalanceSaved();
      } catch (issue) { setError(issue instanceof Error ? issue.message : "Could not update balance."); }
      finally { setBusy(false); }
    }} className="rounded-xl border border-[#dfe7e3] bg-white p-5">
      <h2 className="mb-4 flex items-center gap-2 font-bold"><Settings size={18} /> Set verified leave balance</h2>
      <label className="block text-sm">Employee<select required value={userId} onChange={(e) => setUserId(e.target.value)} className="mt-1 w-full rounded-lg border border-[#dce5e1] px-3 py-2"><option value="">Select employee</option>{accounts.map((account) => <option value={account.id} key={account.id}>{account.employeeNo} · {account.name}</option>)}</select></label>
      <div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-sm">Leave category<select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 w-full rounded-lg border border-[#dce5e1] px-3 py-2">{Object.entries(categoryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="text-sm">Days for {currentYear}<input required min="0" max="9999" step="0.5" type="number" value={balance} onChange={(e) => setBalance(e.target.value)} className="mt-1 w-full rounded-lg border border-[#dce5e1] px-3 py-2" /></label></div>
      <p className="mt-3 text-xs text-[#718079]">Enter a balance verified in Belina. Entitlements and calculations are not assumed by this system.</p>
      <button disabled={busy || !userId} className="mt-4 rounded-lg bg-[#0077a8] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save balance</button>
    </form>

    <section className="overflow-hidden rounded-xl border border-[#dfe7e3] bg-white lg:col-span-2"><div className="border-b border-[#edf1ef] px-5 py-4"><h2 className="font-bold">Employee directory</h2></div><div className="max-h-96 divide-y divide-[#edf1ef] overflow-auto">{accounts.map((account) => <div key={account.id} className="flex flex-wrap justify-between gap-2 px-5 py-3 text-sm"><span className="min-w-0 break-all sm:break-normal"><b>{account.name}</b> · {account.employeeNo} · {account.email}</span><span className="text-[#718079]">{account.departmentName || "No department"} · {roleLabels[account.role]}</span></div>)}</div></section>
  </div>;
}

function formatDate(value: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}
