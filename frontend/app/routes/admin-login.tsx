import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Navbar } from "../components/Navbar";
import { useQueue } from "../context/QueueContext";

export function meta() {
  return [{ title: "Admin Sign In | Queueless" }];
}

export default function AdminLogin() {
  const { loginAdmin, isAdminLoggedIn, isLoading, apiError, clearApiError } = useQueue();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [showPasswordHelp, setShowPasswordHelp] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isLoading && isAdminLoggedIn) {
      navigate("/admin/dashboard", { replace: true });
    }
  }, [isLoading, isAdminLoggedIn, navigate]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedUsername = username.trim();
    if (!normalizedUsername) {
      setError("Enter your email or username.");
      return;
    }

    setIsSubmitting(true);
    setError("");
    clearApiError();
    try {
      const success = await loginAdmin(normalizedUsername, password, rememberMe);
      if (success) navigate("/admin/dashboard", { replace: true });
      else setError("Invalid username or password.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="admin-login-page">
      <Navbar />
      <main className="admin-login-main">
        <div className="admin-login-card">
          <h1 className="admin-login-title">Admin Sign In</h1>

          <form onSubmit={handleLogin} className="admin-login-form">
            <div className="admin-login-field">
              <label htmlFor="admin-username">Email or Username</label>
              <input
                id="admin-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="admin@queueless.com"
                required
              />
            </div>

            <div className="admin-login-field">
              <label htmlFor="admin-password">Password</label>
              <div className="admin-login-password-wrap">
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="••••••••••"
                  required
                />
                <button
                  type="button"
                  className="admin-login-show"
                  aria-controls="admin-password"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    {showPassword ? (
                      <>
                        <path d="M3 3l18 18" />
                        <path d="M10.6 10.6a2 2 0 002.8 2.8" />
                        <path d="M9.9 5.2A10.7 10.7 0 0112 5c5.5 0 9 7 9 7a15.7 15.7 0 01-3.1 3.8M6.2 6.2C3.9 7.7 3 12 3 12s3.5 7 9 7a10.7 10.7 0 004.1-.8" />
                      </>
                    ) : (
                      <>
                        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                        <circle cx="12" cy="12" r="3" />
                      </>
                    )}
                  </svg>
                  <span>{showPassword ? "Hide" : "Show"}</span>
                </button>
              </div>
            </div>

            <div className="admin-login-options">
              <label className="admin-login-remember" htmlFor="admin-remember">
                <input
                  id="admin-remember"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(event) => setRememberMe(event.target.checked)}
                />
                <span>Remember me</span>
              </label>
              <button
                type="button"
                className="admin-login-forgot"
                aria-expanded={showPasswordHelp}
                onClick={() => setShowPasswordHelp((visible) => !visible)}
              >
                Forgot password?
              </button>
            </div>

            {showPasswordHelp && (
              <p className="admin-login-help" role="note">
                Password resets are managed by your system administrator.
              </p>
            )}

            {(error || apiError) && (
              <p role="alert" className="admin-login-error">
                {error || apiError}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="admin-login-submit"
            >
              {isSubmitting ? "Signing in..." : "Login"}
            </button>
          </form>
        </div>
      </main>
      <footer className="admin-login-footer">
        Authorised staff only &middot; Queueless v1.0
      </footer>
    </div>
  );
}
