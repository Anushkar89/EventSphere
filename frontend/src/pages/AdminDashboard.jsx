import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertCircle,
  Ban,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import NotificationBell from "../components/NotificationBell";
import ProfileSettingsPanel from "../components/ProfileSettingsPanel";
import { useAuth } from "../context/useAuth";
import {
  fetchAdminOverview,
  fetchAdminUsers,
  fetchAuditLogs,
  getAdminErrorMessage,
  updateAdminUserRole,
  updateAdminUserStatus,
} from "../services/adminService";
import {
  cancelEventRequest,
  fetchMyEvents,
  formatDateTime,
  getEventErrorMessage,
  STATUS_LABELS,
} from "../services/eventService";
import "./AdminDashboard.css";

const PIE_COLORS = ["#1d3553", "#d78c39", "#1d6b43", "#7b61a6"];

function AdminDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("overview");
  const [feedback, setFeedback] = useState(null);

  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState("");
  const [overviewReload, setOverviewReload] = useState(0);

  const [usersData, setUsersData] = useState({
    users: [],
    pagination: { page: 1, totalPages: 1, total: 0 },
  });
  const [usersLoading, setUsersLoading] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("");
  const [userStatusFilter, setUserStatusFilter] = useState("");
  const [userPage, setUserPage] = useState(1);
  const [userBusyId, setUserBusyId] = useState("");
  const [usersReload, setUsersReload] = useState(0);

  const [eventsList, setEventsList] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventSearch, setEventSearch] = useState("");
  const [eventStatusFilter, setEventStatusFilter] = useState("");
  const [eventBusyId, setEventBusyId] = useState("");
  const [eventsReload, setEventsReload] = useState(0);

  const [auditData, setAuditData] = useState({
    logs: [],
    pagination: { page: 1, totalPages: 1, total: 0 },
  });
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditSearch, setAuditSearch] = useState("");
  const [auditEntityFilter, setAuditEntityFilter] = useState("");
  const [auditPage, setAuditPage] = useState(1);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setOverviewLoading(true);
      setOverviewError("");
      try {
        const data = await fetchAdminOverview();
        if (active) setOverview(data);
      } catch (err) {
        if (active) {
          setOverviewError(
            getAdminErrorMessage(err, "Unable to load admin overview.")
          );
        }
      } finally {
        if (active) setOverviewLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [overviewReload]);

  useEffect(() => {
    if (activeTab !== "users") return;
    let active = true;
    const load = async () => {
      setUsersLoading(true);
      try {
        const params = { page: userPage, limit: 15 };
        if (userSearch.trim()) params.search = userSearch.trim();
        if (userRoleFilter) params.role = userRoleFilter;
        if (userStatusFilter) params.status = userStatusFilter;
        const data = await fetchAdminUsers(params);
        if (active) setUsersData(data);
      } catch (err) {
        if (active) {
          setFeedback({
            type: "error",
            message: getAdminErrorMessage(err, "Unable to load users."),
          });
        }
      } finally {
        if (active) setUsersLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [activeTab, userPage, userSearch, userRoleFilter, userStatusFilter, usersReload]);

  useEffect(() => {
    if (activeTab !== "events") return;
    let active = true;
    const load = async () => {
      setEventsLoading(true);
      try {
        const params = { scope: "all", sort: "newest" };
        if (eventStatusFilter) params.status = eventStatusFilter;
        if (eventSearch.trim()) params.search = eventSearch.trim();
        const list = await fetchMyEvents(params);
        if (active) setEventsList(list);
      } catch (err) {
        if (active) {
          setFeedback({
            type: "error",
            message: getEventErrorMessage(err, "Unable to load platform events."),
          });
        }
      } finally {
        if (active) setEventsLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [activeTab, eventSearch, eventStatusFilter, eventsReload]);

  useEffect(() => {
    if (activeTab !== "audit") return;
    let active = true;
    const load = async () => {
      setAuditLoading(true);
      try {
        const params = { page: auditPage, limit: 20 };
        if (auditSearch.trim()) params.search = auditSearch.trim();
        if (auditEntityFilter) params.entityType = auditEntityFilter;
        const data = await fetchAuditLogs(params);
        if (active) setAuditData(data);
      } catch (err) {
        if (active) {
          setFeedback({
            type: "error",
            message: getAdminErrorMessage(err, "Unable to load audit logs."),
          });
        }
      } finally {
        if (active) setAuditLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [activeTab, auditPage, auditSearch, auditEntityFilter]);

  const handleToggleUserStatus = async (target) => {
    setUserBusyId(target.id);
    setFeedback(null);
    try {
      const result = await updateAdminUserStatus(target.id, !target.isActive);
      setFeedback({ type: "success", message: result.message });
      setUsersReload((prev) => prev + 1);
      setOverviewReload((prev) => prev + 1);
    } catch (err) {
      setFeedback({
        type: "error",
        message: getAdminErrorMessage(err, "Unable to update account status."),
      });
    } finally {
      setUserBusyId("");
    }
  };

  const handleChangeUserRole = async (target, nextRole) => {
    if (nextRole === target.role) return;
    setUserBusyId(target.id);
    setFeedback(null);
    try {
      const result = await updateAdminUserRole(target.id, nextRole);
      setFeedback({ type: "success", message: result.message });
      setUsersReload((prev) => prev + 1);
      setOverviewReload((prev) => prev + 1);
    } catch (err) {
      setFeedback({
        type: "error",
        message: getAdminErrorMessage(err, "Unable to update user role."),
      });
    } finally {
      setUserBusyId("");
    }
  };

  const handleCancelEvent = async (eventId) => {
    setEventBusyId(eventId);
    setFeedback(null);
    try {
      const result = await cancelEventRequest(eventId);
      setFeedback({ type: "success", message: result.message });
      setEventsReload((prev) => prev + 1);
      setOverviewReload((prev) => prev + 1);
    } catch (err) {
      setFeedback({
        type: "error",
        message: getEventErrorMessage(err, "Unable to cancel event."),
      });
    } finally {
      setEventBusyId("");
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="admin-page">
      <header className="admin-topbar">
        <Link to="/" className="admin-brand">
          <span className="admin-brand-icon">
            <CalendarDays size={19} />
          </span>
          <span>
            Event<span className="admin-brand-accent">Sphere</span>
          </span>
        </Link>

        <nav className="admin-nav">
          <Link to="/" className="admin-nav-link">
            Explore
          </Link>
          <Link to="/organizer" className="admin-nav-link">
            Event Studio
          </Link>
          <Link to="/dashboard" className="admin-nav-link">
            Account
          </Link>
          <NotificationBell />
          <button
            type="button"
            className="admin-logout-btn"
            onClick={handleLogout}
          >
            <LogOut size={15} />
            Sign Out
          </button>
        </nav>
      </header>

      <main className="admin-main">
        <section className="admin-header">
          <span className="admin-eyebrow">SYSTEM ADMINISTRATION</span>
          <h1>Platform Control Center</h1>
          <p>
            Welcome, {user?.fullName}. Oversee users, events, analytics, and
            security audit logs across EventSphere.
          </p>
        </section>

        <div className="admin-tabs">
          <button
            type="button"
            className={`admin-tab${activeTab === "overview" ? " active" : ""}`}
            onClick={() => setActiveTab("overview")}
          >
            <LayoutDashboard size={15} />
            Overview
          </button>
          <button
            type="button"
            className={`admin-tab${activeTab === "users" ? " active" : ""}`}
            onClick={() => setActiveTab("users")}
          >
            <Users size={15} />
            Users
          </button>
          <button
            type="button"
            className={`admin-tab${activeTab === "events" ? " active" : ""}`}
            onClick={() => setActiveTab("events")}
          >
            <CalendarDays size={15} />
            All Events
          </button>
          <button
            type="button"
            className={`admin-tab${activeTab === "audit" ? " active" : ""}`}
            onClick={() => setActiveTab("audit")}
          >
            <ClipboardList size={15} />
            Audit Logs
          </button>
          <button
            type="button"
            className={`admin-tab${activeTab === "profile" ? " active" : ""}`}
            onClick={() => setActiveTab("profile")}
          >
            <Settings size={15} />
            Profile
          </button>
        </div>

        {feedback && (
          <div
            className={`admin-banner admin-banner-${feedback.type}`}
            role={feedback.type === "error" ? "alert" : "status"}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
              {feedback.type === "error" ? (
                <AlertCircle size={16} />
              ) : (
                <CheckCircle2 size={16} />
              )}
              {feedback.message}
            </span>
            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => setFeedback(null)}
              style={{ border: "none", background: "transparent", cursor: "pointer", color: "inherit" }}
            >
              <X size={15} />
            </button>
          </div>
        )}

        {activeTab === "overview" && (
          <>
            {overviewLoading && (
              <div className="admin-card">
                <div className="admin-empty">Loading platform analytics...</div>
              </div>
            )}

            {!overviewLoading && overviewError && (
              <div className="admin-card" role="alert">
                <div className="admin-empty">{overviewError}</div>
              </div>
            )}

            {!overviewLoading && !overviewError && overview && (
              <>
                <section className="admin-stats-grid">
                  <div className="admin-stat-card">
                    <span>Total Users</span>
                    <strong>{overview.users.total}</strong>
                    <small>
                      {overview.users.participants} P · {overview.users.organizers} O ·{" "}
                      {overview.users.volunteers} V
                    </small>
                  </div>
                  <div className="admin-stat-card">
                    <span>Total Events</span>
                    <strong>{overview.events.total}</strong>
                    <small>
                      {overview.events.published} published · {overview.events.drafts} draft ·{" "}
                      {overview.events.cancelled} cancelled
                    </small>
                  </div>
                  <div className="admin-stat-card">
                    <span>Registrations</span>
                    <strong>{overview.registrations.total}</strong>
                    <small>
                      {overview.registrations.confirmed} confirmed ·{" "}
                      {overview.registrations.waitlisted} waitlisted
                    </small>
                  </div>
                  <div className="admin-stat-card">
                    <span>Attendance Rate</span>
                    <strong>{overview.attendance.attendanceRate}%</strong>
                    <small>
                      {overview.attendance.totalCheckedIn} total check-ins
                    </small>
                  </div>
                </section>

                <section className="admin-charts-grid">
                  <div className="admin-card">
                    <h3>14-Day Platform Activity</h3>
                    <div className="admin-chart-box">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={overview.activityTrend}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#ece8de" />
                          <XAxis
                            dataKey="date"
                            tick={{ fontSize: 11, fill: "#65758a" }}
                            tickFormatter={(v) => v.slice(5)}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fontSize: 11, fill: "#65758a" }}
                          />
                          <Tooltip />
                          <Legend />
                          <Bar dataKey="users" name="New Users" fill="#1d3553" radius={[4, 4, 0, 0]} />
                          <Bar
                            dataKey="registrations"
                            name="Registrations"
                            fill="#d78c39"
                            radius={[4, 4, 0, 0]}
                          />
                          <Bar
                            dataKey="check_ins"
                            name="Check-ins"
                            fill="#1d6b43"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="admin-card">
                    <h3>User Role Distribution</h3>
                    <div className="admin-chart-box">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={overview.userDistribution}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            outerRadius={82}
                            label
                          >
                            {overview.userDistribution.map((entry, idx) => (
                              <Cell
                                key={entry.name}
                                fill={PIE_COLORS[idx % PIE_COLORS.length]}
                              />
                            ))}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </section>

                <section className="admin-two-col">
                  <div className="admin-card">
                    <h3>Recent Users</h3>
                    <div className="admin-list">
                      {overview.recentUsers.map((u) => (
                        <div key={u.id} className="admin-list-item">
                          <div>
                            <strong>{u.fullName}</strong>
                            <span>
                              {u.email} · {u.role}
                            </span>
                          </div>
                          <span
                            className={`admin-badge admin-badge-${u.isActive ? "active" : "inactive"}`}
                          >
                            {u.isActive ? "Active" : "Inactive"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="admin-card">
                    <h3>Recent Events</h3>
                    <div className="admin-list">
                      {overview.recentEvents.length === 0 ? (
                        <div className="admin-empty">No events yet.</div>
                      ) : (
                        overview.recentEvents.map((ev) => (
                          <div key={ev.id} className="admin-list-item">
                            <div>
                              <strong>{ev.title}</strong>
                              <span>
                                {ev.organizerName} · {ev.registeredCount}/
                                {ev.capacity} registered
                              </span>
                            </div>
                            <span
                              className={`admin-badge admin-badge-${ev.status.toLowerCase()}`}
                            >
                              {STATUS_LABELS[ev.status] || ev.status}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </section>

                <div className="admin-card">
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "13.5px", color: "#546478" }}>
                    <ShieldCheck size={18} color="#d78c39" />
                    <span>
                      Email SMTP integration:{" "}
                      <strong>
                        {overview.services?.email?.configured
                          ? "Configured"
                          : "Not configured (in-app notifications remain active)"}
                      </strong>
                    </span>
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {activeTab === "users" && (
          <section className="admin-card">
            <div className="admin-filters">
              <div className="admin-search-box">
                <Search size={16} />
                <input
                  type="text"
                  className="admin-input"
                  placeholder="Search users by name or email..."
                  value={userSearch}
                  onChange={(e) => {
                    setUserSearch(e.target.value);
                    setUserPage(1);
                  }}
                />
              </div>
              <select
                className="admin-select"
                aria-label="Filter users by role"
                value={userRoleFilter}
                onChange={(e) => {
                  setUserRoleFilter(e.target.value);
                  setUserPage(1);
                }}
              >
                <option value="">All Roles</option>
                <option value="PARTICIPANT">Participant</option>
                <option value="ORGANIZER">Organiser</option>
                <option value="VOLUNTEER">Volunteer</option>
                <option value="ADMIN">Admin</option>
              </select>
              <select
                className="admin-select"
                aria-label="Filter users by status"
                value={userStatusFilter}
                onChange={(e) => {
                  setUserStatusFilter(e.target.value);
                  setUserPage(1);
                }}
              >
                <option value="">All Statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>

            {usersLoading ? (
              <div className="admin-empty">Loading users...</div>
            ) : usersData.users.length === 0 ? (
              <div className="admin-empty">No users match your filters.</div>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Activity</th>
                      <th>Joined</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usersData.users.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <strong style={{ color: "#1d3553", display: "block" }}>
                            {item.fullName}
                          </strong>
                          <span style={{ fontSize: "12px", color: "#65758a" }}>
                            {item.email}
                          </span>
                        </td>
                        <td>
                          <select
                            className="admin-select"
                            style={{ height: "34px", width: "145px" }}
                            aria-label={`Change role for ${item.fullName}`}
                            value={item.role}
                            disabled={userBusyId === item.id}
                            onChange={(e) =>
                              handleChangeUserRole(item, e.target.value)
                            }
                          >
                            <option value="PARTICIPANT">PARTICIPANT</option>
                            <option value="ORGANIZER">ORGANIZER</option>
                            <option value="VOLUNTEER">VOLUNTEER</option>
                            <option value="ADMIN">ADMIN</option>
                          </select>
                        </td>
                        <td>
                          <span
                            className={`admin-badge admin-badge-${item.isActive ? "active" : "inactive"}`}
                          >
                            {item.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td>
                          {item.eventCount} events · {item.registrationCount} regs
                        </td>
                        <td>{formatDateTime(item.createdAt)}</td>
                        <td>
                          <button
                            type="button"
                            className={`admin-btn${item.isActive ? " admin-btn-danger" : ""}`}
                            disabled={
                              userBusyId === item.id || item.id === user?.id
                            }
                            onClick={() => handleToggleUserStatus(item)}
                          >
                            {item.isActive ? "Deactivate" : "Activate"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="admin-pagination">
              <button
                type="button"
                className="admin-btn"
                disabled={userPage <= 1}
                onClick={() => setUserPage((p) => p - 1)}
              >
                Previous
              </button>
              <span>
                Page {usersData.pagination.page} of{" "}
                {usersData.pagination.totalPages} ({usersData.pagination.total}{" "}
                users)
              </span>
              <button
                type="button"
                className="admin-btn"
                disabled={userPage >= usersData.pagination.totalPages}
                onClick={() => setUserPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </section>
        )}

        {activeTab === "events" && (
          <section className="admin-card">
            <div className="admin-filters">
              <div className="admin-search-box">
                <Search size={16} />
                <input
                  type="text"
                  className="admin-input"
                  placeholder="Search events by title, venue, or location..."
                  value={eventSearch}
                  onChange={(e) => setEventSearch(e.target.value)}
                />
              </div>
              <select
                className="admin-select"
                aria-label="Filter events by status"
                value={eventStatusFilter}
                onChange={(e) => setEventStatusFilter(e.target.value)}
              >
                <option value="">All Statuses</option>
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Draft</option>
                <option value="CANCELLED">Cancelled</option>
                <option value="COMPLETED">Completed</option>
              </select>
              <Link
                to="/organizer"
                className="admin-btn"
                style={{ justifyContent: "center", height: "42px" }}
              >
                Open Full Event Studio
              </Link>
            </div>

            {eventsLoading ? (
              <div className="admin-empty">Loading events...</div>
            ) : eventsList.length === 0 ? (
              <div className="admin-empty">No events found.</div>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Organiser</th>
                      <th>Date</th>
                      <th>Seats</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {eventsList.map((ev) => (
                      <tr key={ev.id}>
                        <td>
                          <Link
                            to={`/events/${ev.id}`}
                            style={{ fontWeight: 700, color: "#1d3553" }}
                          >
                            {ev.title}
                          </Link>
                          <div style={{ fontSize: "12px", color: "#65758a" }}>
                            {ev.category} · {ev.location || ev.venue}
                          </div>
                        </td>
                        <td>{ev.organizerName}</td>
                        <td>{formatDateTime(ev.startTime)}</td>
                        <td>
                          {ev.registeredCount}/{ev.capacity}
                          {ev.waitlistCount > 0
                            ? ` (+${ev.waitlistCount} WL)`
                            : ""}
                        </td>
                        <td>
                          <span
                            className={`admin-badge admin-badge-${ev.status.toLowerCase()}`}
                          >
                            {STATUS_LABELS[ev.status] || ev.status}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                            <Link to={`/events/${ev.id}`} className="admin-btn">
                              Inspect
                            </Link>
                            {ev.status !== "CANCELLED" &&
                              ev.status !== "COMPLETED" && (
                                <button
                                  type="button"
                                  className="admin-btn admin-btn-danger"
                                  disabled={eventBusyId === ev.id}
                                  onClick={() => handleCancelEvent(ev.id)}
                                >
                                  <Ban size={13} />
                                  Cancel
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {activeTab === "audit" && (
          <section className="admin-card">
            <div className="admin-filters">
              <div className="admin-search-box">
                <Search size={16} />
                <input
                  type="text"
                  className="admin-input"
                  placeholder="Search action, entity, or actor..."
                  value={auditSearch}
                  onChange={(e) => {
                    setAuditSearch(e.target.value);
                    setAuditPage(1);
                  }}
                />
              </div>
              <select
                className="admin-select"
                aria-label="Filter audit entity"
                value={auditEntityFilter}
                onChange={(e) => {
                  setAuditEntityFilter(e.target.value);
                  setAuditPage(1);
                }}
              >
                <option value="">All Entities</option>
                <option value="USER">User</option>
                <option value="EVENT">Event</option>
                <option value="REGISTRATION">Registration</option>
              </select>
              <div />
            </div>

            {auditLoading ? (
              <div className="admin-empty">Loading audit logs...</div>
            ) : auditData.logs.length === 0 ? (
              <div className="admin-empty">No audit records found.</div>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Action</th>
                      <th>Actor</th>
                      <th>Entity</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditData.logs.map((log) => (
                      <tr key={log.id}>
                        <td>{formatDateTime(log.createdAt)}</td>
                        <td className="admin-mono" style={{ fontWeight: 700, color: "#1d3553" }}>
                          {log.action}
                        </td>
                        <td>
                          {log.actorName}
                          {log.actorRole ? ` (${log.actorRole})` : ""}
                        </td>
                        <td>{log.entityType}</td>
                        <td className="admin-mono">
                          {Object.keys(log.details || {}).length > 0
                            ? JSON.stringify(log.details)
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="admin-pagination">
              <button
                type="button"
                className="admin-btn"
                disabled={auditPage <= 1}
                onClick={() => setAuditPage((p) => p - 1)}
              >
                Previous
              </button>
              <span>
                Page {auditData.pagination.page} of{" "}
                {auditData.pagination.totalPages} ({auditData.pagination.total}{" "}
                logs)
              </span>
              <button
                type="button"
                className="admin-btn"
                disabled={auditPage >= auditData.pagination.totalPages}
                onClick={() => setAuditPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </section>
        )}

        {activeTab === "profile" && <ProfileSettingsPanel />}
      </main>
    </div>
  );
}

export default AdminDashboard;
