import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  CalendarDays,
  Hash,
  LogOut,
  MapPin,
  QrCode,
  RefreshCw,
  Settings,
  ShieldCheck,
} from "lucide-react";
import ManualVerification from "../components/ManualVerification";
import NotificationBell from "../components/NotificationBell";
import ProfileSettingsPanel from "../components/ProfileSettingsPanel";
import QrScanner from "../components/QrScanner";
import { useAuth } from "../context/useAuth";
import {
  CHECK_IN_METHOD_LABELS,
  fetchAssignedEvents,
  fetchRecentCheckIns,
  getAttendanceErrorMessage,
} from "../services/attendanceService";
import { formatDateTime, STATUS_LABELS } from "../services/eventService";
import "./VolunteerDashboard.css";

function VolunteerDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [isLoadingEvents, setIsLoadingEvents] = useState(true);
  const [eventsError, setEventsError] = useState("");
  const [activeMode, setActiveMode] = useState("qr");
  const [section, setSection] = useState("checkin");
  const [recentCheckIns, setRecentCheckIns] = useState([]);
  const [recentLoading, setRecentLoading] = useState(false);
  const [reloadCounter, setReloadCounter] = useState(0);
  const [recentCounter, setRecentCounter] = useState(0);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setIsLoadingEvents(true);
      setEventsError("");
      try {
        const list = await fetchAssignedEvents();
        if (active) {
          setEvents(list);
          setSelectedEventId((prev) =>
            prev && list.some((e) => e.id === prev) ? prev : list[0]?.id || ""
          );
        }
      } catch (error) {
        const message = await getAttendanceErrorMessage(
          error,
          "Unable to load your assigned events."
        );
        if (active) {
          setEventsError(message);
        }
      } finally {
        if (active) {
          setIsLoadingEvents(false);
        }
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [reloadCounter]);

  useEffect(() => {
    if (!selectedEventId) {
      return;
    }

    let active = true;

    const loadRecent = async () => {
      setRecentLoading(true);
      try {
        const list = await fetchRecentCheckIns(selectedEventId, 15);
        if (active) {
          setRecentCheckIns(list);
        }
      } catch {
        if (active) {
          setRecentCheckIns([]);
        }
      } finally {
        if (active) {
          setRecentLoading(false);
        }
      }
    };

    loadRecent();

    return () => {
      active = false;
    };
  }, [selectedEventId, recentCounter]);

  const handleCheckInSuccess = useCallback(() => {
    setReloadCounter((prev) => prev + 1);
    setRecentCounter((prev) => prev + 1);
  }, []);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const selectedEvent = events.find((e) => e.id === selectedEventId) || null;

  return (
    <div className="volunteer-page">
      <header className="volunteer-topbar">
        <Link to="/" className="volunteer-brand">
          <span className="volunteer-brand-icon">
            <CalendarDays size={19} />
          </span>
          <span>
            Event<span className="volunteer-brand-accent">Sphere</span>
          </span>
        </Link>

        <nav className="volunteer-nav">
          <Link to="/" className="volunteer-nav-link">
            Explore
          </Link>
          <Link to="/dashboard" className="volunteer-nav-link">
            Account
          </Link>
          <NotificationBell />
          <button
            type="button"
            className="volunteer-logout-btn"
            onClick={handleLogout}
          >
            <LogOut size={15} />
            Sign Out
          </button>
        </nav>
      </header>

      <main className="volunteer-main">
        <section className="volunteer-header">
          <span className="volunteer-eyebrow">CHECK-IN VOLUNTEER WORKSPACE</span>
          <h1>Attendance Check-in</h1>
          <p>
            Welcome, {user?.fullName}. Scan QR passes or verify registration IDs
            for events assigned to you.
          </p>
        </section>

        <div className="volunteer-tabs" style={{ marginTop: "20px" }}>
          <button
            type="button"
            className={`volunteer-tab${section === "checkin" ? " active" : ""}`}
            onClick={() => setSection("checkin")}
          >
            <QrCode size={15} />
            Check-in Workspace
          </button>
          <button
            type="button"
            className={`volunteer-tab${section === "profile" ? " active" : ""}`}
            onClick={() => setSection("profile")}
          >
            <Settings size={15} />
            Profile & Password
          </button>
          {section === "checkin" && (
            <button
              type="button"
              className="volunteer-refresh-btn"
              style={{ marginLeft: "auto" }}
              disabled={isLoadingEvents}
              onClick={() => {
                setReloadCounter((prev) => prev + 1);
                setRecentCounter((prev) => prev + 1);
              }}
            >
              <RefreshCw size={14} />
              Refresh Assigned Events
            </button>
          )}
        </div>

        {section === "profile" && (
          <div style={{ marginTop: "22px" }}>
            <ProfileSettingsPanel />
          </div>
        )}

        {section === "checkin" && isLoadingEvents && (
          <div className="volunteer-empty">
            <p>Loading your assigned events...</p>
          </div>
        )}

        {section === "checkin" && !isLoadingEvents && eventsError && (
          <div className="volunteer-empty" role="alert">
            <AlertCircle size={32} color="#b44332" />
            <h2>Could not load assigned events</h2>
            <p>{eventsError}</p>
            <button
              type="button"
              className="volunteer-primary-btn"
              onClick={() => setReloadCounter((prev) => prev + 1)}
            >
              Try Again
            </button>
          </div>
        )}

        {section === "checkin" && !isLoadingEvents && !eventsError && events.length === 0 && (
          <div className="volunteer-empty">
            <div className="volunteer-empty-icon">
              <ShieldCheck size={28} />
            </div>
            <h2>No events assigned yet</h2>
            <p>
              You currently have no assigned check-in events. Ask the event
              organiser or an administrator to assign your volunteer email
              address to an event.
            </p>
          </div>
        )}

        {section === "checkin" && !isLoadingEvents && !eventsError && events.length > 0 && (
          <>
            <section
              className="volunteer-events-grid"
              aria-label="Assigned events"
            >
              {events.map((evt) => {
                const isSelected = evt.id === selectedEventId;
                return (
                  <button
                    key={evt.id}
                    type="button"
                    className={`volunteer-event-card${isSelected ? " selected" : ""}`}
                    onClick={() => setSelectedEventId(evt.id)}
                  >
                    <h3>{evt.title}</h3>
                    <div className="volunteer-event-meta">
                      <div>
                        <CalendarDays size={14} />
                        <span>{formatDateTime(evt.startTime)}</span>
                      </div>
                      <div>
                        <MapPin size={14} />
                        <span>
                          {evt.venue}
                          {evt.location ? ` · ${evt.location}` : ""}
                        </span>
                      </div>
                    </div>
                    <div className="volunteer-progress-wrap">
                      <div className="volunteer-progress-labels">
                        <span>
                          {evt.checkedInCount} / {evt.confirmedCount} checked in
                        </span>
                        <span>{evt.attendancePercentage}%</span>
                      </div>
                      <div className="volunteer-progress-track">
                        <div
                          className="volunteer-progress-bar"
                          style={{
                            width: `${Math.min(100, evt.attendancePercentage)}%`,
                          }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </section>

            {selectedEvent && (
              <section className="volunteer-workspace">
                <div className="volunteer-workspace-main">
                  <div className="volunteer-tabs">
                    <button
                      type="button"
                      className={`volunteer-tab${activeMode === "qr" ? " active" : ""}`}
                      onClick={() => setActiveMode("qr")}
                    >
                      <QrCode size={16} />
                      QR Scanner
                    </button>
                    <button
                      type="button"
                      className={`volunteer-tab${activeMode === "manual" ? " active" : ""}`}
                      onClick={() => setActiveMode("manual")}
                    >
                      <Hash size={16} />
                      Manual Verification
                    </button>
                  </div>

                  {activeMode === "qr" ? (
                    <QrScanner
                      key={`qr-${selectedEvent.id}`}
                      eventId={selectedEvent.id}
                      onCheckInSuccess={handleCheckInSuccess}
                    />
                  ) : (
                    <ManualVerification
                      key={`manual-${selectedEvent.id}`}
                      eventId={selectedEvent.id}
                      onCheckInSuccess={handleCheckInSuccess}
                    />
                  )}
                </div>

                <aside className="volunteer-recent-panel">
                  <div className="volunteer-recent-head">
                    <h3>Recent Check-ins</h3>
                    <button
                      type="button"
                      className="volunteer-refresh-btn"
                      disabled={recentLoading}
                      onClick={() => setRecentCounter((prev) => prev + 1)}
                    >
                      <RefreshCw size={13} />
                      Refresh
                    </button>
                  </div>

                  <p style={{ fontSize: "12.5px", color: "#65758a" }}>
                    {selectedEvent.title} ·{" "}
                    {STATUS_LABELS[selectedEvent.status] ||
                      selectedEvent.status}
                  </p>

                  {recentLoading && (
                    <div className="volunteer-recent-empty">Loading...</div>
                  )}

                  {!recentLoading && recentCheckIns.length === 0 && (
                    <div className="volunteer-recent-empty">
                      No check-ins recorded for this event yet.
                    </div>
                  )}

                  {!recentLoading && recentCheckIns.length > 0 && (
                    <div className="volunteer-recent-list">
                      {recentCheckIns.map((item) => (
                        <div key={item.id} className="volunteer-recent-item">
                          <strong>{item.participantName}</strong>
                          <span>
                            {item.passCode} ·{" "}
                            {CHECK_IN_METHOD_LABELS[item.checkInMethod] ||
                              item.checkInMethod}
                          </span>
                          <span>{formatDateTime(item.checkedInAt)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </aside>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default VolunteerDashboard;
