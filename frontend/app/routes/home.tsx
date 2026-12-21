import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueue } from "../context/QueueContext";
import type { QueueToken } from "../types/queue";
import { formatTokenNumber } from "../utils/formatTokenNumber";

export function meta() {
  return [
    { title: "Queueless | Queue Management" },
    { name: "description", content: "Register for a token or check your queue status" },
  ];
}

function statusLabel(status: QueueToken["status"]): string {
  if (status === "closed") return "Skipped";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function formatRegisteredAt(value: string): string {
  if (!value) return "—";
  const date = new Date(value.includes("T") ? value : value.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
    .format(date)
    .replace(/\b(am|pm)\b/, (period) => period.toUpperCase());
}

function formatIndianMobile(value: string): string {
  const digits = value.replace(/\D/g, "");
  const nationalNumber =
    digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  return `+91 ${nationalNumber}`;
}

type ActiveHomeSection = "register" | "status" | "admin";

export default function Home() {
  const {
    registerVisitor,
    services,
    checkTokenStatus,
    cancelWaitingToken,
    refreshPublicQueue,
    refreshAdminQueue,
    tokens,
    queueStatus,
    isLoading,
    isAdminLoggedIn,
    apiError,
    clearApiError,
    callNextToken,
    updateTokenStatus,
    loginAdmin,
    logoutAdmin,
  } = useQueue();
  const [visitorName, setVisitorName] = useState("");
  const [phone, setPhone] = useState("");
  const [confirmedToken, setConfirmedToken] = useState<QueueToken | null>(null);
  const [activeSection, setActiveSection] = useState<ActiveHomeSection>("register");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [tokenLookup, setTokenLookup] = useState("");
  const [statusError, setStatusError] = useState("");
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [isRefreshingToken, setIsRefreshingToken] = useState(false);
  const [isCancellingToken, setIsCancellingToken] = useState(false);
  const [confirmationError, setConfirmationError] = useState("");
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [adminAction, setAdminAction] = useState("");
  const [adminActionError, setAdminActionError] = useState("");
  const [isRefreshingAdminQueue, setIsRefreshingAdminQueue] = useState(false);
  const refreshLock = useRef(false);
  const errorPresentation = (message: string, extraClassName = "") => {
    const connectionError = message.startsWith("Could not connect to the PHP API");
    return {
      className: [
        "visitor-error",
        connectionError ? "visitor-connection-notice" : "",
        extraClassName,
      ].filter(Boolean).join(" "),
      role: connectionError ? "status" as const : "alert" as const,
    };
  };

  useEffect(() => {
    if (isAdminLoggedIn) return;
    const intervalId = window.setInterval(() => {
      void refreshPublicQueue();
    }, 15_000);
    return () => window.clearInterval(intervalId);
  }, [isAdminLoggedIn, refreshPublicQueue]);

  useEffect(() => {
    if (!isAdminLoggedIn) return;
    void refreshAdminQueue();
    const intervalId = window.setInterval(() => {
      void refreshAdminQueue();
    }, 15_000);
    return () => window.clearInterval(intervalId);
  }, [isAdminLoggedIn, refreshAdminQueue]);

  const refreshConfirmedStatus = async (tokenId: string) => {
    if (refreshLock.current) return;
    refreshLock.current = true;
    setIsRefreshingToken(true);
    setConfirmationError("");
    try {
      const refreshedToken = await checkTokenStatus(tokenId);
      setConfirmedToken(refreshedToken);
      await refreshPublicQueue();
    } catch (error) {
      setConfirmationError(
        error instanceof Error ? error.message : "Unable to refresh token status.",
      );
    } finally {
      refreshLock.current = false;
      setIsRefreshingToken(false);
    }
  };

  useEffect(() => {
    if (!confirmedToken) return;
    const tokenId = confirmedToken.id;
    const intervalId = window.setInterval(() => {
      void refreshConfirmedStatus(tokenId);
    }, 30_000);
    return () => window.clearInterval(intervalId);
  }, [confirmedToken?.id]);

  const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (phone.length !== 10) {
      setFormError("Enter a 10-digit mobile number.");
      return;
    }

    const service = services[0];
    if (!service) {
      setFormError(apiError || "No active service is available for registration.");
      return;
    }

    setIsSubmitting(true);
    setFormError("");
    try {
      const created = await registerVisitor({
        visitorName: visitorName.trim(),
        phone: formatIndianMobile(phone),
        serviceId: service.id,
      });
      setConfirmedToken(created);
      setVisitorName("");
      setPhone("");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Unable to register visitor.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReturnHome = () => {
    setConfirmedToken(null);
    setActiveSection("register");
    setVisitorName("");
    setPhone("");
    setTokenLookup("");
    setFormError("");
    setStatusError("");
    setConfirmationError("");
  };

  const handleStatusCheck = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setActiveSection("status");
    setIsCheckingStatus(true);
    setStatusError("");
    try {
      let identifier = tokenLookup.trim();
      if (/^\d{1,3}$/.test(identifier)) {
        const shortNumber = identifier.padStart(3, "0");
        const matches = tokens.filter(
          (token) => formatTokenNumber(token.tokenNumber) === shortNumber,
        );
        if (matches.length !== 1) {
          setStatusError(
            matches.length === 0
              ? "No active token matches that number. Use your phone number or full token number."
              : "Multiple active tokens match that number. Use your phone number.",
          );
          return;
        }
        identifier = matches[0].tokenNumber;
      }

      const token = await checkTokenStatus(identifier);
      setConfirmedToken(token);
    } catch (error) {
      setStatusError(error instanceof Error ? error.message : "Unable to check token status.");
    } finally {
      setIsCheckingStatus(false);
    }
  };

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsLoggingIn(true);
    setLoginError("");
    clearApiError();
    try {
      const loggedIn = await loginAdmin(userId.trim(), password);
      if (loggedIn) {
        setUserId("");
        setPassword("");
        setShowPassword(false);
      } else {
        setLoginError("Unable to log in. Check your User ID and Password.");
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleCallNext = async () => {
    setAdminAction("next");
    setAdminActionError("");
    clearApiError();
    try {
      if (!(await callNextToken())) {
        setAdminActionError("Unable to call the next token.");
        return;
      }
      await refreshAdminQueue();
    } finally {
      setAdminAction("");
    }
  };

  const handleCompleteToken = async (tokenId: string) => {
    setAdminAction(tokenId);
    setAdminActionError("");
    clearApiError();
    try {
      if (!(await updateTokenStatus(tokenId, "completed"))) {
        setAdminActionError("Unable to complete this token.");
        return;
      }
      await refreshAdminQueue();
    } finally {
      setAdminAction("");
    }
  };

  const handleCancelWaitingToken = async (token: QueueToken) => {
    if (!window.confirm(`Cancel token ${formatTokenNumber(token.tokenNumber)}?`)) return;
    setAdminAction(token.id);
    setAdminActionError("");
    clearApiError();
    try {
      await cancelWaitingToken(token.id, token.phone);
      await refreshAdminQueue();
    } catch (error) {
      setAdminActionError(
        error instanceof Error ? error.message : "Unable to cancel this token.",
      );
    } finally {
      setAdminAction("");
    }
  };

  const handleAdminRefresh = async () => {
    setIsRefreshingAdminQueue(true);
    clearApiError();
    try {
      await refreshAdminQueue();
    } finally {
      setIsRefreshingAdminQueue(false);
    }
  };

  const handleLogout = async () => {
    setAdminActionError("");
    clearApiError();
    setAdminAction("logout");
    try {
      const loggedOut = await logoutAdmin();
      if (loggedOut) {
        setConfirmedToken(null);
        setVisitorName("");
        setPhone("");
        setTokenLookup("");
        setUserId("");
        setPassword("");
        setShowPassword(false);
        setActiveSection("register");
        setLoginError("");
      }
    } finally {
      setAdminAction("");
    }
  };

  const handleCancelToken = async () => {
    if (!confirmedToken || confirmedToken.status !== "waiting") return;
    if (!window.confirm(`Cancel token ${formatTokenNumber(confirmedToken.tokenNumber)}?`)) return;

    setIsCancellingToken(true);
    setConfirmationError("");
    try {
      const cancelledToken = await cancelWaitingToken(
        confirmedToken.id,
        confirmedToken.phone,
      );
      setConfirmedToken(cancelledToken);
    } catch (error) {
      setConfirmationError(
        error instanceof Error ? error.message : "Unable to cancel token.",
      );
    } finally {
      setIsCancellingToken(false);
    }
  };

  const nowServingToken = tokens.find((token) => token.status === "serving");
  const waitingTokens = tokens.filter((token) => token.status === "waiting");
  const servingTokens = tokens.filter((token) => token.status === "serving");
  const estimatedWait = confirmedToken?.estimatedWaitMinutes ?? 0;

  if (isAdminLoggedIn) {
    return (
      <div className="visitor-page">
        <main className="visitor-layout admin-home-layout">
          <section className="visitor-card admin-home-card">
            <header className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">Queue Management</h1>
                <p className="mt-1 text-sm text-slate-500">Live queue from MySQL</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-[#1E2631]"
                  disabled={isRefreshingAdminQueue}
                  onClick={() => void handleAdminRefresh()}
                >
                  {isRefreshingAdminQueue ? "Refreshing..." : "Refresh"}
                </button>
                <button
                  type="button"
                  className="rounded-lg bg-[#1E2631] px-4 py-2 text-sm font-bold text-white hover:bg-[#2E3846]"
                  disabled={adminAction === "logout"}
                  onClick={() => void handleLogout()}
                >
                  {adminAction === "logout" ? "Logging out..." : "Logout"}
                </button>
              </div>
            </header>

            {(apiError || adminActionError) && (
              <p {...errorPresentation(apiError || adminActionError, "mt-5")}>
                {apiError || adminActionError}
              </p>
            )}

            <section className="mt-6 rounded-xl border border-[#2E3846] bg-[#1E2631] p-4 text-white">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-bold text-white">Now Serving</h2>
                  {servingTokens.length ? (
                    servingTokens.map((token) => (
                      <p key={token.id} className="mt-1 text-sm font-bold text-white">
                        {formatTokenNumber(token.tokenNumber)} — {token.visitorName}
                      </p>
                    ))
                  ) : (
                    <p className="mt-1 text-sm text-slate-300">No token is being served.</p>
                  )}
                </div>
                <button
                  type="button"
                  className="rounded-lg bg-[#1E2631] px-5 py-3 text-sm font-bold text-white hover:bg-[#2E3846] disabled:opacity-60"
                  disabled={
                    waitingTokens.length === 0
                    || servingTokens.length > 0
                    || adminAction !== ""
                  }
                  onClick={() => void handleCallNext()}
                >
                  {adminAction === "next" ? "Calling..." : "Call Next Token"}
                </button>
              </div>
              {servingTokens.map((token) => (
                <button
                  key={token.id}
                  type="button"
                  className="mt-3 rounded-lg bg-[#1E2631] px-4 py-2 text-sm font-bold text-white hover:bg-[#2E3846] disabled:opacity-60"
                  disabled={adminAction !== ""}
                  onClick={() => void handleCompleteToken(token.id)}
                >
                  {adminAction === token.id
                    ? "Completing..."
                    : `Complete ${formatTokenNumber(token.tokenNumber)}`}
                </button>
              ))}
            </section>

            <section className="mt-6">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-900">Waiting Tokens</h2>
                <span className="rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1 text-sm font-bold text-[#1E2631]">
                  {waitingTokens.length}
                </span>
              </div>
              {waitingTokens.length === 0 ? (
                <p className="rounded-xl border border-slate-200 p-5 text-center text-sm text-slate-500">
                  No tokens are waiting.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#F8FAFC] text-[#1E2631]">
                      <tr>
                        <th className="px-4 py-3">Token</th>
                        <th className="px-4 py-3">Visitor</th>
                        <th className="px-4 py-3">Mobile</th>
                        <th className="px-4 py-3">Service</th>
                        <th className="px-4 py-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {waitingTokens.map((token) => (
                        <tr key={token.id}>
                          <td className="px-4 py-3 font-extrabold text-[#1E2631]">
                            {formatTokenNumber(token.tokenNumber)}
                          </td>
                          <td className="px-4 py-3">{token.visitorName}</td>
                          <td className="px-4 py-3">{token.phone || "—"}</td>
                          <td className="px-4 py-3">{token.purpose || "—"}</td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#1E2631] disabled:opacity-60"
                              disabled={adminAction !== ""}
                              onClick={() => void handleCancelWaitingToken(token)}
                            >
                              {adminAction === token.id ? "Cancelling..." : "Cancel"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="visitor-page">
      <main className="visitor-layout">
        <section className="visitor-card home-steps">
          {!confirmedToken ? (
            <>
              {activeSection === "register" && (
                <>
                  <section className="home-step" aria-labelledby="register-heading">
                    <div className="home-step-heading">
                      <div className="visitor-heading">
                        <h1 id="register-heading">Generate for a token</h1>
                      </div>
                    </div>

                    <form className="visitor-form" onSubmit={handleRegister}>
                      <label className="visitor-field">
                        <span>Visitor Name <b>*</b></span>
                        <input
                          type="text"
                          required
                          autoComplete="name"
                          value={visitorName}
                          onChange={(event) => {
                            setVisitorName(event.target.value);
                            setFormError("");
                          }}
                          placeholder="Enter your full name"
                        />
                      </label>

                      <label className="visitor-field">
                        <span>Mobile Number <b>*</b></span>
                        <span className="mobile-field">
                          <span className="mobile-country-code">+91</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            autoComplete="tel-national"
                            required
                            maxLength={10}
                            value={phone}
                            onChange={(event) => {
                              setPhone(event.target.value.replace(/\D/g, "").slice(0, 10));
                              setFormError("");
                            }}
                            placeholder="98765 43210"
                          />
                        </span>
                      </label>

                      {(formError || (apiError && services.length === 0 && !isLoading)) && (
                        <p {...errorPresentation(formError || apiError || "")}>
                          {formError || apiError}
                        </p>
                      )}

                      <button
                        type="submit"
                        className="generate-token-button"
                        disabled={isSubmitting || isLoading}
                      >
                        {isLoading
                          ? "Loading..."
                          : isSubmitting
                            ? "Generating token..."
                            : "Generate Token"}
                      </button>
                    </form>
                  </section>

                  <div className="home-view-switches">
                    <button
                      type="button"
                      className="home-view-switch"
                      onClick={() => {
                        setStatusError("");
                        setActiveSection("status");
                      }}
                    >
                      Already have a token? Check status
                    </button>
                  </div>
                </>
              )}

              {activeSection === "status" && (
                <>
                  <section className="home-step" aria-labelledby="status-heading">
                    <div className="home-step-heading">
                      <h1 id="status-heading">Check status</h1>
                    </div>
                    <section className="status-lookup">
                      <form onSubmit={handleStatusCheck}>
                        <label htmlFor="token-lookup">Token number or phone number</label>
                        <div className="status-lookup-row">
                          <input
                            id="token-lookup"
                            type="text"
                            value={tokenLookup}
                            onChange={(event) => {
                              setTokenLookup(event.target.value);
                              setStatusError("");
                            }}
                            required
                          />
                          <button type="submit" disabled={isCheckingStatus}>
                            {isCheckingStatus ? "Checking..." : "Check"}
                          </button>
                        </div>
                      </form>
                      {statusError && <p {...errorPresentation(statusError)}>{statusError}</p>}
                    </section>
                  </section>

                  <div className="queue-summary" aria-live="polite">
                    <strong>Currently waiting: {queueStatus.waitingCount}</strong>
                  </div>

                  <div className="home-view-switches">
                    <button
                      type="button"
                      className="home-view-switch"
                      onClick={() => setActiveSection("register")}
                    >
                      Register for a token
                    </button>
                  </div>
                </>
              )}

              {activeSection === "admin" && (
                <>
                  <section className="home-step home-login" aria-labelledby="admin-signin-heading">
                    <h2 id="admin-signin-heading">Admin Sign In</h2>
                    <form className="admin-signin-form" onSubmit={handleLogin}>
                      <label className="visitor-field">
                        <span>Email or Username</span>
                        <input
                          id="admin-identifier"
                          type="text"
                          autoComplete="username"
                          required
                          value={userId}
                          onChange={(event) => {
                            setUserId(event.target.value);
                            setLoginError("");
                            clearApiError();
                          }}
                        />
                      </label>
                      <div className="admin-password-field">
                        <div className="admin-password-label">
                          <label htmlFor="admin-password">Password</label>
                        </div>
                        <div className="admin-password-input">
                          <input
                            id="admin-password"
                            type={showPassword ? "text" : "password"}
                            autoComplete="current-password"
                            required
                            value={password}
                            onChange={(event) => {
                              setPassword(event.target.value);
                              setLoginError("");
                              clearApiError();
                            }}
                          />
                          <button
                            type="button"
                            aria-label={showPassword ? "Hide password" : "Show password"}
                            aria-pressed={showPassword}
                            onClick={() => setShowPassword((current) => !current)}
                          >
                            {showPassword ? (
                              <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M3 3l18 18" />
                                <path d="M10.6 10.6a2 2 0 002.8 2.8" />
                                <path d="M9.9 5.2A10.7 10.7 0 0112 5c5.5 0 9 7 9 7a15.7 15.7 0 01-3.1 3.8" />
                                <path d="M6.2 6.2C3.9 7.7 3 12 3 12s3.5 7 9 7a10.7 10.7 0 004.1-.8" />
                              </svg>
                            ) : (
                              <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M3 12s3.5-7 9-7 9 7 9 7-3.5 7-9 7-9-7-9-7z" />
                                <circle cx="12" cy="12" r="3" />
                              </svg>
                            )}
                          </button>
                        </div>
                      </div>
                      {(loginError || apiError) && (
                        <p {...errorPresentation(apiError || loginError, "admin-signin-error")}>
                          {apiError || loginError}
                        </p>
                      )}
                      <button
                        type="submit"
                        className="generate-token-button"
                        disabled={isLoading || isLoggingIn}
                      >
                        {isLoading
                          ? "Loading..."
                          : isLoggingIn
                            ? "Logging in..."
                            : "Login"}
                      </button>
                    </form>
                  </section>
                  <button
                    type="button"
                    className="home-view-switch"
                    onClick={() => setActiveSection("register")}
                  >
                    Register for a token
                  </button>
                </>
              )}
            </>
          ) : (
            <section className="home-step" aria-labelledby="confirmation-heading">
              <div className="home-step-heading">
                <h1 id="confirmation-heading">Your token is ready</h1>
              </div>

              <section className="token-confirmation" aria-live="polite">
                <div className="confirmation-token-card">
                  <span className="confirmation-token-caption">YOUR TOKEN NUMBER</span>
                  <strong className="confirmation-token-number">
                    {formatTokenNumber(confirmedToken.tokenNumber)}
                  </strong>
                  <span className={`confirmation-status-pill status-${confirmedToken.status}`}>
                    {statusLabel(confirmedToken.status)}
                  </span>
                  <p>Keep this number. You will be called when it is displayed.</p>
                </div>

                <dl className="confirmation-info">
                  <div><dt>Visitor Name</dt><dd>{confirmedToken.visitorName}</dd></div>
                  <div><dt>Mobile</dt><dd>{confirmedToken.phone || "—"}</dd></div>
                  <div>
                    <dt>Registered At</dt>
                    <dd>{formatRegisteredAt(confirmedToken.createdAt)}</dd>
                  </div>
                  <div>
                    <dt>Token Status</dt>
                    <dd>{statusLabel(confirmedToken.status)}</dd>
                  </div>
                </dl>

                <div className="confirmation-stats" aria-live="polite">
                  <div className="confirmation-stat">
                    <span>Now Serving</span>
                    <strong>
                      {servingTokens.length > 0
                        ? String(servingTokens.length).padStart(2, "0")
                        : "—"}
                    </strong>
                    {nowServingToken && (
                      <small className="confirmation-stat-detail">
                        Token {formatTokenNumber(nowServingToken.tokenNumber)}
                      </small>
                    )}
                  </div>
                  <div className="confirmation-stat">
                    <span>Waiting</span>
                    <strong>{queueStatus.waitingCount}</strong>
                  </div>
                  <div className="confirmation-stat">
                    <span>Est. Wait</span>
                    <strong>{estimatedWait} min</strong>
                  </div>
                </div>

                {confirmationError && (
                  <p {...errorPresentation(confirmationError)}>{confirmationError}</p>
                )}

                <button
                  type="button"
                  className="confirmation-cancel-button"
                  disabled={confirmedToken.status !== "waiting" || isCancellingToken}
                  onClick={() => void handleCancelToken()}
                >
                  {isCancellingToken ? "Cancelling..." : "Cancel Token"}
                </button>
                <p className="confirmation-auto-refresh">Auto-refreshes every 30 seconds</p>
                <button
                  type="button"
                  className="confirmation-register-another"
                  disabled={isRefreshingToken || isCancellingToken}
                  onClick={handleReturnHome}
                >
                  Home
                </button>
              </section>
            </section>
          )}
        </section>
      </main>
    </div>
  );
}
