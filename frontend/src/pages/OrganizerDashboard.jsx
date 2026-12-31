import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  EyeOff,
  Globe,
  ListChecks,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import EventAttendancePanel from "../components/EventAttendancePanel";
import EventCard from "../components/EventCard";
import EventForm from "../components/EventForm";
import ManageVolunteersPanel from "../components/ManageVolunteersPanel";
import NotificationBell from "../components/NotificationBell";
import OrganizerAnalyticsPanel from "../components/OrganizerAnalyticsPanel";
import ProfileSettingsPanel from "../components/ProfileSettingsPanel";
import { useAuth } from "../context/useAuth";
import {
  cancelEventRequest,
  createEventRequest,
  deleteEventRequest,
  fetchMyEvents,
  formatDateTime,
  getEventErrorMessage,
  publishEventRequest,
  SORT_OPTIONS,
  STATUS_LABELS,
  unpublishEventRequest,
  updateEventRequest,
} from "../services/eventService";
import {
  fetchEventRegistrations,
  getRegistrationErrorMessage,
  REGISTRATION_STATUS_LABELS,
} from "../services/registrationService";
import "./OrganizerDashboard.css";

function OrganizerDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === "ADMIN";

  const [events, setEvents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeTab, setActiveTab] = useState("manage");
  const [editingEvent, setEditingEvent] = useState(null);
  const [isSubmittingForm, setIsSubmittingForm] = useState(false);
  const [busyEventId, setBusyEventId] = useState("");
  const [pendingAction, setPendingAction] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sort, setSort] = useState("newest");
  const [scope, setScope] = useState("mine");
  const [reloadCounter, setReloadCounter] = useState(0);

  const [selectedEventForRegs, setSelectedEventForRegs] = useState(null);
  const [selectedEventForAttendance, setSelectedEventForAttendance] =
    useState(null);
  const [selectedEventIdForVolunteers, setSelectedEventIdForVolunteers] =
    useState("");
  const [regData, setRegData] = useState(null);
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState("");
  const [regStatusFilter, setRegStatusFilter] = useState("");
  const [regReloadCounter, setRegReloadCounter] = useState(0);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setIsLoading(true);
      setLoadError("");
      try {
        const params = { sort };
        if (isAdmin && scope === "all") {
          params.scope = "all";
        }
        const list = await fetchMyEvents(params);
        if (active) {
          setEvents(list);
        }
      } catch (error) {
        if (active) {
          setLoadError(
            getEventErrorMessage(error, "Unable to load your events right now.")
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
  }, [sort, isAdmin, scope, reloadCounter]);

  const refreshEvents = () => setReloadCounter((prev) => prev + 1);

  useEffect(() => {
    if (activeTab !== "registrations" || !selectedEventForRegs) {
      return;
    }

    let active = true;

    const loadRegistrations = async () => {
      setRegLoading(true);
      setRegError("");
      try {
        const params = regStatusFilter ? { status: regStatusFilter } : {};
        const data = await fetchEventRegistrations(
          selectedEventForRegs.id,
          params
        );
        if (active) {
          setRegData(data);
        }
      } catch (error) {
        if (active) {
          setRegError(
            getRegistrationErrorMessage(
              error,
              "Unable to load registrations for this event."
            )
          );
          setRegData(null);
        }
      } finally {
        if (active) {
          setRegLoading(false);
        }
      }
    };

    loadRegistrations();

    return () => {
      active = false;
    };
  }, [activeTab, selectedEventForRegs, regStatusFilter, regReloadCounter]);

  const stats = useMemo(() => {
    const published = events.filter((e) => e.status === "PUBLISHED").length;
    const drafts = events.filter((e) => e.status === "DRAFT").length;
    const cancelled = events.filter((e) => e.status === "CANCELLED").length;
    return {
      total: events.length,
      published,
      drafts,
      cancelled,
    };
  }, [events]);

  const filteredEvents = useMemo(() => {
    const query = search.trim().toLowerCase();
    return events.filter((item) => {
      if (statusFilter && item.status !== statusFilter) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        item.title.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query) ||
        item.venue.toLowerCase().includes(query) ||
        (item.location || "").toLowerCase().includes(query)
      );
    });
  }, [events, search, statusFilter]);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const handleOpenCreate = () => {
    setEditingEvent(null);
    setFeedback(null);
    setPendingAction(null);
    setActiveTab("form");
  };

  const handleOpenEdit = (eventItem) => {
    setEditingEvent(eventItem);
    setFeedback(null);
    setPendingAction(null);
    setActiveTab("form");
  };

  const handleOpenRegistrations = (eventItem) => {
    setSelectedEventForRegs(eventItem);
    setRegStatusFilter("");
    setRegData(null);
    setRegError("");
    setFeedback(null);
    setPendingAction(null);
    setActiveTab("registrations");
  };

  const handleOpenAttendance = (eventItem) => {
    setSelectedEventForAttendance(eventItem);
    setFeedback(null);
    setPendingAction(null);
    setActiveTab("attendance");
  };

  const handleOpenVolunteers = (eventItem) => {
    setSelectedEventIdForVolunteers(eventItem?.id || "");
    setFeedback(null);
    setPendingAction(null);
    setActiveTab("volunteers");
  };

  const handleFormSubmit = async (payload) => {
    setIsSubmittingForm(true);
    try {
      if (editingEvent) {
        const result = await updateEventRequest(editingEvent.id, payload);
        setFeedback({
          type: "success",
          message: result.message || "Event updated successfully.",
        });
      } else {
        const result = await createEventRequest(payload);
        setFeedback({
          type: "success",
          message: result.message || "Event created successfully.",
        });
      }
      setEditingEvent(null);
      setActiveTab("manage");
      refreshEvents();
    } finally {
      setIsSubmittingForm(false);
    }
  };

  const runEventAction = async (eventId, actionFn, fallbackError) => {
    setBusyEventId(eventId);
    setFeedback(null);
    setPendingAction(null);
    try {
      const result = await actionFn(eventId);
      setFeedback({
        type: "success",
        message: result.message || "Event updated.",
      });
      refreshEvents();
    } catch (error) {
      setFeedback({
        type: "error",
        message: getEventErrorMessage(error, fallbackError),
      });
    } finally {
      setBusyEventId("");
    }
  };

  return (
    <div className="organizer-page">
      <header className="organizer-topbar">
        <Link to="/" className="organizer-brand">
          <span className="organizer-brand-icon">
            <CalendarDays size={19} />
          </span>
          <span>
            Event<span className="organizer-brand-accent">Sphere</span>
          </span>
        </Link>

        <nav className="organizer-nav">
          <Link to="/" className="organizer-nav-link">
            Explore
          </Link>
          {isAdmin && (
            <Link to="/admin" className="organizer-nav-link">
              Admin
            </Link>
          )}
          <Link to="/dashboard" className="organizer-nav-link">
            Account
          </Link>
          <NotificationBell />
          <button
            type="button"
            className="organizer-logout-btn"
            onClick={handleLogout}
          >
            <LogOut size={15} />
            Sign Out
          </button>
        </nav>
      </header>

      <main className="organizer-main">
        <section className="organizer-header">
          <div>
            <span className="organizer-eyebrow">
              {isAdmin ? "ADMIN EVENT MANAGEMENT" : "ORGANISER WORKSPACE"}
            </span>
            <h1>Manage your events</h1>
            <p>
              Create, edit, publish, cancel, and organise real events stored in
              PostgreSQL.
            </p>
          </div>
          <button
            type="button"
            className="organizer-primary-btn"
            onClick={handleOpenCreate}
          >
            <Plus size={17} />
            Create Event
          </button>
        </section>

        <section className="organizer-stats-grid" aria-label="Event summary">
          <div className="organizer-stat-card">
            <span className="organizer-stat-label">Total Events</span>
            <span className="organizer-stat-value">{stats.total}</span>
          </div>
          <div className="organizer-stat-card">
            <span className="organizer-stat-label">Published</span>
            <span className="organizer-stat-value">{stats.published}</span>
          </div>
          <div className="organizer-stat-card">
            <span className="organizer-stat-label">Drafts</span>
            <span className="organizer-stat-value">{stats.drafts}</span>
          </div>
          <div className="organizer-stat-card">
            <span className="organizer-stat-label">Cancelled</span>
            <span className="organizer-stat-value">{stats.cancelled}</span>
          </div>
        </section>

        {feedback && (
          <div
            className={`organizer-banner organizer-banner-${feedback.type}`}
            role={feedback.type === "error" ? "alert" : "status"}
          >
            <div className="organizer-banner-content">
              {feedback.type === "error" ? (
                <AlertCircle size={18} />
              ) : (
                <CheckCircle2 size={18} />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              className="organizer-banner-close"
              aria-label="Dismiss message"
              onClick={() => setFeedback(null)}
            >
              <X size={16} />
            </button>
          </div>
        )}

        <div className="organizer-toolbar">
          <div className="organizer-tabs">
            <button
              type="button"
              className={`organizer-tab${activeTab === "manage" ? " active" : ""}`}
              onClick={() => {
                setActiveTab("manage");
                setEditingEvent(null);
              }}
            >
              <ListChecks size={16} />
              Manage Events
            </button>
            <button
              type="button"
              className={`organizer-tab${activeTab === "form" ? " active" : ""}`}
              onClick={() => {
                if (activeTab !== "form") {
                  setEditingEvent(null);
                }
                setActiveTab("form");
              }}
            >
              <Plus size={16} />
              {editingEvent ? "Edit Event" : "Create Event"}
            </button>
            {selectedEventForRegs && (
              <button
                type="button"
                className={`organizer-tab${activeTab === "registrations" ? " active" : ""}`}
                onClick={() => setActiveTab("registrations")}
              >
                <Users size={16} />
                Registrations
              </button>
            )}
            {selectedEventForAttendance && (
              <button
                type="button"
                className={`organizer-tab${activeTab === "attendance" ? " active" : ""}`}
                onClick={() => setActiveTab("attendance")}
              >
                <ClipboardCheck size={16} />
                Attendance
              </button>
            )}
            <button
              type="button"
              className={`organizer-tab${activeTab === "volunteers" ? " active" : ""}`}
              onClick={() => {
                if (!selectedEventIdForVolunteers && events[0]?.id) {
                  setSelectedEventIdForVolunteers(events[0].id);
                }
                setActiveTab("volunteers");
              }}
            >
              <UserCheck size={16} />
              Manage Volunteers
            </button>
            <button
              type="button"
              className={`organizer-tab${activeTab === "analytics" ? " active" : ""}`}
              onClick={() => setActiveTab("analytics")}
            >
              <BarChart3 size={16} />
              Analytics
            </button>
            <button
              type="button"
              className={`organizer-tab${activeTab === "profile" ? " active" : ""}`}
              onClick={() => setActiveTab("profile")}
            >
              <Settings size={16} />
              Profile
            </button>
          </div>

          {isAdmin && activeTab === "manage" && (
            <div className="organizer-tabs">
              <button
                type="button"
                className={`organizer-tab${scope === "mine" ? " active" : ""}`}
                onClick={() => setScope("mine")}
              >
                My Events
              </button>
              <button
                type="button"
                className={`organizer-tab${scope === "all" ? " active" : ""}`}
                onClick={() => setScope("all")}
              >
                All Platform Events
              </button>
            </div>
          )}
        </div>

        <div className="organizer-content">
          {activeTab === "form" ? (
            <EventForm
              key={editingEvent?.id || "new"}
              initialEvent={editingEvent}
              onSubmit={handleFormSubmit}
              onCancel={() => {
                setEditingEvent(null);
                setActiveTab("manage");
              }}
              isSubmitting={isSubmittingForm}
            />
          ) : activeTab === "volunteers" ? (
            <ManageVolunteersPanel
              events={events}
              selectedEventId={selectedEventIdForVolunteers}
              onSelectEvent={setSelectedEventIdForVolunteers}
              onBack={() => setActiveTab("manage")}
              onVolunteersChanged={refreshEvents}
            />
          ) : activeTab === "analytics" ? (
            <OrganizerAnalyticsPanel scope={scope} />
          ) : activeTab === "profile" ? (
            <ProfileSettingsPanel />
          ) : activeTab === "attendance" && selectedEventForAttendance ? (
            <EventAttendancePanel
              key={selectedEventForAttendance.id}
              eventItem={selectedEventForAttendance}
              onBack={() => setActiveTab("manage")}
              onVolunteersChanged={refreshEvents}
            />
          ) : activeTab === "registrations" && selectedEventForRegs ? (
            <section className="organizer-regs-panel">
              <div className="organizer-regs-header">
                <div>
                  <button
                    type="button"
                    className="organizer-action-btn"
                    onClick={() => setActiveTab("manage")}
                  >
                    <ArrowLeft size={14} />
                    Back to Events
                  </button>
                  <h2>{regData?.event?.title || selectedEventForRegs.title}</h2>
                  <p>
                    Status:{" "}
                    {STATUS_LABELS[
                      regData?.event?.status || selectedEventForRegs.status
                    ] ||
                      regData?.event?.status ||
                      selectedEventForRegs.status}
                  </p>
                </div>

                <div className="organizer-regs-controls">
                  <select
                    className="organizer-select"
                    aria-label="Filter event registrations by status"
                    value={regStatusFilter}
                    onChange={(e) => setRegStatusFilter(e.target.value)}
                  >
                    <option value="">All Statuses</option>
                    <option value="CONFIRMED">Confirmed</option>
                    <option value="CANCELLED">Cancelled</option>
                    <option value="WAITLISTED">Waitlisted</option>
                  </select>
                  <button
                    type="button"
                    className="organizer-action-btn"
                    disabled={regLoading}
                    onClick={() => setRegReloadCounter((prev) => prev + 1)}
                  >
                    <RefreshCw size={14} />
                    Refresh
                  </button>
                </div>
              </div>

              {regData && (
                <div className="organizer-regs-metrics">
                  <div className="organizer-reg-metric">
                    <span>Confirmed</span>
                    <strong>{regData.event.registeredCount}</strong>
                  </div>
                  <div className="organizer-reg-metric">
                    <span>Capacity</span>
                    <strong>{regData.event.capacity}</strong>
                  </div>
                  <div className="organizer-reg-metric">
                    <span>Available Seats</span>
                    <strong>{regData.event.availableSeats}</strong>
                  </div>
                  <div className="organizer-reg-metric">
                    <span>Cancelled</span>
                    <strong>{regData.summary.cancelled}</strong>
                  </div>
                </div>
              )}

              {regLoading && (
                <div className="organizer-empty">
                  <p>Loading event registrations...</p>
                </div>
              )}

              {!regLoading && regError && (
                <div className="organizer-empty" role="alert">
                  <AlertCircle size={30} color="#b44332" />
                  <h2>Could not load registrations</h2>
                  <p>{regError}</p>
                  <button
                    type="button"
                    className="organizer-primary-btn"
                    onClick={() => setRegReloadCounter((prev) => prev + 1)}
                  >
                    Try Again
                  </button>
                </div>
              )}

              {!regLoading && !regError && regData && regData.registrations.length === 0 && (
                <div className="organizer-empty">
                  <div className="organizer-empty-icon">
                    <Users size={26} />
                  </div>
                  <h2>
                    {regStatusFilter
                      ? "No registrations match this status"
                      : "No registrations yet"}
                  </h2>
                  <p>
                    {regStatusFilter
                      ? "Change the status filter to view other registrations."
                      : "Participants who register for this event will appear here."}
                  </p>
                </div>
              )}

              {!regLoading && !regError && regData && regData.registrations.length > 0 && (
                <div className="organizer-table-wrap">
                  <table className="organizer-regs-table">
                    <thead>
                      <tr>
                        <th>Participant</th>
                        <th>Email</th>
                        <th>Registration ID</th>
                        <th>Status</th>
                        <th>Registered Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {regData.registrations.map((reg) => (
                        <tr key={reg.id}>
                          <td className="organizer-reg-name">
                            {reg.participant.fullName}
                          </td>
                          <td>{reg.participant.email}</td>
                          <td className="organizer-reg-id">{reg.id}</td>
                          <td>
                            <span
                              className={`organizer-reg-badge organizer-reg-badge-${reg.status.toLowerCase()}`}
                            >
                              {REGISTRATION_STATUS_LABELS[reg.status] ||
                                reg.status}
                            </span>
                          </td>
                          <td>{formatDateTime(reg.registeredAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : (
            <>
              <div className="organizer-filters">
                <div className="organizer-search-box">
                  <Search size={17} />
                  <input
                    type="text"
                    className="organizer-input"
                    placeholder="Search by title, category, venue, or location..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>

                <select
                  className="organizer-select"
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="">All Statuses</option>
                  <option value="DRAFT">Draft</option>
                  <option value="PUBLISHED">Published</option>
                  <option value="CANCELLED">Cancelled</option>
                  <option value="COMPLETED">Completed</option>
                </select>

                <select
                  className="organizer-select"
                  aria-label="Sort events"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="organizer-content">
                {isLoading && (
                  <div className="organizer-empty">
                    <p>Loading your events...</p>
                  </div>
                )}

                {!isLoading && loadError && (
                  <div className="organizer-empty" role="alert">
                    <AlertCircle size={32} color="#b44332" />
                    <h2>Could not load events</h2>
                    <p>{loadError}</p>
                    <button
                      type="button"
                      className="organizer-primary-btn"
                      onClick={refreshEvents}
                    >
                      Try Again
                    </button>
                  </div>
                )}

                {!isLoading && !loadError && filteredEvents.length === 0 && (
                  <div className="organizer-empty">
                    <div className="organizer-empty-icon">
                      <CalendarDays size={28} />
                    </div>
                    <h2>
                      {events.length === 0
                        ? "No events created yet"
                        : "No matching events"}
                    </h2>
                    <p>
                      {events.length === 0
                        ? "Create your first event to start planning and publishing on EventSphere."
                        : "Try clearing your search or changing the status filter."}
                    </p>
                    {events.length === 0 && (
                      <button
                        type="button"
                        className="organizer-primary-btn"
                        onClick={handleOpenCreate}
                      >
                        <Plus size={16} />
                        Create Your First Event
                      </button>
                    )}
                  </div>
                )}

                {!isLoading && !loadError && filteredEvents.length > 0 && (
                  <div className="organizer-events-grid">
                    {filteredEvents.map((eventItem) => {
                      const isBusy = busyEventId === eventItem.id;
                      const isPendingCancel =
                        pendingAction?.id === eventItem.id &&
                        pendingAction?.type === "cancel";
                      const isPendingDelete =
                        pendingAction?.id === eventItem.id &&
                        pendingAction?.type === "delete";
                      const canEdit =
                        eventItem.status === "DRAFT" ||
                        eventItem.status === "PUBLISHED";
                      const canDelete =
                        (eventItem.status === "DRAFT" ||
                          eventItem.status === "CANCELLED") &&
                        eventItem.registeredCount === 0;

                      return (
                        <EventCard
                          key={eventItem.id}
                          event={eventItem}
                          showStatus
                          actions={
                            <>
                              <button
                                type="button"
                                className="organizer-action-btn"
                                disabled={isBusy}
                                onClick={() => handleOpenRegistrations(eventItem)}
                              >
                                <Users size={13} />
                                Registrations
                              </button>

                              <button
                                type="button"
                                className="organizer-action-btn organizer-action-publish"
                                disabled={isBusy}
                                onClick={() => handleOpenAttendance(eventItem)}
                              >
                                <ClipboardCheck size={13} />
                                Attendance
                              </button>

                              <button
                                type="button"
                                className="organizer-action-btn"
                                disabled={isBusy}
                                onClick={() => handleOpenVolunteers(eventItem)}
                              >
                                <UserCheck size={13} />
                                Volunteers
                                {eventItem.volunteerCount > 0
                                  ? ` (${eventItem.volunteerCount})`
                                  : ""}
                              </button>

                              {canEdit && (
                                <button
                                  type="button"
                                  className="organizer-action-btn"
                                  disabled={isBusy}
                                  onClick={() => handleOpenEdit(eventItem)}
                                >
                                  <Pencil size={13} />
                                  Edit
                                </button>
                              )}

                              {eventItem.status === "DRAFT" && (
                                <button
                                  type="button"
                                  className="organizer-action-btn organizer-action-publish"
                                  disabled={isBusy}
                                  onClick={() =>
                                    runEventAction(
                                      eventItem.id,
                                      publishEventRequest,
                                      "Unable to publish event."
                                    )
                                  }
                                >
                                  <Globe size={13} />
                                  Publish
                                </button>
                              )}

                              {eventItem.status === "PUBLISHED" && (
                                <button
                                  type="button"
                                  className="organizer-action-btn organizer-action-warn"
                                  disabled={isBusy}
                                  onClick={() =>
                                    runEventAction(
                                      eventItem.id,
                                      unpublishEventRequest,
                                      "Unable to unpublish event."
                                    )
                                  }
                                >
                                  <EyeOff size={13} />
                                  Unpublish
                                </button>
                              )}

                              {canEdit && !isPendingCancel && (
                                <button
                                  type="button"
                                  className="organizer-action-btn organizer-action-danger"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setPendingAction({
                                      id: eventItem.id,
                                      type: "cancel",
                                    })
                                  }
                                >
                                  <Ban size={13} />
                                  Cancel
                                </button>
                              )}

                              {canDelete && !isPendingDelete && (
                                <button
                                  type="button"
                                  className="organizer-action-btn organizer-action-danger"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setPendingAction({
                                      id: eventItem.id,
                                      type: "delete",
                                    })
                                  }
                                >
                                  <Trash2 size={13} />
                                  Delete
                                </button>
                              )}

                              {isPendingCancel && (
                                <div className="organizer-confirm-box">
                                  <span>
                                    Cancel this event? It will no longer appear
                                    in public listings.
                                  </span>
                                  <div className="organizer-confirm-actions">
                                    <button
                                      type="button"
                                      className="organizer-action-btn organizer-action-danger"
                                      disabled={isBusy}
                                      onClick={() =>
                                        runEventAction(
                                          eventItem.id,
                                          cancelEventRequest,
                                          "Unable to cancel event."
                                        )
                                      }
                                    >
                                      Confirm Cancel
                                    </button>
                                    <button
                                      type="button"
                                      className="organizer-action-btn"
                                      disabled={isBusy}
                                      onClick={() => setPendingAction(null)}
                                    >
                                      Keep Event
                                    </button>
                                  </div>
                                </div>
                              )}

                              {isPendingDelete && (
                                <div className="organizer-confirm-box">
                                  <span>
                                    Permanently delete this event from the
                                    database?
                                  </span>
                                  <div className="organizer-confirm-actions">
                                    <button
                                      type="button"
                                      className="organizer-action-btn organizer-action-danger"
                                      disabled={isBusy}
                                      onClick={() =>
                                        runEventAction(
                                          eventItem.id,
                                          deleteEventRequest,
                                          "Unable to delete event."
                                        )
                                      }
                                    >
                                      Confirm Delete
                                    </button>
                                    <button
                                      type="button"
                                      className="organizer-action-btn"
                                      disabled={isBusy}
                                      onClick={() => setPendingAction(null)}
                                    >
                                      Keep Event
                                    </button>
                                  </div>
                                </div>
                              )}
                            </>
                          }
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default OrganizerDashboard;
