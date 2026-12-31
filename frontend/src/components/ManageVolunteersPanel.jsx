import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  assignVolunteerRequest,
  fetchAvailableVolunteers,
  fetchEventVolunteers,
  getAttendanceErrorMessage,
  removeVolunteerRequest,
} from "../services/attendanceService";
import { formatDateTime, STATUS_LABELS } from "../services/eventService";
import "./ManageVolunteersPanel.css";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ManageVolunteersPanel({
  events = [],
  selectedEventId = "",
  onSelectEvent = null,
  onBack = null,
  onVolunteersChanged = null,
  embedded = false,
}) {
  const activeEventId =
    selectedEventId && events.some((ev) => ev.id === selectedEventId)
      ? selectedEventId
      : events[0]?.id || "";
  const activeEvent = events.find((ev) => ev.id === activeEventId) || null;

  const [assignedVolunteers, setAssignedVolunteers] = useState([]);
  const [availableVolunteers, setAvailableVolunteers] = useState([]);
  const [assignedLoading, setAssignedLoading] = useState(false);
  const [availableLoading, setAvailableLoading] = useState(false);
  const [availableSearch, setAvailableSearch] = useState("");
  const [selectedAvailableId, setSelectedAvailableId] = useState("");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formErrors, setFormErrors] = useState({});

  const [busyKey, setBusyKey] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [reloadCounter, setReloadCounter] = useState(0);

  useEffect(() => {
    if (!activeEventId) {
      return;
    }

    let active = true;
    const loadAssigned = async () => {
      setAssignedLoading(true);
      try {
        const list = await fetchEventVolunteers(activeEventId);
        if (active) {
          setAssignedVolunteers(list);
        }
      } catch (err) {
        const message = await getAttendanceErrorMessage(
          err,
          "Unable to load assigned volunteers."
        );
        if (active) {
          setFeedback({ type: "error", message });
        }
      } finally {
        if (active) {
          setAssignedLoading(false);
        }
      }
    };

    loadAssigned();
    return () => {
      active = false;
    };
  }, [activeEventId, reloadCounter]);

  useEffect(() => {
    if (!activeEventId) {
      return;
    }

    let active = true;
    const loadAvailable = async () => {
      setAvailableLoading(true);
      try {
        const params = availableSearch.trim()
          ? { search: availableSearch.trim() }
          : {};
        const list = await fetchAvailableVolunteers(activeEventId, params);
        if (active) {
          setAvailableVolunteers(list);
          setSelectedAvailableId((prev) =>
            prev && list.some((v) => v.id === prev) ? prev : ""
          );
        }
      } catch {
        if (active) {
          setAvailableVolunteers([]);
        }
      } finally {
        if (active) {
          setAvailableLoading(false);
        }
      }
    };

    loadAvailable();
    return () => {
      active = false;
    };
  }, [activeEventId, availableSearch, reloadCounter]);

  const refreshData = () => {
    setReloadCounter((prev) => prev + 1);
    if (onVolunteersChanged) {
      onVolunteersChanged();
    }
  };

  const handleAssignExisting = async (volunteerId) => {
    if (!activeEventId || !volunteerId) {
      setFeedback({
        type: "error",
        message: "Please select a registered volunteer to assign.",
      });
      return;
    }

    setBusyKey(`existing:${volunteerId}`);
    setFeedback(null);
    try {
      const result = await assignVolunteerRequest(activeEventId, {
        volunteerId,
      });
      setSelectedAvailableId("");
      setFeedback({
        type: "success",
        message: result.message || "Volunteer assigned successfully.",
      });
      refreshData();
    } catch (err) {
      const message = await getAttendanceErrorMessage(
        err,
        "Unable to assign selected volunteer."
      );
      setFeedback({ type: "error", message });
    } finally {
      setBusyKey("");
    }
  };

  const validateAddForm = () => {
    const nextErrors = {};
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      nextErrors.fullName = "Full name must be at least 2 characters.";
    } else if (trimmedName.length > 120) {
      nextErrors.fullName = "Full name must not exceed 120 characters.";
    }

    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      nextErrors.email = "Please enter a valid email address.";
    }

    if (password && password.length < 8) {
      nextErrors.password = "Initial password must be at least 8 characters.";
    }

    return nextErrors;
  };

  const handleAddByNameEmail = async (event) => {
    event.preventDefault();
    if (!activeEventId) {
      return;
    }

    const validationErrors = validateAddForm();
    setFormErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setBusyKey("add-form");
    setFeedback(null);
    try {
      const payload = {
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
      };
      if (password) {
        payload.password = password;
      }

      const result = await assignVolunteerRequest(activeEventId, payload);
      setFullName("");
      setEmail("");
      setPassword("");
      setFormErrors({});
      setFeedback({
        type: "success",
        message: result.message || "Volunteer assigned to event successfully.",
      });
      refreshData();
    } catch (err) {
      const message = await getAttendanceErrorMessage(
        err,
        "Unable to add and assign volunteer."
      );
      setFeedback({ type: "error", message });
    } finally {
      setBusyKey("");
    }
  };

  const handleRemoveVolunteer = async (volunteerId) => {
    if (!activeEventId) {
      return;
    }

    setBusyKey(`remove:${volunteerId}`);
    setConfirmRemoveId("");
    setFeedback(null);
    try {
      const result = await removeVolunteerRequest(activeEventId, volunteerId);
      setFeedback({
        type: "success",
        message: result.message || "Volunteer removed from event.",
      });
      refreshData();
    } catch (err) {
      const message = await getAttendanceErrorMessage(
        err,
        "Unable to remove volunteer."
      );
      setFeedback({ type: "error", message });
    } finally {
      setBusyKey("");
    }
  };

  if (events.length === 0) {
    return (
      <section className={`mv-panel${embedded ? " mv-panel-embedded" : ""}`}>
        <div className="mv-empty">
          <Users size={28} color="#d78c39" />
          <strong>No events available yet</strong>
          <span>
            Create an event first, then assign check-in volunteers to manage
            entry verification.
          </span>
        </div>
      </section>
    );
  }

  return (
    <section className={`mv-panel${embedded ? " mv-panel-embedded" : ""}`}>
      {!embedded && (
        <div className="mv-header">
          <div>
            {onBack && (
              <button type="button" className="mv-btn mv-btn-sm" onClick={onBack}>
                <ArrowLeft size={14} />
                Back to Events
              </button>
            )}
            <h2>Manage Volunteers</h2>
            <p>
              Assign registered volunteers or add a new check-in volunteer by
              name and email for any of your events. Only assigned volunteers
              can access that event&apos;s check-in workspace.
            </p>
          </div>
          <div className="mv-header-actions">
            <button
              type="button"
              className="mv-btn"
              disabled={assignedLoading || availableLoading}
              onClick={() => setReloadCounter((prev) => prev + 1)}
            >
              <RefreshCw size={14} />
              Refresh
            </button>
          </div>
        </div>
      )}

      {!embedded && (
        <div className="mv-event-picker">
          <label className="mv-label" htmlFor="mv-event-select">
            Select Event
          </label>
          <div className="mv-event-picker-row">
            <select
              id="mv-event-select"
              className="mv-select"
              value={activeEventId}
              onChange={(e) => {
                setConfirmRemoveId("");
                setSelectedAvailableId("");
                setFeedback(null);
                if (onSelectEvent) {
                  onSelectEvent(e.target.value);
                }
              }}
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({STATUS_LABELS[ev.status] || ev.status} ·{" "}
                  {ev.volunteerCount || 0} volunteer
                  {(ev.volunteerCount || 0) === 1 ? "" : "s"})
                </option>
              ))}
            </select>
            {activeEvent && (
              <span className="mv-field-hint">
                {formatDateTime(activeEvent.startTime)} · {activeEvent.venue}
              </span>
            )}
          </div>
        </div>
      )}

      {!embedded && (
        <div className="mv-stats-grid" aria-label="Volunteer summary">
          <div className="mv-stat-card">
            <span>Assigned Volunteers</span>
            <strong>{assignedVolunteers.length}</strong>
          </div>
          <div className="mv-stat-card">
            <span>Available Registered</span>
            <strong>{availableVolunteers.length}</strong>
          </div>
          <div className="mv-stat-card">
            <span>Event Status</span>
            <strong>
              {activeEvent
                ? STATUS_LABELS[activeEvent.status] || activeEvent.status
                : "—"}
            </strong>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`mv-banner mv-banner-${feedback.type}`}
          role={feedback.type === "error" ? "alert" : "status"}
        >
          <span className="mv-banner-content">
            {feedback.type === "error" ? (
              <AlertCircle size={17} />
            ) : (
              <CheckCircle2 size={17} />
            )}
            <span>{feedback.message}</span>
          </span>
          <button
            type="button"
            className="mv-banner-close"
            aria-label="Dismiss message"
            onClick={() => setFeedback(null)}
          >
            <X size={15} />
          </button>
        </div>
      )}

      <div className="mv-forms-grid">
        <div className="mv-card">
          <div className="mv-card-head">
            <h3>
              <UserCheck size={18} color="#d78c39" />
              Select Registered Volunteer
            </h3>
            <p>
              Choose an active account with the VOLUNTEER role that is not yet
              assigned to this event.
            </p>
          </div>

          <div className="mv-field">
            <label className="mv-label" htmlFor="mv-available-search">
              Search Registered Volunteers
            </label>
            <div className="mv-search-box">
              <Search size={15} />
              <input
                id="mv-available-search"
                type="text"
                className="mv-input"
                placeholder="Search by name or email..."
                value={availableSearch}
                onChange={(e) => setAvailableSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="mv-field">
            <label className="mv-label" htmlFor="mv-available-select">
              Quick Select Dropdown
            </label>
            <div className="mv-event-picker-row">
              <select
                id="mv-available-select"
                className="mv-select"
                value={selectedAvailableId}
                disabled={availableLoading || availableVolunteers.length === 0}
                onChange={(e) => setSelectedAvailableId(e.target.value)}
              >
                <option value="">
                  {availableLoading
                    ? "Loading volunteers..."
                    : availableVolunteers.length === 0
                      ? "No unassigned registered volunteers"
                      : "Select a registered volunteer..."}
                </option>
                {availableVolunteers.map((vol) => (
                  <option key={vol.id} value={vol.id}>
                    {vol.fullName} ({vol.email})
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="mv-btn mv-btn-accent"
                disabled={!selectedAvailableId || Boolean(busyKey)}
                onClick={() => handleAssignExisting(selectedAvailableId)}
              >
                <UserPlus size={14} />
                {busyKey === `existing:${selectedAvailableId}`
                  ? "Assigning..."
                  : "Assign"}
              </button>
            </div>
          </div>

          {!availableLoading && availableVolunteers.length > 0 && (
            <div className="mv-available-list" aria-label="Available volunteers">
              {availableVolunteers.slice(0, 8).map((vol) => (
                <div key={vol.id} className="mv-available-item">
                  <div>
                    <strong>{vol.fullName}</strong>
                    <span>{vol.email}</span>
                  </div>
                  <button
                    type="button"
                    className="mv-btn mv-btn-sm mv-btn-primary"
                    disabled={Boolean(busyKey)}
                    onClick={() => handleAssignExisting(vol.id)}
                  >
                    <UserPlus size={13} />
                    {busyKey === `existing:${vol.id}` ? "Assigning..." : "Assign"}
                  </button>
                </div>
              ))}
            </div>
          )}

          {!availableLoading && availableVolunteers.length === 0 && (
            <p className="mv-field-hint">
              {availableSearch.trim()
                ? "No unassigned registered volunteers match your search."
                : "All registered volunteers are already assigned, or none have signed up yet. Use the form beside this to add one."}
            </p>
          )}
        </div>

        <form className="mv-card" onSubmit={handleAddByNameEmail} noValidate>
          <div className="mv-card-head">
            <h3>
              <UserPlus size={18} color="#d78c39" />
              Add Volunteer by Name &amp; Email
            </h3>
            <p>
              Assign an existing volunteer account by email, or create a new
              VOLUNTEER account and assign them to this event in one step.
            </p>
          </div>

          <div className="mv-field">
            <label className="mv-label" htmlFor="mv-vol-name">
              Full Name
            </label>
            <input
              id="mv-vol-name"
              type="text"
              className={`mv-input${formErrors.fullName ? " mv-input-error" : ""}`}
              placeholder="Priya Nair"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (formErrors.fullName) {
                  setFormErrors((prev) => ({ ...prev, fullName: "" }));
                }
              }}
            />
            {formErrors.fullName && (
              <span className="mv-field-error" role="alert">
                {formErrors.fullName}
              </span>
            )}
          </div>

          <div className="mv-field">
            <label className="mv-label" htmlFor="mv-vol-email">
              Email Address
            </label>
            <input
              id="mv-vol-email"
              type="email"
              className={`mv-input${formErrors.email ? " mv-input-error" : ""}`}
              placeholder="volunteer@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (formErrors.email) {
                  setFormErrors((prev) => ({ ...prev, email: "" }));
                }
              }}
            />
            {formErrors.email && (
              <span className="mv-field-error" role="alert">
                {formErrors.email}
              </span>
            )}
          </div>

          <div className="mv-field">
            <label className="mv-label" htmlFor="mv-vol-password">
              Initial Password
              <span className="mv-label-optional">(optional, min 8 chars)</span>
            </label>
            <input
              id="mv-vol-password"
              type="password"
              autoComplete="new-password"
              className={`mv-input${formErrors.password ? " mv-input-error" : ""}`}
              placeholder="Only needed for brand-new volunteer accounts"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (formErrors.password) {
                  setFormErrors((prev) => ({ ...prev, password: "" }));
                }
              }}
            />
            {formErrors.password ? (
              <span className="mv-field-error" role="alert">
                {formErrors.password}
              </span>
            ) : (
              <span className="mv-field-hint">
                Ignored if the email already belongs to a registered volunteer.
                Set an initial password if creating a new account so they can
                sign in immediately.
              </span>
            )}
          </div>

          <button
            type="submit"
            className="mv-btn mv-btn-primary"
            disabled={Boolean(busyKey)}
          >
            <UserPlus size={15} />
            {busyKey === "add-form"
              ? "Adding & Assigning..."
              : "Add & Assign Volunteer"}
          </button>
        </form>
      </div>

      <div className="mv-list-section">
        <div className="mv-list-head">
          <h3>
            Assigned Volunteers ({assignedVolunteers.length})
          </h3>
          {embedded && (
            <button
              type="button"
              className="mv-btn mv-btn-sm"
              disabled={assignedLoading}
              onClick={() => setReloadCounter((prev) => prev + 1)}
            >
              <RefreshCw size={13} />
              Refresh
            </button>
          )}
        </div>

        {assignedLoading && (
          <div className="mv-empty">Loading assigned volunteers...</div>
        )}

        {!assignedLoading && assignedVolunteers.length === 0 && (
          <div className="mv-empty">
            <Users size={26} color="#d78c39" />
            <span>
              No check-in volunteers are assigned to{" "}
              <strong>{activeEvent?.title || "this event"}</strong> yet.
            </span>
          </div>
        )}

        {!assignedLoading && assignedVolunteers.length > 0 && (
          <div className="mv-vol-list">
            {assignedVolunteers.map((vol) => {
              const isConfirming = confirmRemoveId === vol.volunteerId;
              const isRemoving = busyKey === `remove:${vol.volunteerId}`;
              return (
                <div key={vol.id} className="mv-vol-card">
                  <div className="mv-vol-info">
                    <div className="mv-vol-title-row">
                      <strong>{vol.fullName}</strong>
                      <span
                        className={`mv-badge mv-badge-${vol.isActive ? "active" : "inactive"}`}
                      >
                        {vol.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <span className="mv-vol-meta">{vol.email}</span>
                    <span className="mv-vol-meta">
                      Assigned {formatDateTime(vol.assignedAt)}
                      {vol.assignedByName ? ` · by ${vol.assignedByName}` : ""}
                    </span>
                  </div>

                  {isConfirming ? (
                    <div className="mv-confirm-inline">
                      <span>Remove access for this event?</span>
                      <button
                        type="button"
                        className="mv-btn mv-btn-sm mv-btn-danger"
                        disabled={isRemoving}
                        onClick={() => handleRemoveVolunteer(vol.volunteerId)}
                      >
                        {isRemoving ? "Removing..." : "Confirm Remove"}
                      </button>
                      <button
                        type="button"
                        className="mv-btn mv-btn-sm"
                        disabled={isRemoving}
                        onClick={() => setConfirmRemoveId("")}
                      >
                        Keep
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="mv-btn mv-btn-sm mv-btn-danger"
                      disabled={Boolean(busyKey)}
                      onClick={() => setConfirmRemoveId(vol.volunteerId)}
                    >
                      <Trash2 size={14} />
                      Remove
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

export default ManageVolunteersPanel;
