import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Eye,
  EyeOff,
  Lock,
  Mail,
  QrCode,
  ShieldCheck,
  Sparkles,
  Ticket,
  User,
} from "lucide-react";
import { useAuth } from "../context/useAuth";
import { getAuthErrorMessage } from "../services/authService";
import "./Register.css";

const roles = [
  {
    value: "PARTICIPANT",
    label: "Participant",
    description: "Register and access passes",
    icon: Ticket,
  },
  {
    value: "ORGANIZER",
    label: "Event Organiser",
    description: "Host and manage events",
    icon: CalendarDays,
  },
  {
    value: "VOLUNTEER",
    label: "Check-in Volunteer",
    description: "Scan and verify entry",
    icon: QrCode,
  },
];

function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState("PARTICIPANT");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const clearFieldError = (field) => {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const validate = () => {
    const nextErrors = {};
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      nextErrors.fullName = "Please enter your full name.";
    } else if (trimmedName.length < 2) {
      nextErrors.fullName = "Full name must be at least 2 characters.";
    }

    if (!trimmedEmail) {
      nextErrors.email = "Please enter your email address.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = "Please enter a valid email address.";
    }

    if (!password) {
      nextErrors.password = "Please create a password.";
    } else if (password.length < 8) {
      nextErrors.password = "Password must be at least 8 characters.";
    }

    if (!confirmPassword) {
      nextErrors.confirmPassword = "Please confirm your password.";
    } else if (password !== confirmPassword) {
      nextErrors.confirmPassword = "Passwords do not match.";
    }

    if (!role) {
      nextErrors.role = "Please select an account role.";
    }

    if (!acceptedTerms) {
      nextErrors.acceptedTerms =
        "Please accept the Terms and Conditions to continue.";
    }

    return nextErrors;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setApiError("");

    const validationErrors = validate();
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      await register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        role,
      });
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
        getAuthErrorMessage(
          error,
          "Unable to create your account. Please try again."
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="register-page">
      <header className="register-topbar">
        <Link to="/" className="register-brand">
          <span className="register-brand-icon">
            <CalendarDays size={20} />
          </span>
          <span>
            Event<span className="register-brand-accent">Sphere</span>
          </span>
        </Link>

        <Link to="/" className="register-back-link" aria-label="Back to Home">
          <ArrowLeft size={16} />
          <span>Back to Home</span>
        </Link>
      </header>

      <main className="register-main">
        <section className="register-card" aria-labelledby="register-heading">
          <div className="register-aside">
            <div className="register-aside-top">
              <div className="register-eyebrow">
                <Sparkles size={14} />
                JOIN EVENTSPHERE
              </div>
              <h2>
                Start your next <span>event journey.</span>
              </h2>
              <p className="register-aside-description">
                Create an account tailored to how you participate in events,
                from discovering workshops to organising and verifying entry.
              </p>
            </div>

            <div className="register-benefits">
              <div className="register-benefit-item">
                <span className="register-benefit-icon">
                  <Ticket size={18} />
                </span>
                <div>
                  <strong>Participant</strong>
                  <span>Discover events, register easily, and receive passes.</span>
                </div>
              </div>
              <div className="register-benefit-item">
                <span className="register-benefit-icon">
                  <CalendarDays size={18} />
                </span>
                <div>
                  <strong>Event Organiser</strong>
                  <span>Publish events, manage attendees, and track turnout.</span>
                </div>
              </div>
              <div className="register-benefit-item">
                <span className="register-benefit-icon">
                  <ShieldCheck size={18} />
                </span>
                <div>
                  <strong>Check-in Volunteer</strong>
                  <span>Verify digital QR passes smoothly at the venue.</span>
                </div>
              </div>
            </div>
          </div>

          <div className="register-form-panel">
            <div className="register-header">
              <div className="register-panel-brand">
                <span className="register-brand-icon">
                  <CalendarDays size={17} />
                </span>
                <span>
                  Event<span className="register-brand-accent">Sphere</span>
                </span>
              </div>
              <h1 id="register-heading">Create your account</h1>
              <p>Fill in your details below to get started with EventSphere.</p>
            </div>

            <form className="register-form" onSubmit={handleSubmit} noValidate>
              <div className="register-grid-two">
                <div className="register-field">
                  <label className="register-label" htmlFor="register-name">
                    Full name
                  </label>
                  <div className="register-input-wrapper">
                    <span className="register-input-icon" aria-hidden="true">
                      <User size={18} />
                    </span>
                    <input
                      id="register-name"
                      name="fullName"
                      type="text"
                      autoComplete="name"
                      placeholder="Alex Johnson"
                      value={fullName}
                      onChange={(event) => {
                        setFullName(event.target.value);
                        clearFieldError("fullName");
                      }}
                      className={`register-input${errors.fullName ? " register-input-error" : ""}`}
                      aria-invalid={Boolean(errors.fullName)}
                      aria-describedby={
                        errors.fullName ? "register-name-error" : undefined
                      }
                      required
                    />
                  </div>
                  {errors.fullName && (
                    <span
                      id="register-name-error"
                      className="register-error-text"
                      role="alert"
                    >
                      {errors.fullName}
                    </span>
                  )}
                </div>

                <div className="register-field">
                  <label className="register-label" htmlFor="register-email">
                    Email address
                  </label>
                  <div className="register-input-wrapper">
                    <span className="register-input-icon" aria-hidden="true">
                      <Mail size={18} />
                    </span>
                    <input
                      id="register-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        clearFieldError("email");
                      }}
                      className={`register-input${errors.email ? " register-input-error" : ""}`}
                      aria-invalid={Boolean(errors.email)}
                      aria-describedby={
                        errors.email ? "register-email-error" : undefined
                      }
                      required
                    />
                  </div>
                  {errors.email && (
                    <span
                      id="register-email-error"
                      className="register-error-text"
                      role="alert"
                    >
                      {errors.email}
                    </span>
                  )}
                </div>
              </div>

              <div className="register-grid-two">
                <div className="register-field">
                  <label className="register-label" htmlFor="register-password">
                    Password
                  </label>
                  <div className="register-input-wrapper">
                    <span className="register-input-icon" aria-hidden="true">
                      <Lock size={18} />
                    </span>
                    <input
                      id="register-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="Minimum 8 characters"
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        clearFieldError("password");
                        if (errors.confirmPassword) {
                          clearFieldError("confirmPassword");
                        }
                      }}
                      className={`register-input register-input-password${errors.password ? " register-input-error" : ""}`}
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={
                        errors.password ? "register-password-error" : undefined
                      }
                      required
                    />
                    <button
                      type="button"
                      className="register-password-toggle"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      aria-pressed={showPassword}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  {errors.password && (
                    <span
                      id="register-password-error"
                      className="register-error-text"
                      role="alert"
                    >
                      {errors.password}
                    </span>
                  )}
                </div>

                <div className="register-field">
                  <label
                    className="register-label"
                    htmlFor="register-confirm-password"
                  >
                    Confirm password
                  </label>
                  <div className="register-input-wrapper">
                    <span className="register-input-icon" aria-hidden="true">
                      <Lock size={18} />
                    </span>
                    <input
                      id="register-confirm-password"
                      name="confirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="Re-enter password"
                      value={confirmPassword}
                      onChange={(event) => {
                        setConfirmPassword(event.target.value);
                        clearFieldError("confirmPassword");
                      }}
                      className={`register-input register-input-password${errors.confirmPassword ? " register-input-error" : ""}`}
                      aria-invalid={Boolean(errors.confirmPassword)}
                      aria-describedby={
                        errors.confirmPassword
                          ? "register-confirm-password-error"
                          : undefined
                      }
                      required
                    />
                    <button
                      type="button"
                      className="register-password-toggle"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword
                          ? "Hide confirm password"
                          : "Show confirm password"
                      }
                      aria-pressed={showConfirmPassword}
                    >
                      {showConfirmPassword ? (
                        <EyeOff size={18} />
                      ) : (
                        <Eye size={18} />
                      )}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <span
                      id="register-confirm-password-error"
                      className="register-error-text"
                      role="alert"
                    >
                      {errors.confirmPassword}
                    </span>
                  )}
                </div>
              </div>

              <fieldset
                className="register-fieldset"
                aria-invalid={Boolean(errors.role)}
                aria-describedby={errors.role ? "register-role-error" : undefined}
              >
                <legend className="register-label">Select your role</legend>
                <div className="register-role-grid">
                  {roles.map((option) => {
                    const Icon = option.icon;
                    const isSelected = role === option.value;
                    return (
                      <label
                        key={option.value}
                        className={`register-role-option${isSelected ? " selected" : ""}${errors.role ? " has-error" : ""}`}
                      >
                        <input
                          type="radio"
                          name="role"
                          value={option.value}
                          checked={isSelected}
                          onChange={(event) => {
                            setRole(event.target.value);
                            clearFieldError("role");
                          }}
                          className="register-role-radio"
                        />
                        <span className="register-role-icon" aria-hidden="true">
                          <Icon size={16} />
                        </span>
                        <span>
                          <span className="register-role-title" style={{ display: "block" }}>
                            {option.label}
                          </span>
                          <span className="register-role-desc" style={{ display: "block" }}>
                            {option.description}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
                {errors.role && (
                  <span
                    id="register-role-error"
                    className="register-error-text"
                    role="alert"
                  >
                    {errors.role}
                  </span>
                )}
              </fieldset>

              <div className="register-field">
                <label className="register-checkbox-row" htmlFor="register-terms">
                  <input
                    id="register-terms"
                    name="acceptedTerms"
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(event) => {
                      setAcceptedTerms(event.target.checked);
                      clearFieldError("acceptedTerms");
                    }}
                    className="register-checkbox"
                    aria-invalid={Boolean(errors.acceptedTerms)}
                    aria-describedby={
                      errors.acceptedTerms ? "register-terms-error" : undefined
                    }
                    required
                  />
                  <span>
                    I agree to the{" "}
                    <span className="register-terms-accent">
                      Terms and Conditions
                    </span>{" "}
                    for using EventSphere.
                  </span>
                </label>
                {errors.acceptedTerms && (
                  <span
                    id="register-terms-error"
                    className="register-error-text"
                    role="alert"
                  >
                    {errors.acceptedTerms}
                  </span>
                )}
              </div>

              {apiError && (
                <div className="register-api-error" role="alert">
                  <AlertCircle size={17} />
                  <span>{apiError}</span>
                </div>
              )}

              <button
                type="submit"
                className="register-submit-btn"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Creating Account..." : "Create Account"}
                <ArrowRight size={18} />
              </button>
            </form>

            <div className="register-divider">OR</div>

            <p className="register-login-link">
              Already have an account?
              <Link to="/login">Sign in</Link>
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}

export default Register;
