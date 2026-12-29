import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  RotateCcw,
  ShieldX,
} from "lucide-react";
import { CHECK_IN_METHOD_LABELS } from "../services/attendanceService";
import { formatDateTime } from "../services/eventService";
import "./CheckInResult.css";

const resolveVariant = (result) => {
  if (result.checkedIn) {
    return {
      className: "checkin-result-success",
      eyebrow: "Verified Entry",
      heading: "Check-in Successful",
      Icon: CheckCircle2,
    };
  }
  if (result.reason === "ALREADY_CHECKED_IN") {
    return {
      className: "checkin-result-already",
      eyebrow: "Duplicate Blocked",
      heading: "Already Checked In",
      Icon: AlertTriangle,
    };
  }
  if (
    result.reason === "PASS_REVOKED" ||
    result.reason === "REGISTRATION_CANCELLED" ||
    result.reason === "EVENT_CANCELLED"
  ) {
    return {
      className: "checkin-result-revoked",
      eyebrow: "Access Denied",
      heading:
        result.reason === "PASS_REVOKED"
          ? "Revoked Pass"
          : result.reason === "EVENT_CANCELLED"
            ? "Event Cancelled"
            : "Registration Cancelled",
      Icon: Ban,
    };
  }
  return {
    className: "checkin-result-invalid",
    eyebrow: "Verification Failed",
    heading:
      result.reason === "WRONG_EVENT" ? "Wrong Event Pass" : "Invalid QR Pass",
    Icon: ShieldX,
  };
};

function CheckInResult({ result, onReset, resetLabel = "Scan Next Pass" }) {
  if (!result) {
    return null;
  }

  const { className, eyebrow, heading, Icon } = resolveVariant(result);
  const details = result.attendance || null;

  return (
    <div
      className={`checkin-result-card ${className}`}
      role={result.checkedIn ? "status" : "alert"}
    >
      <div className="checkin-result-head">
        <div className="checkin-result-icon">
          <Icon size={26} />
        </div>
        <div>
          <span className="checkin-result-eyebrow">{eyebrow}</span>
          <h3>{heading}</h3>
          <p>{result.message}</p>
        </div>
      </div>

      {(details || result.participantName || result.registrationId) && (
        <div className="checkin-result-meta">
          {(details?.participantName || result.participantName) && (
            <div className="checkin-result-field">
              <span>Participant</span>
              <strong>
                {details?.participantName || result.participantName}
              </strong>
            </div>
          )}
          {(details?.eventTitle || result.eventTitle) && (
            <div className="checkin-result-field">
              <span>Event</span>
              <strong>{details?.eventTitle || result.eventTitle}</strong>
            </div>
          )}
          {(details?.registrationId || result.registrationId) && (
            <div className="checkin-result-field">
              <span>Registration ID</span>
              <strong className="checkin-result-mono">
                {details?.registrationId || result.registrationId}
              </strong>
            </div>
          )}
          {(details?.passCode || result.passCode) && (
            <div className="checkin-result-field">
              <span>Pass Code</span>
              <strong className="checkin-result-mono">
                {details?.passCode || result.passCode}
              </strong>
            </div>
          )}
          {details?.checkedInAt && (
            <div className="checkin-result-field">
              <span>Check-in Time</span>
              <strong>{formatDateTime(details.checkedInAt)}</strong>
            </div>
          )}
          {details?.checkInMethod && (
            <div className="checkin-result-field">
              <span>Method</span>
              <strong>
                {CHECK_IN_METHOD_LABELS[details.checkInMethod] ||
                  details.checkInMethod}
              </strong>
            </div>
          )}
        </div>
      )}

      {onReset && (
        <div className="checkin-result-actions">
          <button
            type="button"
            className="checkin-result-btn"
            onClick={onReset}
          >
            <RotateCcw size={15} />
            {resetLabel}
          </button>
        </div>
      )}
    </div>
  );
}

export default CheckInResult;
