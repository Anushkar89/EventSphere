import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Ban,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  LogOut,
  MapPin,
  QrCode,
  Search,
  Settings,
  Sparkles,
  Ticket,
  X,
} from "lucide-react";
import EventCard from "../components/EventCard";
import NotificationBell from "../components/NotificationBell";
import ProfileSettingsPanel from "../components/ProfileSettingsPanel";
import QrPassModal from "../components/QrPassModal";
import { useAuth } from "../context/useAuth";
import {
  fetchRecommendedEvents,
  formatDateTime,
  resolvePosterUrl,
  STATUS_LABELS,
} from "../services/eventService";
import { PASS_STATUS_LABELS } from "../services/passService";
import {
  cancelRegistrationRequest,
  fetchMyRegistrations,
  getRegistrationErrorMessage,
  REGISTRATION_STATUS_LABELS,
} from "../services/registrationService";
import "./ParticipantDashboard.css";

function RegistrationPoster({ posterUrl, title, category }) {
  const [imageError, setImageError] = useState(false);
  const resolved = resolvePosterUrl(posterUrl);

  if (resolved && !imageError) {
    return (
      <img
        src={resolved}
        alt={title}
        className="registration-card-img"
        loading="lazy"
        onError={() => setImageError(true)}
      />
    );
  }

  return (
    <div className="registration-card-fallback">
      <CalendarDays size={36} strokeWidth={1.5} />
      <span>{category}</span>
    </div>
  );
}

function ParticipantDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [registrations, setRegistrations] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    upcoming: 0,
    completed: 0,
    cancelled: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [busyId, setBusyId] = useState("");
  const [pendingCancelId, setPendingCancelId] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [activePassTarget, setActivePassTarget] = useState(null);
  const [activeTab, setActiveTab] = useState("registrations");
  const [recommended, setRecommended] = useState([]);
  const [recLoading, setRecLoading] = useState(false);
  const [reloadCounter, setReloadCounter] = useState(0);

  useEffect(() => {
    if (activeTab !== "recommended") {
      return;
    }
    let active = true;
    const loadRecs = async () => {
      setRecLoading(true);
      try {
        const list = await fetchRecommendedEvents();
        if (active) setRecommended(list);
      } catch {
        if (active) setRecommended([]);
      } finally {
        if (active) setRecLoading(false);
      }
    };
    loadRecs();
    return () => {
      active = false;
    };
  }, [activeTab]);

  const handlePassReady = useCallback((loadedPass) => {
    setRegistrations((prev) =>
      prev.map((reg) =>
        reg.id === loadedPass.registrationId
          ? {
              ...reg,
              pass: {
                id: loadedPass.id,
                passCode: loadedPass.passCode,
                status: loadedPass.status,
                issuedAt: loadedPass.issuedAt,
                revokedAt: loadedPass.revokedAt,
              },
            }
          : reg
      )
    );
  }, []);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setIsLoading(true);
      setLoadError("");
      try {
        const data = await fetchMyRegistrations();
        if (active) {
          setSummary(data.summary);
          setRegistrations(data.registrations);
        }
      } catch (error) {
        if (active) {
          setLoadError(
            getRegistrationErrorMessage(
              error,
              "Unable to load your registrations right now."
            )
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [reloadCounter]);

  const filteredRegistrations = useMemo(() => {
    const query = search.trim().toLowerCase();
    return registrations.filter((reg) => {
      if (statusFilter && reg.status !== statusFilter) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        reg.id.toLowerCase().includes(query) ||
        reg.event.title.toLowerCase().includes(query) ||
        reg.event.venue.toLowerCase().includes(query) ||
        (reg.event.location || "").toLowerCase().includes(query) ||
        reg.event.category.toLowerCase().includes(query)
      );
    });
  }, [registrations, search, statusFilter]);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const handleCancelRegistration = async (registrationId) => {
    setBusyId(registrationId);
    setPendingCancelId("");
    setFeedback(null);
    try {
      const result = await cancelRegistrationRequest(registrationId);
      setFeedback({
        type: "success",
        message: result.message || "Registration cancelled successfully.",
      });
      setReloadCounter((prev) => prev + 1);
    } catch (error) {
      setFeedback({
        type: "error",
        message: getRegistrationErrorMessage(
          error,
          "Unable to cancel this registration."
        ),
      });
    } finally {
      setBusyId("");
    }
  };

  const handleCopyId = async (registrationId) => {
    try {
      await navigator.clipboard.writeText(registrationId);
      setCopiedId(registrationId);
      window.setTimeout(() => {
        setCopiedId((current) => (current === registrationId ? "" : current));
      }, 1800);
    } catch {
      return;
    }
  };

  return (
    <div className="participant-page">
      <header className="participant-topbar">
        <Link to="/" className="participant-brand">
          <span className="participant-brand-icon">
            <CalendarDays size={19} />
          </span>
          <span>
            Event<span className="participant-brand-accent">Sphere</span>
          </span>
        </Link>

        <nav className="participant-nav">
          <Link to="/" className="participant-nav-link">
            Explore Events
          </Link>
          <Link to="/dashboard" className="participant-nav-link">
            Account
          </Link>
          <NotificationBell />
          <button
            type="button"
            className="participant-logout-btn"
            onClick={handleLogout}
          >
            <LogOut size={15} />
            Sign Out
          </button>
        </nav>
      </header>

      <main className="participant-main">
        <section className="participant-header">
          <div>
            <span className="participant-eyebrow">PARTICIPANT DASHBOARD</span>
            <h1>My registrations</h1>
            <p>
              Welcome back, {user?.fullName}. Track your registered events,
              statuses, and seat details in real time.
            </p>
          </div>
          <Link to="/#explore" className="participant-primary-link">
            Explore Events
            <ArrowRight size={16} />
          </Link>
        </section>

        <section
          className="participant-stats-grid"
          aria-label="Registration summary"
        >
          <div className="participant-stat-card">
            <span className="participant-stat-label">Total Registrations</span>
            <span className="participant-stat-value">{summary.total}</span>
          </div>
          <div className="participant-stat-card">
            <span className="participant-stat-label">Upcoming Events</span>
            <span className="participant-stat-value">{summary.upcoming}</span>
          </div>
          <div className="participant-stat-card">
            <span className="participant-stat-label">Completed Events</span>
            <span className="participant-stat-value">{summary.completed}</span>
          </div>
          <div className="participant-stat-card">
            <span className="participant-stat-label">
              Cancelled Registrations
            </span>
            <span className="participant-stat-value">{summary.cancelled}</span>
          </div>
        </section>

        {feedback && (
          <div
            className={`participant-banner participant-banner-${feedback.type}`}
            role={feedback.type === "error" ? "alert" : "status"}
          >
            <div className="participant-banner-content">
              {feedback.type === "error" ? (
                <AlertCircle size={18} />
              ) : (
                <CheckCircle2 size={18} />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              className="participant-banner-close"
              aria-label="Dismiss message"
              onClick={() => setFeedback(null)}
            >
              <X size={16} />
            </button>
          </div>
        )}

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "22px" }}>
          <button
            type="button"
            className={activeTab === "registrations" ? "participant-primary-link" : "registration-keep-btn"}
            style={{ padding: "10px 16px" }}
            onClick={() => setActiveTab("registrations")}
          >
            <Ticket size={15} />
            My Registrations
          </button>
          <button
            type="button"
            className={activeTab === "recommended" ? "participant-primary-link" : "registration-keep-btn"}
            style={{ padding: "10px 16px", display: "inline-flex", alignItems: "center", gap: "6px" }}
            onClick={() => setActiveTab("recommended")}
          >
            <Sparkles size={15} />
            Recommended Events
          </button>
          <button
            type="button"
            className={activeTab === "profile" ? "participant-primary-link" : "registration-keep-btn"}
            style={{ padding: "10px 16px", display: "inline-flex", alignItems: "center", gap: "6px" }}
            onClick={() => setActiveTab("profile")}
          >
            <Settings size={15} />
            Profile & Password
          </button>
        </div>

        {activeTab === "profile" && (
          <div style={{ marginTop: "22px" }}>
            <ProfileSettingsPanel />
          </div>
        )}

        {activeTab === "recommended" && (
          <div style={{ marginTop: "22px" }}>
            {recLoading ? (
              <div className="participant-empty">Loading recommendations...</div>
            ) : recommended.length === 0 ? (
              <div className="participant-empty">
                <h2>No upcoming recommendations yet</h2>
                <p>Published upcoming events you have not registered for will appear here.</p>
              </div>
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))",
                  gap: "18px",
                }}
              >
                {recommended.map((ev) => (
                  <EventCard key={ev.id} event={ev} />
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "registrations" && (
          <>
        <div className="participant-filters">
          <div className="participant-search-box">
            <Search size={17} />
            <input
              type="text"
              className="participant-input"
              placeholder="Search by event title, venue, location, or registration ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="participant-select"
            aria-label="Filter registrations by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="WAITLISTED">Waitlisted</option>
          </select>
        </div>

        {isLoading && (
          <div className="participant-empty">
            <p>Loading your registrations...</p>
          </div>
        )}

        {!isLoading && loadError && (
          <div className="participant-empty" role="alert">
            <AlertCircle size={32} color="#b44332" />
            <h2>Could not load registrations</h2>
            <p>{loadError}</p>
            <button
              type="button"
              className="participant-primary-link"
              onClick={() => setReloadCounter((prev) => prev + 1)}
            >
              Try Again
            </button>
          </div>
        )}

        {!isLoading && !loadError && filteredRegistrations.length === 0 && (
          <div className="participant-empty">
            <div className="participant-empty-icon">
              <Ticket size={28} />
            </div>
            <h2>
              {registrations.length === 0
                ? "No registrations yet"
                : "No matching registrations"}
            </h2>
            <p>
              {registrations.length === 0
                ? "Browse published events and register to see them listed here."
                : "Try clearing your search or changing the status filter."}
            </p>
            {registrations.length === 0 && (
              <Link to="/#explore" className="participant-primary-link">
                Browse Events
                <ArrowRight size={16} />
              </Link>
            )}
          </div>
        )}

        {!isLoading && !loadError && filteredRegistrations.length > 0 && (
          <div className="participant-list">
            {filteredRegistrations.map((reg) => {
              const isBusy = busyId === reg.id;
              const isPendingCancel = pendingCancelId === reg.id;
              const statusClass = `reg-status-badge reg-status-${reg.status.toLowerCase()}`;
              const canViewPass =
                reg.status === "CONFIRMED" &&
                reg.event.status !== "CANCELLED" &&
                reg.pass?.status !== "REVOKED";

              return (
                <article key={reg.id} className="registration-card">
                  <div className="registration-card-media">
                    <RegistrationPoster
                      posterUrl={reg.event.posterUrl}
                      title={reg.event.title}
                      category={reg.event.category}
                    />
                  </div>

                  <div className="registration-card-body">
                    <div className="registration-card-top">
                      <div>
                        <div className="registration-badges">
                          <span className={statusClass}>
                            {REGISTRATION_STATUS_LABELS[reg.status] ||
                              reg.status}
                            {reg.status === "WAITLISTED" && reg.waitlistPosition
                              ? ` #${reg.waitlistPosition}`
                              : ""}
                          </span>
                          <span className="registration-event-status">
                            Event:{" "}
                            {STATUS_LABELS[reg.event.status] ||
                              reg.event.status}
                          </span>
                          {reg.pass && (
                            <span
                              className={`pass-card-badge pass-card-badge-${reg.pass.status.toLowerCase()}`}
                            >
                              Pass:{" "}
                              {PASS_STATUS_LABELS[reg.pass.status] ||
                                reg.pass.status}
                            </span>
                          )}
                        </div>
                        <h2 className="registration-card-title">
                          {reg.event.title}
                        </h2>
                      </div>
                    </div>

                    <div className="registration-meta-grid">
                      <div className="registration-meta-item">
                        <CalendarDays size={16} />
                        <span>{formatDateTime(reg.event.startTime)}</span>
                      </div>
                      <div className="registration-meta-item">
                        <MapPin size={16} />
                        <span>
                          {reg.event.venue}
                          {reg.event.location ? ` · ${reg.event.location}` : ""}
                        </span>
                      </div>
                      <div className="registration-meta-item">
                        <Clock size={16} />
                        <span>
                          Registered on {formatDateTime(reg.registeredAt)}
                        </span>
                      </div>
                      <div className="registration-meta-item">
                        <Ticket size={16} />
                        <span>
                          {reg.event.registeredCount} / {reg.event.capacity}{" "}
                          confirmed ({reg.event.availableSeats} available)
                        </span>
                      </div>
                    </div>

                    <div className="registration-id-row">
                      <span>Registration ID:</span>
                      <span className="registration-id-code">{reg.id}</span>
                      <button
                        type="button"
                        className="registration-copy-btn"
                        onClick={() => handleCopyId(reg.id)}
                      >
                        {copiedId === reg.id ? (
                          <>
                            <Check size={13} />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy size={13} />
                            Copy
                          </>
                        )}
                      </button>
                    </div>

                    {isPendingCancel && (
                      <div className="registration-confirm-box">
                        <span>
                          Cancel your registration for this event? Your seat
                          will be released and you cannot re-register later.
                        </span>
                        <div className="registration-confirm-actions">
                          <button
                            type="button"
                            className="registration-cancel-btn"
                            disabled={isBusy}
                            onClick={() => handleCancelRegistration(reg.id)}
                          >
                            Confirm Cancel
                          </button>
                          <button
                            type="button"
                            className="registration-keep-btn"
                            disabled={isBusy}
                            onClick={() => setPendingCancelId("")}
                          >
                            Keep Registration
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="registration-card-footer">
                      <div className="registration-footer-links">
                        <Link
                          to={`/events/${reg.event.id}`}
                          className="registration-details-link"
                        >
                          View Event Details
                          <ArrowRight size={15} />
                        </Link>
                        {canViewPass && (
                          <button
                            type="button"
                            className="registration-qr-btn"
                            disabled={isBusy}
                            onClick={() =>
                              setActivePassTarget({
                                registrationId: reg.id,
                                existingPassId: reg.pass?.id || null,
                              })
                            }
                          >
                            <QrCode size={15} />
                            View QR Pass
                          </button>
                        )}
                      </div>

                      {reg.canCancel && !isPendingCancel && (
                        <button
                          type="button"
                          className="registration-cancel-btn"
                          disabled={isBusy}
                          onClick={() => setPendingCancelId(reg.id)}
                        >
                          <Ban size={14} />
                          Cancel Registration
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
          </>
        )}
      </main>

      {activePassTarget && (
        <QrPassModal
          registrationId={activePassTarget.registrationId}
          existingPassId={activePassTarget.existingPassId}
          onClose={() => setActivePassTarget(null)}
          onPassReady={handlePassReady}
        />
      )}
    </div>
  );
}

export default ParticipantDashboard;
