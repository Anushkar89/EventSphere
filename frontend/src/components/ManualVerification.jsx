import { useState } from "react";
import { AlertCircle, CheckCircle2, Search } from "lucide-react";
import {
  getAttendanceErrorMessage,
  lookupRegistrationRequest,
  manualCheckInRequest,
} from "../services/attendanceService";
import { formatDateTime } from "../services/eventService";
import CheckInResult from "./CheckInResult";
import "./ManualVerification.css";

function ManualVerification({ eventId, onCheckInSuccess }) {
  const [registrationId, setRegistrationId] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [record, setRecord] = useState(null);
  const [result, setResult] = useState(null);

  const handleLookup = async (event) => {
    event.preventDefault();
    const trimmed = registrationId.trim();
    if (!trimmed) {
      setLookupError("Please enter a registration ID.");
      return;
    }

    setIsSearching(true);
    setLookupError("");
    setRecord(null);
    setResult(null);

    try {
      const data = await lookupRegistrationRequest({
        eventId,
        registrationId: trimmed,
      });
      setRecord(data);
    } catch (error) {
      const message = await getAttendanceErrorMessage(
        error,
        "Unable to find that registration."
      );
      setLookupError(message);
    } finally {
      setIsSearching(false);
    }
  };

  const handleConfirmCheckIn = async () => {
    if (!record) {
      return;
    }

    setIsCheckingIn(true);
    setLookupError("");
    try {
      const data = await manualCheckInRequest({
        eventId,
        registrationId: record.registrationId,
      });
      setResult(data);
      setRecord(null);
      if (data.checkedIn && onCheckInSuccess) {
        onCheckInSuccess(data.attendance);
      }
    } catch (error) {
      if (error?.response?.data && typeof error.response.data === "object") {
        setResult({
          checkedIn: false,
          reason: error.response.data.reason || "INVALID_TOKEN",
          message:
            error.response.data.message ||
            error.response.data.error ||
            "Manual check-in failed.",
          attendance: error.response.data.attendance || null,
          registrationId: error.response.data.registrationId || null,
          passCode: error.response.data.passCode || null,
          participantName: error.response.data.participantName || null,
          eventTitle: error.response.data.eventTitle || null,
        });
        setRecord(null);
      } else {
        const message = await getAttendanceErrorMessage(
          error,
          "Unable to complete manual check-in."
        );
        setLookupError(message);
      }
    } finally {
      setIsCheckingIn(false);
    }
  };

  return (
    <div className="manual-verify-panel">
      <div className="manual-verify-head">
        <h3>Manual Registration Verification</h3>
        <p>
          Look up a participant by registration ID to verify pass status and
          record attendance securely.
        </p>
      </div>

      <form className="manual-verify-form" onSubmit={handleLookup}>
        <input
          type="text"
          className="manual-verify-input"
          placeholder="Enter registration UUID..."
          aria-label="Registration ID"
          value={registrationId}
          onChange={(e) => {
            setRegistrationId(e.target.value);
            if (lookupError) {
              setLookupError("");
            }
          }}
        />
        <button
          type="submit"
          className="manual-verify-btn"
          disabled={isSearching || isCheckingIn}
        >
          <Search size={16} />
          {isSearching ? "Searching..." : "Verify ID"}
        </button>
      </form>

      {lookupError && (
        <div className="manual-verify-error" role="alert">
          <AlertCircle size={18} />
          <span>{lookupError}</span>
        </div>
      )}

      {record && (
        <div className="manual-verify-record">
          <div className="manual-verify-record-grid">
            <div className="manual-verify-field">
              <span>Participant</span>
              <strong>{record.participantName}</strong>
            </div>
            <div className="manual-verify-field">
              <span>Event</span>
              <strong>{record.eventTitle}</strong>
            </div>
            <div className="manual-verify-field">
              <span>Registration Status</span>
              <strong>{record.registrationStatus}</strong>
            </div>
            <div className="manual-verify-field">
              <span>Pass Status</span>
              <strong>
                {record.passStatus}
                {record.passCode ? ` (${record.passCode})` : ""}
              </strong>
            </div>
            {record.checkedIn && record.checkedInAt && (
              <div className="manual-verify-field">
                <span>Already Checked In At</span>
                <strong>{formatDateTime(record.checkedInAt)}</strong>
              </div>
            )}
          </div>

          {!record.canCheckIn && record.ineligibleReason && (
            <div className="manual-verify-note" role="alert">
              {record.ineligibleReason}
            </div>
          )}

          {record.canCheckIn && (
            <div className="manual-verify-actions">
              <button
                type="button"
                className="manual-verify-btn manual-verify-btn-success"
                disabled={isCheckingIn}
                onClick={handleConfirmCheckIn}
              >
                <CheckCircle2 size={16} />
                {isCheckingIn ? "Marking Present..." : "Confirm Check-in"}
              </button>
            </div>
          )}
        </div>
      )}

      {result && (
        <CheckInResult
          result={result}
          resetLabel="Verify Another ID"
          onReset={() => {
            setResult(null);
            setRecord(null);
            setRegistrationId("");
          }}
        />
      )}
    </div>
  );
}

export default ManualVerification;
