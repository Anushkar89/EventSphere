import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  FileText,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  assignVolunteerRequest,
  ATTENDANCE_SORT_OPTIONS,
  ATTENDANCE_STATUS_LABELS,
  CHECK_IN_METHOD_LABELS,
  downloadAttendanceCsv,
  downloadAttendancePdf,
  fetchEventAttendance,
  fetchEventVolunteers,
  getAttendanceErrorMessage,
  removeVolunteerRequest,
} from "../services/attendanceService";
import { formatDateTime, STATUS_LABELS } from "../services/eventService";
import ManualVerification from "./ManualVerification";
import QrScanner from "./QrScanner";
import "./EventAttendancePanel.css";

function EventAttendancePanel({ eventItem, onBack }) {
  const [subTab, setSubTab] = useState("attendance");
  const [report, setReport] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sort, setSort] = useState("checked_in_desc");
  const [reloadCounter, setReloadCounter] = useState(0);

  const [volunteers, setVolunteers] = useState([]);
  const [volLoading, setVolLoading] = useState(false);
  const [volEmail, setVolEmail] = useState("");
  const [volBusy, setVolBusy] = useState(false);
  const [volReloadCounter, setVolReloadCounter] = useState(0);

  const [exporting, setExporting] = useState("");
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let active = true;

    const loadAttendance = async () => {
      setIsLoading(true);
      setError("");
      try {
        const params = { sort };
        if (statusFilter) params.status = statusFilter;
        if (activeSearch) params.search = activeSearch;
        const data = await fetchEventAttendance(eventItem.id, params);
        if (active) {
          setReport(data);
        }
      } catch (err) {
        const message = await getAttendanceErrorMessage(
          err,
          "Unable to load attendance data."
        );
        if (active) {
          setError(message);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    loadAttendance();

    return () => {
      active = false;
    };
  }, [eventItem.id, sort, statusFilter, activeSearch, reloadCounter]);

  useEffect(() => {
    if (subTab !== "volunteers") {
      return;
    }

    let active = true;

    const loadVolunteers = async () => {
      setVolLoading(true);
      try {
        const list = await fetchEventVolunteers(eventItem.id);
        if (active) {
          setVolunteers(list);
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
          setVolLoading(false);
        }
      }
    };

    loadVolunteers();

    return () => {
      active = false;
    };
  }, [eventItem.id, subTab, volReloadCounter]);

  const handleCheckInSuccess = useCallback(() => {
    setReloadCounter((prev) => prev + 1);
  }, []);

  const handleExport = async (type) => {
    setExporting(type);
    setFeedback(null);
    try {
      if (type === "csv") {
        await downloadAttendanceCsv(eventItem.id);
        setFeedback({ type: "success", message: "CSV attendance report downloaded." });
      } else {
        await downloadAttendancePdf(eventItem.id);
        setFeedback({ type: "success", message: "PDF attendance report downloaded." });
      }
    } catch (err) {
      const message = await getAttendanceErrorMessage(
        err,
        `Unable to export ${type.toUpperCase()} report.`
      );
      setFeedback({ type: "error", message });
    } finally {
      setExporting("");
    }
  };

  const handleAssignVolunteer = async (event) => {
    event.preventDefault();
    const trimmed = volEmail.trim();
    if (!trimmed) {
      setFeedback({ type: "error", message: "Please enter a volunteer email." });
      return;
    }

    setVolBusy(true);
    setFeedback(null);
    try {
      const result = await assignVolunteerRequest(eventItem.id, trimmed);
      setVolEmail("");
      setFeedback({
        type: "success",
        message: result.message || "Volunteer assigned successfully.",
      });
      setVolReloadCounter((prev) => prev + 1);
    } catch (err) {
      const message = await getAttendanceErrorMessage(
        err,
        "Unable to assign volunteer."
      );
      setFeedback({ type: "error", message });
    } finally {
      setVolBusy(false);
    }
  };

  const handleRemoveVolunteer = async (volunteerId) => {
    setVolBusy(true);
    setFeedback(null);
    try {
      const result = await removeVolunteerRequest(eventItem.id, volunteerId);
      setFeedback({
        type: "success",
        message: result.message || "Volunteer removed.",
      });
      setVolReloadCounter((prev) => prev + 1);
    } catch (err) {
      const message = await getAttendanceErrorMessage(
        err,
        "Unable to remove volunteer."
      );
      setFeedback({ type: "error", message });
    } finally {
      setVolBusy(false);
    }
  };

  const summary = report?.summary || {
    totalConfirmed: 0,
    totalCheckedIn: 0,
    notCheckedIn: 0,
    attendancePercentage: 0,
    totalCancelled: 0,
  };

  return (
    <section className="att-panel">
      <div className="att-header">
        <div>
          <button type="button" className="att-btn" onClick={onBack}>
            <ArrowLeft size={14} />
            Back to Events
          </button>
          <h2>{report?.event?.title || eventItem.title}</h2>
          <p>
            Attendance Management · Status:{" "}
            {STATUS_LABELS[report?.event?.status || eventItem.status] ||
              eventItem.status}
          </p>
        </div>

        <div className="att-export-actions">
          <button
            type="button"
            className="att-btn"
            disabled={Boolean(exporting)}
            onClick={() => handleExport("csv")}
          >
            <FileSpreadsheet size={15} />
            {exporting === "csv" ? "Exporting..." : "Export CSV"}
          </button>
          <button
            type="button"
            className="att-btn att-btn-primary"
            disabled={Boolean(exporting)}
            onClick={() => handleExport("pdf")}
          >
            <FileText size={15} />
            {exporting === "pdf" ? "Generating..." : "Export PDF"}
          </button>
        </div>
      </div>

      <div className="att-stats-grid">
        <div className="att-stat-card">
          <span>Confirmed</span>
          <strong>{summary.totalConfirmed}</strong>
        </div>
        <div className="att-stat-card">
          <span>Checked In</span>
          <strong>{summary.totalCheckedIn}</strong>
        </div>
        <div className="att-stat-card">
          <span>Not Yet Checked In</span>
          <strong>{summary.notCheckedIn}</strong>
        </div>
        <div className="att-stat-card">
          <span>Attendance Rate</span>
          <strong>{summary.attendancePercentage}%</strong>
        </div>
      </div>

      <div className="att-progress-track" aria-label="Attendance progress">
        <div
          className="att-progress-fill"
          style={{ width: `${Math.min(100, summary.attendancePercentage)}%` }}
        />
      </div>

      <div className="att-subtabs">
        <button
          type="button"
          className={`att-subtab${subTab === "attendance" ? " active" : ""}`}
          onClick={() => setSubTab("attendance")}
        >
          <ClipboardCheck size={15} />
          Attendance List
        </button>
        <button
          type="button"
          className={`att-subtab${subTab === "checkin" ? " active" : ""}`}
          onClick={() => setSubTab("checkin")}
        >
          <QrCode size={15} />
          Check-in Console
        </button>
        <button
          type="button"
          className={`att-subtab${subTab === "volunteers" ? " active" : ""}`}
          onClick={() => setSubTab("volunteers")}
        >
          <Users size={15} />
          Assigned Volunteers
        </button>
      </div>

      {feedback && (
        <div
          className={`att-banner att-banner-${feedback.type}`}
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

      {subTab === "attendance" && (
        <>
          <form
            className="att-filters"
            onSubmit={(e) => {
              e.preventDefault();
              setActiveSearch(search.trim());
            }}
          >
            <div className="att-search-box">
              <Search size={16} />
              <input
                type="text"
                className="att-input"
                placeholder="Search name, email, registration ID, or pass code..."
                value={search}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearch(val);
                  if (!val.trim() && activeSearch) {
                    setActiveSearch("");
                  }
                }}
              />
            </div>

            <select
              className="att-select"
              aria-label="Filter attendance status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="CHECKED_IN">Checked In</option>
              <option value="PENDING">Not Checked In</option>
              <option value="CANCELLED">Cancelled</option>
            </select>

            <div style={{ display: "flex", gap: "8px" }}>
              <select
                className="att-select"
                aria-label="Sort attendees"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                {ATTENDANCE_SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="att-btn"
                aria-label="Refresh attendance"
                disabled={isLoading}
                onClick={() => setReloadCounter((prev) => prev + 1)}
              >
                <RefreshCw size={14} />
              </button>
            </div>
          </form>

          {isLoading && (
            <div className="att-empty">Loading attendance records...</div>
          )}

          {!isLoading && error && (
            <div className="att-empty" role="alert">
              <AlertCircle size={28} color="#b44332" />
              <span>{error}</span>
              <button
                type="button"
                className="att-btn att-btn-primary"
                onClick={() => setReloadCounter((prev) => prev + 1)}
              >
                <Download size={14} />
                Retry
              </button>
            </div>
          )}

          {!isLoading && !error && report && report.attendees.length === 0 && (
            <div className="att-empty">
              <Users size={26} color="#d78c39" />
              <span>
                {activeSearch || statusFilter
                  ? "No attendees match your current filters."
                  : "No registrations recorded for this event yet."}
              </span>
            </div>
          )}

          {!isLoading && !error && report && report.attendees.length > 0 && (
            <div className="att-table-wrap">
              <table className="att-table">
                <thead>
                  <tr>
                    <th>Participant</th>
                    <th>Email</th>
                    <th>Registration ID</th>
                    <th>Pass Status</th>
                    <th>Attendance</th>
                    <th>Check-in Time</th>
                    <th>Method</th>
                  </tr>
                </thead>
                <tbody>
                  {report.attendees.map((row) => (
                    <tr key={row.registrationId}>
                      <td className="att-name">{row.participantName}</td>
                      <td>{row.participantEmail}</td>
                      <td className="att-mono">{row.registrationId}</td>
                      <td>
                        <span
                          className={`att-badge att-badge-${row.passStatus.toLowerCase()}`}
                        >
                          {row.passStatus.replaceAll("_", " ")}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`att-badge att-badge-${row.attendanceStatus.toLowerCase()}`}
                        >
                          {ATTENDANCE_STATUS_LABELS[row.attendanceStatus] ||
                            row.attendanceStatus}
                        </span>
                      </td>
                      <td>
                        {row.checkedInAt ? formatDateTime(row.checkedInAt) : "—"}
                      </td>
                      <td>
                        {row.checkInMethod
                          ? CHECK_IN_METHOD_LABELS[row.checkInMethod] ||
                            row.checkInMethod
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {subTab === "checkin" && (
        <div className="att-checkin-grid">
          <QrScanner
            eventId={eventItem.id}
            onCheckInSuccess={handleCheckInSuccess}
          />
          <ManualVerification
            eventId={eventItem.id}
            onCheckInSuccess={handleCheckInSuccess}
          />
        </div>
      )}

      {subTab === "volunteers" && (
        <>
          <form className="att-vol-form" onSubmit={handleAssignVolunteer}>
            <input
              type="email"
              className="att-input"
              placeholder="Enter registered VOLUNTEER email address..."
              aria-label="Volunteer email address"
              value={volEmail}
              onChange={(e) => setVolEmail(e.target.value)}
            />
            <button
              type="submit"
              className="att-btn att-btn-primary"
              disabled={volBusy}
            >
              <UserPlus size={15} />
              {volBusy ? "Assigning..." : "Assign Volunteer"}
            </button>
          </form>

          {volLoading && (
            <div className="att-empty">Loading assigned volunteers...</div>
          )}

          {!volLoading && volunteers.length === 0 && (
            <div className="att-empty">
              <Users size={26} color="#d78c39" />
              <span>
                No check-in volunteers are assigned to this event yet.
              </span>
            </div>
          )}

          {!volLoading && volunteers.length > 0 && (
            <div className="att-vol-list">
              {volunteers.map((vol) => (
                <div key={vol.id} className="att-vol-card">
                  <div>
                    <strong>{vol.fullName}</strong>
                    <span>
                      {vol.email} · Assigned {formatDateTime(vol.assignedAt)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="att-btn att-btn-danger"
                    disabled={volBusy}
                    onClick={() => handleRemoveVolunteer(vol.volunteerId)}
                  >
                    <Trash2 size={14} />
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default EventAttendancePanel;
