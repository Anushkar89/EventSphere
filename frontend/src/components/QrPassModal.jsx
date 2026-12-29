import { useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  Download,
  Hash,
  MapPin,
  User,
  X,
} from "lucide-react";
import { formatDateTime } from "../services/eventService";
import {
  downloadTicketPdf,
  fetchPassById,
  generatePassRequest,
  getPassErrorMessage,
  PASS_STATUS_LABELS,
} from "../services/passService";
import "./QrPassModal.css";

function QrPassModal({ registrationId, existingPassId = null, onClose, onPassReady }) {
  const [pass, setPass] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloadError, setDownloadError] = useState("");
  const [isDownloading, setIsDownloading] = useState(false);
  const [reloadCounter, setReloadCounter] = useState(0);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    let active = true;

    const loadPass = async () => {
      setIsLoading(true);
      setError("");
      setDownloadError("");
      try {
        let loadedPass;
        if (existingPassId) {
          loadedPass = await fetchPassById(existingPassId);
        } else {
          const result = await generatePassRequest(registrationId);
          loadedPass = result.pass;
        }
        if (active) {
          setPass(loadedPass);
          if (onPassReady) {
            onPassReady(loadedPass);
          }
        }
      } catch (err) {
        const message = await getPassErrorMessage(
          err,
          "Unable to load your QR entry pass."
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

    loadPass();

    return () => {
      active = false;
    };
  }, [registrationId, existingPassId, reloadCounter, onPassReady]);

  const handleDownload = async () => {
    if (!pass) {
      return;
    }
    setIsDownloading(true);
    setDownloadError("");
    try {
      await downloadTicketPdf(pass.id, pass.passCode);
    } catch (err) {
      const message = await getPassErrorMessage(
        err,
        "Unable to download PDF ticket. Please try again."
      );
      setDownloadError(message);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div
      className="qr-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-pass-modal-title"
      onClick={onClose}
    >
      <div
        className="qr-modal-dialog"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="qr-modal-header">
          <div className="qr-modal-brand">
            <span className="qr-modal-brand-icon">
              <CalendarDays size={18} />
            </span>
            <div>
              <strong>
                Event<span>Sphere</span>
              </strong>
              <small>Digital Entry Pass</small>
            </div>
          </div>
          <button
            type="button"
            className="qr-modal-close"
            aria-label="Close QR pass dialog"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="qr-modal-body">
          {isLoading && (
            <div className="qr-modal-state">
              <p>Preparing your secure QR pass...</p>
            </div>
          )}

          {!isLoading && error && (
            <div className="qr-modal-state" role="alert">
              <AlertCircle size={34} color="#b44332" />
              <h3>Pass Unavailable</h3>
              <p>{error}</p>
              <div className="qr-modal-actions">
                <button
                  type="button"
                  className="qr-modal-download-btn"
                  onClick={() => setReloadCounter((prev) => prev + 1)}
                >
                  Try Again
                </button>
                <button
                  type="button"
                  className="qr-modal-secondary-btn"
                  onClick={onClose}
                >
                  Close
                </button>
              </div>
            </div>
          )}

          {!isLoading && !error && pass && (
            <>
              <div className="qr-modal-top-meta">
                <span
                  className={`pass-status-pill pass-status-${pass.status.toLowerCase()}`}
                >
                  {PASS_STATUS_LABELS[pass.status] || pass.status}
                </span>
                <span className="qr-modal-passcode">{pass.passCode}</span>
              </div>

              <h2 id="qr-pass-modal-title" className="qr-modal-title">
                {pass.event.title}
              </h2>

              {pass.qrCodeDataUrl ? (
                <div className="qr-modal-qr-frame">
                  <img
                    src={pass.qrCodeDataUrl}
                    alt={`QR entry pass for ${pass.event.title}`}
                    className="qr-modal-qr-img"
                  />
                  <span className="qr-modal-qr-caption">
                    Scan at entrance for check-in
                  </span>
                </div>
              ) : (
                <div className="qr-modal-error" role="alert">
                  <AlertCircle size={17} />
                  <span>
                    QR code is unavailable because this pass is not active.
                  </span>
                </div>
              )}

              <div className="qr-modal-details">
                <div className="qr-modal-detail-row">
                  <User size={16} />
                  <div>
                    <span className="qr-modal-detail-label">Participant</span>
                    <span className="qr-modal-detail-value">
                      {pass.participantName}
                    </span>
                  </div>
                </div>
                <div className="qr-modal-detail-row">
                  <CalendarDays size={16} />
                  <div>
                    <span className="qr-modal-detail-label">Date & Time</span>
                    <span className="qr-modal-detail-value">
                      {formatDateTime(pass.event.startTime)}
                    </span>
                  </div>
                </div>
                <div className="qr-modal-detail-row">
                  <MapPin size={16} />
                  <div>
                    <span className="qr-modal-detail-label">Venue</span>
                    <span className="qr-modal-detail-value">
                      {pass.event.venue}
                      {pass.event.location ? ` · ${pass.event.location}` : ""}
                    </span>
                  </div>
                </div>
                <div className="qr-modal-detail-row">
                  <Hash size={16} />
                  <div>
                    <span className="qr-modal-detail-label">Registration ID</span>
                    <span className="qr-modal-detail-value qr-modal-mono">
                      {pass.registrationId}
                    </span>
                  </div>
                </div>
              </div>

              {downloadError && (
                <div className="qr-modal-error" role="alert">
                  <AlertCircle size={17} />
                  <span>{downloadError}</span>
                </div>
              )}

              <div className="qr-modal-actions">
                {pass.status !== "REVOKED" && (
                  <button
                    type="button"
                    className="qr-modal-download-btn"
                    disabled={isDownloading}
                    onClick={handleDownload}
                  >
                    <Download size={16} />
                    {isDownloading ? "Generating PDF..." : "Download PDF Ticket"}
                  </button>
                )}
                <button
                  type="button"
                  className="qr-modal-secondary-btn"
                  onClick={onClose}
                >
                  Close
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default QrPassModal;
