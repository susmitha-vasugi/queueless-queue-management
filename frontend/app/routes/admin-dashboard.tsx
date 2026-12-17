import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { useQueue, type TokenManagementFilters } from "../context/QueueContext";
import type { QueueToken } from "../types/queue";
import { formatTokenNumber } from "../utils/formatTokenNumber";

type AdminTab = "dashboard" | "tokens" | "control" | "reports" | "settings";
type QueueControlAction = "call_next" | "serve" | "complete" | "skip";
const AVERAGE_WAIT_DISPLAY_MINUTES = 15;

const navigationItems: { id: AdminTab; label: string }[] = [
  { id: "dashboard", label: "Dashboard" },
  { id: "tokens", label: "Token Management" },
  { id: "control", label: "Queue Control" },
  { id: "reports", label: "Reports" },
  { id: "settings", label: "Settings" },
];

interface ActivityRow {
  id: string;
  tokenNumber: string;
  visitorName: string;
  activity: string;
  status: string;
  occurredAt: string;
}

export function meta() {
  return [{ title: "Admin Dashboard | Queueless" }];
}

export default function AdminDashboard() {
  const {
    queueTokens,
    services,
    isAdminLoggedIn,
    adminUsername,
    isLoading,
    isApiOnline,
    apiError,
    publicApiStatus,
    dashboardStats,
    loadAdminData,
    refreshPublicQueue,
    logoutAdmin,
    callNextToken,
    serveToken,
    closeCurrentToken,
    skipWaitingToken,
    updateTokenStatus,
    loadTokenManagementData,
  } = useQueue();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<AdminTab>("dashboard");
  const [tokenFilterDraft, setTokenFilterDraft] = useState<TokenManagementFilters>(
    createDefaultTokenManagementFilters,
  );
  const [appliedTokenFilters, setAppliedTokenFilters] = useState<TokenManagementFilters>(
    createDefaultTokenManagementFilters,
  );
  const [filteredManagementTokens, setFilteredManagementTokens] = useState<QueueToken[]>([]);
  const [isLoadingManagementTokens, setIsLoadingManagementTokens] = useState(false);
  const [tokenManagementError, setTokenManagementError] = useState<string | null>(null);
  const [processingQueueAction, setProcessingQueueAction] = useState<string | null>(null);
  const [timerNow, setTimerNow] = useState(() => Date.now());

  useEffect(() => {
    if (isLoading) return;
    if (!isAdminLoggedIn) return;
    void loadAdminData();
    const refreshInterval = window.setInterval(() => void loadAdminData(), 15_000);
    return () => window.clearInterval(refreshInterval);
  }, [isLoading, isAdminLoggedIn, loadAdminData]);

  useEffect(() => {
    if (isLoading) return;
    const refreshInterval = window.setInterval(() => void refreshPublicQueue(), 15_000);
    return () => window.clearInterval(refreshInterval);
  }, [isLoading, refreshPublicQueue]);

  const visibleDashboardStats = isAdminLoggedIn ? dashboardStats : null;
  const visibleQueueTokens = isAdminLoggedIn ? queueTokens : [];
  const visibleServices = isAdminLoggedIn ? services : [];
  const waitingTokens = visibleQueueTokens
    .filter((token) => token.status === "waiting")
    .sort((left, right) =>
      left.createdAt.localeCompare(right.createdAt) || Number(left.id) - Number(right.id),
    );
  const nextWaitingToken = waitingTokens[0];
  const todayQueueTokens = [...visibleQueueTokens].sort((left, right) =>
    left.createdAt.localeCompare(right.createdAt) || Number(left.id) - Number(right.id),
  );
  const servingTokens = visibleQueueTokens.filter((token) => token.status === "serving");
  const activeToken = servingTokens[0] ?? null;
  useEffect(() => {
    if (!activeToken?.calledAt) return;
    setTimerNow(Date.now());
    const timer = window.setInterval(() => setTimerNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeToken?.id, activeToken?.calledAt]);

  useEffect(() => {
    if (activeTab !== "tokens" || !isAdminLoggedIn) return;
    let active = true;

    const refreshTokens = async (showLoading: boolean) => {
      if (showLoading) {
        setIsLoadingManagementTokens(true);
        setFilteredManagementTokens([]);
      }
      try {
        const result = await loadTokenManagementData(appliedTokenFilters);
        if (active) {
          setFilteredManagementTokens(result);
          setTokenManagementError(null);
          if (appliedTokenFilters.search.trim() !== "" && result.length > 0) {
            const matchingDates = result
              .map((token) => token.createdAt.slice(0, 10))
              .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))
              .sort();
            const fromDate = matchingDates[0];
            const toDate = matchingDates[matchingDates.length - 1];
            if (
              fromDate
              && toDate
              && (fromDate !== appliedTokenFilters.fromDate || toDate !== appliedTokenFilters.toDate)
            ) {
              setTokenFilterDraft((filters) => ({ ...filters, fromDate, toDate }));
              setAppliedTokenFilters((filters) => ({ ...filters, fromDate, toDate }));
            }
          }
        }
      } catch (error) {
        if (active) {
          setTokenManagementError(
            error instanceof Error ? error.message : "Unable to load filtered token records.",
          );
        }
      } finally {
        if (active && showLoading) setIsLoadingManagementTokens(false);
      }
    };

    void refreshTokens(true);
    const refreshInterval = window.setInterval(() => void refreshTokens(false), 15_000);
    return () => {
      active = false;
      window.clearInterval(refreshInterval);
    };
  }, [activeTab, isAdminLoggedIn, appliedTokenFilters, loadTokenManagementData]);

  const handleApplyTokenFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      tokenFilterDraft.fromDate
      && tokenFilterDraft.toDate
      && tokenFilterDraft.fromDate > tokenFilterDraft.toDate
    ) {
      setTokenManagementError("From Date must not be after To Date.");
      return;
    }
    if (
      tokenFilterDraft.fromTime
      && tokenFilterDraft.toTime
      && tokenFilterDraft.fromTime > tokenFilterDraft.toTime
    ) {
      setTokenManagementError("From Time must not be after To Time.");
      return;
    }
    setTokenManagementError(null);
    setAppliedTokenFilters({ ...tokenFilterDraft });
  };

  const handleResetTokenFilters = () => {
    const defaultFilters = createDefaultTokenManagementFilters();
    setTokenFilterDraft(defaultFilters);
    setTokenManagementError(null);
    setAppliedTokenFilters(defaultFilters);
  };

  const handleExportTokensCsv = () => {
    if (!isAdminLoggedIn || filteredManagementTokens.length === 0) return;
    downloadTokensCsv(filteredManagementTokens);
  };

  const handleQueueAction = async (action: QueueControlAction, token: QueueToken) => {
    setProcessingQueueAction(token.id);
    try {
      if (action === "call_next") await callNextToken();
      else if (action === "serve") await serveToken(token.id);
      else if (action === "complete") await closeCurrentToken(token.id);
      else if (action === "skip" && token.status === "serving") {
        await updateTokenStatus(token.id, "closed");
      } else if (action === "skip") await skipWaitingToken(token.id);
    } finally {
      setProcessingQueueAction(null);
    }
  };

  const handleCallNext = async () => {
    if (!nextWaitingToken || activeToken || processingQueueAction !== null) return;

    setProcessingQueueAction(nextWaitingToken.id);
    try {
      await callNextToken();
    } finally {
      setProcessingQueueAction(null);
    }
  };

  const stats = {
    totalTokens: visibleDashboardStats?.totalTokens ?? null,
    waiting: visibleDashboardStats?.waitingVisitors ?? null,
    completed: visibleDashboardStats?.completedTokens ?? null,
  };
  const activeStartedAt = activeToken?.calledAt
    ? new Date(activeToken.calledAt.replace(" ", "T")).getTime()
    : null;
  const elapsedServingTime = activeStartedAt !== null && Number.isFinite(activeStartedAt)
    ? formatElapsedMinutesSeconds(timerNow - activeStartedAt)
    : "—";
  const tokensPerHour = visibleDashboardStats?.tokensPerHour ?? null;
  const adminInitials = adminUsername?.slice(0, 2).toUpperCase() ?? "AD";
  const recentActivityEmptyMessage = !isAdminLoggedIn
    ? "Admin sign-in is required to view live activity."
    : visibleDashboardStats
      ? "No recent activity."
      : "Live activity is unavailable.";
  const currentTab = activeTab;
  const selectedNavigation = currentTab;
  const pageTitle = navigationItems.find((item) => item.id === currentTab)?.label ?? "Dashboard";

  return (
    <div className="min-h-screen bg-[#F3F5F8] text-[#1E2631] lg:flex">
      <aside className="border-b border-[#2E3846] bg-[#1E2631] lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-64 lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-3 px-5 py-5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#1E2631] text-lg font-bold text-white ring-1 ring-white/40">
            Q
          </span>
          <span className="text-lg font-bold text-white">Queueless</span>
        </div>
        <nav
          aria-label="Admin navigation"
          className="flex gap-2 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:overflow-visible lg:px-4 lg:py-4"
        >
          {navigationItems.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-current={selectedNavigation === id ? "page" : undefined}
              onClick={() => setActiveTab(id)}
              className={`shrink-0 rounded-xl px-4 py-3 text-left text-sm font-semibold transition ${
                selectedNavigation === id
                  ? "bg-[#2E3846] text-white"
                  : "text-slate-200 hover:bg-[#2E3846] hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            disabled={!isAdminLoggedIn}
            onClick={() => {
              void logoutAdmin().then((loggedOut) => {
                if (loggedOut) navigate("/admin/login");
              });
            }}
            className="shrink-0 rounded-xl px-4 py-3 text-left text-sm font-semibold text-slate-200 transition hover:bg-[#2E3846] hover:text-white disabled:cursor-not-allowed disabled:opacity-50 lg:mt-auto"
          >
            Logout
          </button>
        </nav>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-7 sm:py-8 lg:ml-64 lg:px-10">
        <div className="mx-auto max-w-6xl">
          <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold text-[#1E2631]">{pageTitle}</h1>
              <p className={`mt-1 text-xs ${
                publicApiStatus === "connected"
                  ? "text-emerald-700"
                  : publicApiStatus === "failed"
                    ? "text-rose-700"
                    : "text-slate-600"
              }`}>
                {publicApiStatus === "connected"
                  ? "Backend Connected"
                  : publicApiStatus === "failed"
                    ? "Backend Connection Failed"
                    : "Checking Backend Connection..."}
              </p>
            </div>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
              {isAdminLoggedIn ? (
                <div className="flex items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-[#1E2631] text-xs font-extrabold text-white">
                    {adminInitials}
                  </span>
                  <span className="leading-tight">
                    <span className="block text-xs font-bold text-[#1E2631]">Admin User</span>
                    <span className="block text-[11px] text-slate-500">{adminUsername}</span>
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate("/admin/login")}
                  className="rounded-xl bg-[#1E2631] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#2E3846]"
                >
                  Admin Sign In
                </button>
              )}
            </div>
          </header>

          {apiError && (isAdminLoggedIn || !isApiOnline) && (
            <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <span>{apiError}</span>
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => {
                  if (isAdminLoggedIn) void loadAdminData();
                  else navigate("/admin/login");
                }}
              >
                {isAdminLoggedIn ? "Retry" : "Sign in"}
              </button>
            </div>
          )}

        {currentTab === "dashboard" && (
          <section>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                label="Total Tokens Today"
                value={stats.totalTokens ?? "—"}
                description="Since 08:00 AM"
              />
              <StatCard
                label="Waiting"
                value={stats.waiting ?? "—"}
                description="In queue now"
              />
              <StatCard
                label="Completed"
                value={stats.completed ?? "—"}
                description="Served today"
              />
              <StatCard
                label="Avg. Waiting Time"
                value={`${AVERAGE_WAIT_DISPLAY_MINUTES} min`}
                description="Standard estimate"
              />
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
              <section className="flex flex-col rounded-2xl border border-[#2E3846] bg-[#1E2631] p-5">
                <h2 className="text-xs font-bold tracking-wider text-slate-300">
                  CURRENT SERVING TOKEN
                </h2>
                {activeToken ? (
                  <div className="mt-3">
                    <p className="text-4xl font-extrabold text-white">
                      {formatTokenNumber(activeToken.tokenNumber)}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {activeToken.visitorName} · {activeToken.phone || "—"}
                    </p>
                    <p className="mt-2 text-xs text-slate-300">
                      Started {activeToken.calledAt
                        ? formatActivityTime(activeToken.calledAt)
                        : "—"} · Elapsed {elapsedServingTime}
                    </p>
                  </div>
                ) : (
                  <p className="mt-3 flex-1 text-sm text-slate-300">
                    {isAdminLoggedIn
                      ? "No token is currently serving."
                      : "Admin access is required to view the active token."}
                  </p>
                )}
                <button
                  type="button"
                  disabled={!isAdminLoggedIn}
                  onClick={() => setActiveTab("control")}
                  className="mt-5 min-h-10 rounded-lg bg-white px-4 py-2 text-sm font-bold text-[#1E2631] transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Go to Queue Control
                </button>
              </section>

              <HourlyChart
                values={tokensPerHour}
                className="lg:col-span-2"
                emptyMessage={!isAdminLoggedIn
                  ? "Admin sign-in is required to view hourly token counts."
                  : "Live hourly data is unavailable."}
              />
            </div>

            <RecentActivityTable
              activities={visibleDashboardStats?.recentActivity ?? []}
              emptyMessage={recentActivityEmptyMessage}
              onViewAll={() => setActiveTab("tokens")}
            />
          </section>
        )}

        {currentTab === "tokens" && (
          <section className="space-y-4">
            <form
              onSubmit={handleApplyTokenFilters}
              className="grid grid-cols-1 gap-3 rounded-2xl border border-[#CBD5E1] bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8"
            >
              <label className="space-y-1 text-xs font-semibold text-slate-600">
                From Date
                <input
                  type="date"
                  value={tokenFilterDraft.fromDate}
                  onChange={(event) => setTokenFilterDraft((filters) => ({
                    ...filters,
                    fromDate: event.currentTarget.value,
                  }))}
                  className="min-h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-2 text-sm text-[#1E2631]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-slate-600">
                To Date
                <input
                  type="date"
                  value={tokenFilterDraft.toDate}
                  onChange={(event) => setTokenFilterDraft((filters) => ({
                    ...filters,
                    toDate: event.currentTarget.value,
                  }))}
                  className="min-h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-2 text-sm text-[#1E2631]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-slate-600">
                From Time
                <input
                  type="time"
                  value={tokenFilterDraft.fromTime}
                  onChange={(event) => setTokenFilterDraft((filters) => ({
                    ...filters,
                    fromTime: event.currentTarget.value,
                  }))}
                  className="min-h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-2 text-sm text-[#1E2631]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-slate-600">
                To Time
                <input
                  type="time"
                  value={tokenFilterDraft.toTime}
                  onChange={(event) => setTokenFilterDraft((filters) => ({
                    ...filters,
                    toTime: event.currentTarget.value,
                  }))}
                  className="min-h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-2 text-sm text-[#1E2631]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-slate-600">
                Status
                <select
                  value={tokenFilterDraft.status}
                  onChange={(event) => {
                    const status = event.currentTarget.value;
                    if (isTokenManagementStatus(status)) {
                      setTokenFilterDraft((filters) => ({ ...filters, status }));
                    }
                  }}
                  className="min-h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-2 text-sm text-[#1E2631]"
                >
                  <option value="all">All</option>
                  <option value="waiting">Waiting</option>
                  <option value="serving">Serving</option>
                  <option value="completed">Completed</option>
                  <option value="skipped">Skipped</option>
                </select>
              </label>
              <label className="space-y-1 text-xs font-semibold text-slate-600 xl:col-span-2">
                Search
                <input
                  type="search"
                  maxLength={100}
                  placeholder="Token, name or mobile..."
                  value={tokenFilterDraft.search}
                  onChange={(event) => setTokenFilterDraft((filters) => ({
                    ...filters,
                    search: event.currentTarget.value,
                  }))}
                  className="min-h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#1E2631] placeholder:text-slate-400"
                />
              </label>
              <div className="flex items-end gap-2 xl:col-span-2">
                <button
                  type="submit"
                  disabled={!isAdminLoggedIn || isLoadingManagementTokens}
                  className="min-h-10 flex-1 rounded-lg bg-[#1E2631] px-4 text-sm font-bold text-white hover:bg-[#2E3846] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Apply
                </button>
                <button
                  type="button"
                  onClick={handleResetTokenFilters}
                  className="min-h-10 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-4 text-sm font-bold text-[#1E2631] hover:bg-[#F8FAFC]"
                >
                  Reset
                </button>
              </div>
            </form>

            {tokenManagementError && (
              <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                {tokenManagementError}
              </p>
            )}

            <section className="overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white">
              <header className="flex items-center justify-between gap-3 px-5 py-4">
                <h2 className="text-sm font-bold text-[#1E2631]">All Tokens</h2>
                <button
                  type="button"
                  disabled={!isAdminLoggedIn || filteredManagementTokens.length === 0}
                  onClick={handleExportTokensCsv}
                  className="rounded-lg bg-[#1E2631] px-4 py-2 text-sm font-bold text-white hover:bg-[#2E3846] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Export CSV
                </button>
              </header>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="bg-[#F8FAFC] text-[#1E2631]">
                    <tr>
                      <th className="px-4 py-3">Token</th>
                      <th className="px-4 py-3">Visitor Name</th>
                      <th className="px-4 py-3">Mobile</th>
                      <th className="px-4 py-3">Registered</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Start Time</th>
                      <th className="px-4 py-3">End Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {!isAdminLoggedIn || isLoadingManagementTokens || filteredManagementTokens.length === 0 ? (
                      <tr>
                        <td className="px-4 py-6 text-center text-slate-500" colSpan={7}>
                          {!isAdminLoggedIn
                            ? "Admin access is required to view live token records."
                            : isLoadingManagementTokens
                              ? "Loading live tokens..."
                              : tokenManagementError
                                ? "Token records are unavailable."
                                : "No tokens match these filters."}
                        </td>
                      </tr>
                    ) : filteredManagementTokens.map((token) => {
                      const status = token.status === "closed" ? "skipped" : token.status;
                      return (
                        <tr key={token.id}>
                          <td className="whitespace-nowrap px-4 py-3 font-extrabold text-[#1E2631]">
                            {formatTokenNumber(token.tokenNumber)}
                          </td>
                          <td className="px-4 py-3">{token.visitorName}</td>
                          <td className="whitespace-nowrap px-4 py-3">{token.phone || "—"}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                            {formatRegisteredDateTime(token.createdAt)}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`token-status-pill status-${status}`}>
                              {status.toUpperCase()}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                            {formatClockTime(token.calledAt)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                            {formatClockTime(token.completedAt ?? token.skippedAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </section>
        )}

        {currentTab === "control" && (
          <section className="space-y-5">
            <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.5fr)]">
              <section className="rounded-2xl border border-[#2E3846] bg-[#1E2631] p-5 sm:p-6">
                <h2 className="text-sm font-bold tracking-wide text-slate-300">NOW SERVING</h2>
                {activeToken ? (
                  <>
                    <p className="mt-3 text-5xl font-extrabold tracking-tight text-white">
                      {formatTokenNumber(activeToken.tokenNumber)}
                    </p>
                    <p className="mt-1 text-sm text-slate-300">
                      Serving for {elapsedServingTime}
                    </p>
                    <dl className="mt-5 grid grid-cols-1 gap-y-3 border-t border-slate-600 pt-4 text-sm">
                      <TokenDetail label="Visitor" value={activeToken.visitorName} />
                      <TokenDetail label="Mobile" value={activeToken.phone || "—"} />
                      <TokenDetail label="Registered" value={formatTimestamp(activeToken.createdAt)} />
                      <TokenDetail label="Service Started" value={formatTimestamp(activeToken.calledAt)} />
                    </dl>
                  </>
                ) : (
                  <p className="mt-4 rounded-xl bg-[#2E3846] px-4 py-8 text-center text-sm text-slate-200">
                    {isAdminLoggedIn ? "No token is currently serving." : "Admin access is required to view the live queue."}
                  </p>
                )}
              </section>

              <section className="min-w-0 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
                <header className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
                  <h2 className="text-lg font-bold text-slate-900">Today's Tokens</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1 text-sm font-bold text-[#1E2631]">
                      {waitingTokens.length} waiting
                    </span>
                    <button
                      type="button"
                      disabled={!nextWaitingToken || Boolean(activeToken) || processingQueueAction !== null}
                      onClick={() => void handleCallNext()}
                      className="rounded-lg bg-[#1E2631] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#2E3846] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Call Next Token
                    </button>
                  </div>
                </header>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 text-sm text-slate-500">
                  <span>Showing all {todayQueueTokens.length} tokens from today</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className="bg-[#F8FAFC] text-[#1E2631]">
                      <tr>
                        <th className="px-4 py-3">#</th>
                        <th className="px-4 py-3">Token</th>
                        <th className="px-4 py-3">Visitor</th>
                        <th className="px-4 py-3">Registered</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {todayQueueTokens.length === 0 ? (
                        <tr>
                          <td className="px-4 py-8 text-center text-slate-500" colSpan={6}>
                            {isAdminLoggedIn ? "No tokens have been generated today." : "Admin access is required to view today's tokens."}
                          </td>
                        </tr>
                      ) : todayQueueTokens.map((token, index) => {
                        const status = token.status === "closed" ? "skipped" : token.status;
                        return (
                        <tr key={token.id}>
                          <td className="px-4 py-3 text-slate-500">{index + 1}</td>
                          <td className="px-4 py-3 font-extrabold text-[#1E2631]">
                            {formatTokenNumber(token.tokenNumber)}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-800">{token.visitorName}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                            {formatTimestamp(token.createdAt)}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`token-status-pill status-${status}`}>
                              {status.toUpperCase()}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {token.status === "waiting" || token.status === "serving" ? (
                              <select
                                aria-label={`Actions for token ${formatTokenNumber(token.tokenNumber)}`}
                                defaultValue=""
                                disabled={processingQueueAction !== null}
                                onChange={(event) => {
                                  const action = event.currentTarget.value;
                                  event.currentTarget.value = "";
                                  if (
                                    action === "call_next"
                                    || action === "serve"
                                    || action === "complete"
                                    || action === "skip"
                                  ) {
                                    void handleQueueAction(action, token);
                                  }
                                }}
                                className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 disabled:cursor-wait disabled:opacity-60"
                              >
                                <option value="" disabled>Choose action</option>
                                {token.status === "waiting" ? (
                                  <>
                                    <option
                                      value="call_next"
                                      disabled={Boolean(activeToken) || token.id !== nextWaitingToken?.id}
                                    >
                                      Call Next Token
                                    </option>
                                    <option value="serve" disabled={Boolean(activeToken)}>
                                      Start Serving
                                    </option>
                                    <option value="skip">Skip This Token</option>
                                  </>
                                ) : (
                                  <>
                                    <option value="complete">Complete</option>
                                    <option value="skip">Skip</option>
                                  </>
                                )}
                              </select>
                            ) : "—"}
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <footer className="flex justify-end border-t border-slate-100 px-5 py-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab("tokens")}
                    className="text-sm font-bold text-[#1E2631] underline-offset-2 hover:underline"
                  >
                    View all
                  </button>
                </footer>
              </section>
            </div>
          </section>
        )}

        {currentTab === "reports" && (
          <section className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Total Tokens Today" value={stats.totalTokens ?? "—"} />
              <StatCard label="Waiting" value={stats.waiting ?? "—"} />
              <StatCard label="Completed" value={stats.completed ?? "—"} />
              <StatCard
                label="Avg. Waiting Time"
                value={`${AVERAGE_WAIT_DISPLAY_MINUTES} min`}
                description="Standard estimate"
              />
            </div>
            <HourlyChart
              values={tokensPerHour}
              emptyMessage={!isAdminLoggedIn
                ? "Admin sign-in is required to view hourly token counts."
                : "Live hourly data is unavailable."}
            />
            <RecentActivityTable
              activities={visibleDashboardStats?.recentActivity ?? []}
              emptyMessage={recentActivityEmptyMessage}
              onViewAll={() => setActiveTab("tokens")}
            />
          </section>
        )}

        {currentTab === "settings" && (
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
            <h2 className="text-lg font-bold text-slate-900">Configured Services</h2>
            <p className="mt-1 text-sm text-slate-500">
              Services currently provided by the queue API.
            </p>
            {visibleServices.length === 0 ? (
              <p className="mt-5 text-sm text-slate-500">
                {isAdminLoggedIn ? "No services available." : "Admin access is required to view configured services."}
              </p>
            ) : (
              <ul className="mt-5 divide-y divide-slate-100">
                {visibleServices.map((service) => (
                  <li key={service.id} className="py-3 text-sm font-semibold text-[#1E2631]">
                    {service.name}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        </div>
      </main>
    </div>
  );
}

function StatCard({ label, value, description }: {
  label: string;
  value: number | string;
  description?: string;
}) {
  return (
    <div className="rounded-2xl border border-[#CBD5E1] border-t-2 border-t-[#1E2631] bg-white p-5">
      <p className="text-xs font-semibold text-slate-600">{label}</p>
      <p className="mt-1 text-3xl font-extrabold text-[#1E2631]">{value}</p>
      {description && <p className="mt-2 text-xs font-medium text-slate-500">{description}</p>}
    </div>
  );
}

function HourlyChart({
  values,
  className = "",
  emptyMessage,
}: {
  values: number[] | null;
  className?: string;
  emptyMessage: string;
}) {
  const currentHour = new Date().getHours();
  const displayedHours = values && currentHour >= 9
    ? Array.from({ length: currentHour - 8 }, (_, index) => index + 9)
    : [];
  const displayedCounts = values
    ? displayedHours.map((hour) => values[hour] ?? 0)
    : [];
  const maxTokens = Math.max(...displayedCounts, 1);

  return (
    <section
      className={`rounded-2xl border border-[#CBD5E1] bg-white p-5 ${className}`}
      aria-label="Tokens per hour chart"
    >
      <h2 className="text-sm font-bold text-[#1E2631]">Tokens per Hour (Today)</h2>
      {values === null ? (
        <p className="mt-4 text-sm text-slate-500">{emptyMessage}</p>
      ) : displayedHours.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">Hourly counts will appear from 9:00 AM.</p>
      ) : (
        <div className="mt-4 flex h-36 items-end gap-2 overflow-x-auto border-b border-slate-200 px-1">
          {displayedHours.map((hour, index) => {
            const count = displayedCounts[index];
            return (
              <div
                key={hour}
                className="flex h-full min-w-9 flex-1 flex-col items-center justify-end gap-1"
                title={`${hour}:00${hour === currentHour ? "+" : ""} — ${count} tokens`}
              >
                <span className="text-[10px] font-semibold text-slate-600">{count}</span>
                <div
                  className={`w-full rounded-t-sm ${count > 0 ? "bg-[#1E2631]" : "bg-slate-100"}`}
                  style={{
                    height: count > 0 ? `${Math.max((count / maxTokens) * 100, 6)}%` : "2px",
                  }}
                  aria-hidden="true"
                />
                <span className="h-4 whitespace-nowrap text-[9px] text-slate-500">
                  {hour}:00{hour === currentHour ? "+" : ""}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function RecentActivityTable({
  activities,
  emptyMessage,
  onViewAll,
}: {
  activities: ActivityRow[];
  emptyMessage: string;
  onViewAll: () => void;
}) {
  return (
    <section className="overflow-x-auto rounded-2xl border border-[#CBD5E1] bg-white">
      <header className="flex items-center justify-between gap-3 px-5 pt-5">
        <h2 className="text-sm font-bold text-[#1E2631]">Recent Queue Activity</h2>
        <button
          type="button"
          onClick={onViewAll}
          className="shrink-0 text-xs font-bold text-[#1E2631] underline-offset-2 hover:underline"
        >
          View all
        </button>
      </header>
      <table className="mt-3 w-full min-w-[880px] text-left text-sm">
        <thead className="bg-[#F8FAFC] text-[#1E2631]">
          <tr>
            <th className="px-4 py-3">Time</th>
            <th className="px-4 py-3">Token</th>
            <th className="px-4 py-3">Visitor</th>
            <th className="px-4 py-3">Activity</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Counter</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {activities.length === 0 ? (
            <tr>
              <td className="px-4 py-6 text-center text-slate-500" colSpan={6}>
                {emptyMessage}
              </td>
            </tr>
          ) : activities.map((activity) => (
            <tr key={activity.id}>
              <td className="px-4 py-3 whitespace-nowrap">
                {formatActivityTime(activity.occurredAt)}
              </td>
              <td className="px-4 py-3 font-extrabold text-[#1E2631]">
                {formatTokenNumber(activity.tokenNumber)}
              </td>
              <td className="px-4 py-3">{activity.visitorName}</td>
              <td className="px-4 py-3 whitespace-nowrap">{activity.activity}</td>
              <td className="px-4 py-3">
                <span className={`token-status-pill status-${activity.status}`}>
                  {activity.status.toUpperCase()}
                </span>
              </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  {["serving", "completed", "skipped"].includes(activity.status)
                    ? "Counter 1"
                    : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function formatActivityTime(value: string) {
  const timestamp = new Date(value.replace(" ", "T"));
  return Number.isNaN(timestamp.getTime())
    ? value
    : timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatTimestamp(value?: string) {
  if (!value) return "—";
  const timestamp = new Date(value.replace(" ", "T"));
  return Number.isNaN(timestamp.getTime())
    ? value
    : timestamp.toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

function formatRegisteredDateTime(value?: string) {
  if (!value) return "—";
  const timestamp = new Date(value.replace(" ", "T"));
  return Number.isNaN(timestamp.getTime())
    ? value
    : timestamp.toLocaleString([], {
        year: "numeric",
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
}

function createDefaultTokenManagementFilters(): TokenManagementFilters {
  const today = formatDateInputValue(new Date());
  return {
    fromDate: today,
    toDate: today,
    fromTime: "06:00",
    toTime: "22:00",
    status: "all",
    search: "",
  };
}

function formatDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatClockTime(value?: string) {
  if (!value) return "—";
  const timestamp = new Date(value.replace(" ", "T"));
  return Number.isNaN(timestamp.getTime())
    ? value
    : timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function isTokenManagementStatus(value: string): value is TokenManagementFilters["status"] {
  return ["all", "waiting", "serving", "completed", "skipped"].includes(value);
}

function downloadTokensCsv(tokens: QueueToken[]) {
  const rows = [
    ["Token", "Visitor Name", "Mobile", "Registered", "Status", "Start Time", "End Time"],
    ...tokens.map((token) => [
      formatTokenNumber(token.tokenNumber),
      token.visitorName,
      token.phone,
      formatRegisteredDateTime(token.createdAt),
      token.status === "closed" ? "SKIPPED" : token.status.toUpperCase(),
      formatClockTime(token.calledAt),
      formatClockTime(token.completedAt ?? token.skippedAt),
    ]),
  ];
  const csv = rows
    .map((row) => row.map((field) => `"${field.replaceAll('"', '""')}"`).join(","))
    .join("\r\n");
  const file = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const fileUrl = URL.createObjectURL(file);
  const downloadLink = document.createElement("a");
  downloadLink.href = fileUrl;
  downloadLink.download = `queueless-tokens-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(downloadLink);
  downloadLink.click();
  downloadLink.remove();
  window.setTimeout(() => URL.revokeObjectURL(fileUrl), 0);
}

function formatElapsedMinutesSeconds(milliseconds: number) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function TokenDetail({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid min-w-0 grid-cols-[1fr_auto] items-center gap-3">
      <dt className="text-xs font-semibold text-slate-300">{label}</dt>
      <dd className="mt-0 truncate text-right font-bold text-white">{value}</dd>
    </div>
  );
}
