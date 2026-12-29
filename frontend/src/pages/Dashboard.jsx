import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CalendarDays,
  LogOut,
  Mail,
  ShieldCheck,
  User,
} from "lucide-react";
import NotificationBell from "../components/NotificationBell";
import ProfileSettingsPanel from "../components/ProfileSettingsPanel";
import { useAuth } from "../context/useAuth";
import "./Dashboard.css";

const ROLE_LABELS = {
  PARTICIPANT: "Participant",
  ORGANIZER: "Event Organiser",
  VOLUNTEER: "Check-in Volunteer",
  ADMIN: "System Administrator",
};

function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const canManageEvents = user.role === "ORGANIZER" || user.role === "ADMIN";
  const isParticipant = user.role === "PARTICIPANT";
  const isVolunteer = user.role === "VOLUNTEER";
  const isAdmin = user.role === "ADMIN";

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="dashboard-page">
      <header className="dashboard-topbar">
        <Link to="/" className="dashboard-brand">
          <span className="dashboard-brand-icon">
            <CalendarDays size={19} />
          </span>
          <span>
            Event<span className="dashboard-brand-accent">Sphere</span>
          </span>
        </Link>

        <div className="dashboard-actions">
          <Link to="/" className="dashboard-home-link">
            Home
          </Link>
          <NotificationBell />
          <button
            type="button"
            className="dashboard-logout-btn"
            onClick={handleLogout}
          >
            <LogOut size={16} />
            Sign Out
          </button>
        </div>
      </header>

      <main className="dashboard-main">
        <section className="dashboard-card">
          <span className="dashboard-role-badge">
            <ShieldCheck size={14} />
            {ROLE_LABELS[user.role] || user.role}
          </span>

          <h1>Welcome, {user.fullName}</h1>
          <p className="dashboard-subtitle">
            {canManageEvents
              ? "Your EventSphere account is active. Open your event management workspace to create, edit, publish, cancel, or delete events, manage volunteers, and track attendance."
              : isParticipant
                ? "Your EventSphere account is active. Open your participant dashboard to view your registered events, QR passes, and cancellation options."
                : isVolunteer
                  ? "Your EventSphere volunteer account is active. Open your check-in workspace to scan QR passes and verify attendance for assigned events."
                  : "Your EventSphere account is authenticated and verified."}
          </p>

          <div className="dashboard-info-grid">
            <div className="dashboard-info-item">
              <User size={18} />
              <div>
                <span className="dashboard-info-label">Full Name</span>
                <span className="dashboard-info-value">{user.fullName}</span>
              </div>
            </div>
            <div className="dashboard-info-item">
              <Mail size={18} />
              <div>
                <span className="dashboard-info-label">Email Address</span>
                <span className="dashboard-info-value">{user.email}</span>
              </div>
            </div>
          </div>

          <div className="dashboard-cta-row">
            {isAdmin && (
              <Link to="/admin" className="dashboard-primary-link">
                Admin Control Center
                <ArrowRight size={16} />
              </Link>
            )}
            {canManageEvents && (
              <Link
                to="/organizer"
                className={
                  isAdmin ? "dashboard-secondary-link" : "dashboard-primary-link"
                }
              >
                Manage Events
                <ArrowRight size={16} />
              </Link>
            )}
            {isParticipant && (
              <Link to="/participant" className="dashboard-primary-link">
                My Registrations
                <ArrowRight size={16} />
              </Link>
            )}
            {isVolunteer && (
              <Link to="/volunteer" className="dashboard-primary-link">
                Check-in Workspace
                <ArrowRight size={16} />
              </Link>
            )}
            <Link to="/#explore" className="dashboard-secondary-link">
              Explore Published Events
            </Link>
          </div>
        </section>

        <div style={{ marginTop: "24px" }}>
          <ProfileSettingsPanel />
        </div>
      </main>
    </div>
  );
}

export default Dashboard;
