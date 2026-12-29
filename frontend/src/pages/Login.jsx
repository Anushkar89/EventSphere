import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Eye,
  EyeOff,
  Info,
  Lock,
  Mail,
  QrCode,
  ShieldCheck,
  Sparkles,
  Ticket,
} from "lucide-react";
import { useAuth } from "../context/useAuth";
import { getAuthErrorMessage } from "../services/authService";
import "./Login.css";

function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState("");
  const [notice, setNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validate = () => {
    const nextErrors = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      nextErrors.email = "Please enter your email address.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = "Please enter a valid email address.";
    }

    if (!password) {
      nextErrors.password = "Please enter your password.";
    }

    return nextErrors;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setNotice("");
    setApiError("");

    const validationErrors = validate();
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      const fromLocation = location.state?.from;
      const fromPath =
        fromLocation &&
        typeof fromLocation.pathname === "string" &&
        fromLocation.pathname.startsWith("/") &&
        !fromLocation.pathname.startsWith("//")
          ? `${fromLocation.pathname}${fromLocation.search || ""}${fromLocation.hash || ""}`
          : "/dashboard";
      navigate(fromPath, { replace: true });
    } catch (error) {
      setApiError(
        getAuthErrorMessage(error, "Unable to sign in. Please try again.")
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = (event) => {
    event.preventDefault();
    setErrors({});
    setApiError("");
    setNotice(
      "Password recovery is not yet enabled. Please contact your system administrator if you need help accessing your account."
    );
  };

  return (
    <div className="login-page">
      <header className="login-topbar">
        <Link to="/" className="login-brand">
          <span className="login-brand-icon">
            <CalendarDays size={20} />
          </span>
          <span>
            Event<span className="login-brand-accent">Sphere</span>
          </span>
        </Link>

        <Link to="/" className="login-back-link" aria-label="Back to Home">
          <ArrowLeft size={16} />
          <span>Back to Home</span>
        </Link>
      </header>

      <main className="login-main">
        <section className="login-card" aria-labelledby="login-heading">
          <div className="login-aside">
            <div className="login-aside-top">
              <div className="login-eyebrow">
                <Sparkles size={14} />
                EVENTSPHERE ACCESS
              </div>
              <h2>
                Welcome back to <span>your events.</span>
              </h2>
              <p className="login-aside-description">
                Access your registrations, manage hosted events, verify attendee
                passes, and oversee platform activity from one place.
              </p>
            </div>

            <div className="login-highlights">
              <div className="login-highlight-item">
                <span className="login-highlight-icon">
                  <Ticket size={18} />
                </span>
                <div>
                  <strong>Digital Entry Passes</strong>
                  <span>View your event registrations and passes anytime.</span>
                </div>
              </div>
              <div className="login-highlight-item">
                <span className="login-highlight-icon">
                  <QrCode size={18} />
                </span>
                <div>
                  <strong>QR Check-in Ready</strong>
                  <span>Organised verification for event entry teams.</span>
                </div>
              </div>
              <div className="login-highlight-item">
                <span className="login-highlight-icon">
                  <ShieldCheck size={18} />
                </span>
                <div>
                  <strong>Role-Based Workspace</strong>
                  <span>Dedicated access for every EventSphere role.</span>
                </div>
              </div>
            </div>
          </div>

          <div className="login-form-panel">
            <div className="login-header">
              <div className="login-panel-brand">
                <span className="login-brand-icon">
                  <CalendarDays size={17} />
                </span>
                <span>
                  Event<span className="login-brand-accent">Sphere</span>
                </span>
              </div>
              <h1 id="login-heading">Sign in to your account</h1>
              <p>Enter your email address and password to continue.</p>
            </div>

            <form className="login-form" onSubmit={handleSubmit} noValidate>
              <div className="login-field">
                <label className="login-label" htmlFor="login-email">
                  Email address
                </label>
                <div className="login-input-wrapper">
                  <span className="login-input-icon" aria-hidden="true">
                    <Mail size={18} />
                  </span>
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      if (errors.email) {
                        setErrors((prev) => ({ ...prev, email: "" }));
                      }
                    }}
                    className={`login-input${errors.email ? " login-input-error" : ""}`}
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? "login-email-error" : undefined}
                    required
                  />
                </div>
                {errors.email && (
                  <span id="login-email-error" className="login-error-text" role="alert">
                    {errors.email}
                  </span>
                )}
              </div>

              <div className="login-field">
                <label className="login-label" htmlFor="login-password">
                  Password
                </label>
                <div className="login-input-wrapper">
                  <span className="login-input-icon" aria-hidden="true">
                    <Lock size={18} />
                  </span>
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (errors.password) {
                        setErrors((prev) => ({ ...prev, password: "" }));
                      }
                    }}
                    className={`login-input login-input-password${errors.password ? " login-input-error" : ""}`}
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? "login-password-error" : undefined}
                    required
                  />
                  <button
                    type="button"
                    className="login-password-toggle"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {errors.password && (
                  <span id="login-password-error" className="login-error-text" role="alert">
                    {errors.password}
                  </span>
                )}
              </div>

              <div className="login-options-row">
                <a
                  href="#forgot-password"
                  className="login-forgot-link"
                  onClick={handleForgotPassword}
                >
                  Forgot Password?
                </a>
              </div>

              {apiError && (
                <div className="login-api-error" role="alert">
                  <AlertCircle size={17} />
                  <span>{apiError}</span>
                </div>
              )}

              {notice && (
                <div className="login-notice" role="status">
                  <Info size={17} />
                  <span>{notice}</span>
                </div>
              )}

              <button
                type="submit"
                className="login-submit-btn"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Signing In..." : "Sign In"}
                <ArrowRight size={18} />
              </button>
            </form>

            <div className="login-divider">OR</div>

            <p className="login-register-link">
              Don&apos;t have an account?
              <Link to="/register" state={location.state}>
                Create an account
              </Link>
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}

export default Login;
