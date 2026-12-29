import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Camera, CameraOff, QrCode, VideoOff } from "lucide-react";
import {
  checkInByQrRequest,
  getAttendanceErrorMessage,
} from "../services/attendanceService";
import CheckInResult from "./CheckInResult";
import "./QrScanner.css";

function QrScanner({ eventId, onCheckInSuccess }) {
  const reactId = useId();
  const containerId = `qr-reader-${reactId.replaceAll(":", "")}`;
  const scannerRef = useRef(null);
  const processingRef = useRef(false);

  const [isScanning, setIsScanning] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [result, setResult] = useState(null);
  const [fallbackToken, setFallbackToken] = useState("");

  const stopScanner = useCallback(async () => {
    const instance = scannerRef.current;
    if (!instance) {
      setIsScanning(false);
      return;
    }
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      return;
    } finally {
      scannerRef.current = null;
      setIsScanning(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      const instance = scannerRef.current;
      if (instance) {
        scannerRef.current = null;
        if (instance.isScanning) {
          instance
            .stop()
            .then(() => instance.clear())
            .catch(() => {});
        }
      }
    };
  }, []);

  const submitToken = useCallback(
    async (rawToken) => {
      const token = typeof rawToken === "string" ? rawToken.trim() : "";
      if (!token || processingRef.current) {
        return;
      }

      processingRef.current = true;
      setIsVerifying(true);
      setResult(null);
      setCameraError("");

      await stopScanner();

      try {
        const data = await checkInByQrRequest({ eventId, token });
        setResult(data);
        setFallbackToken("");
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
              "Verification failed.",
            attendance: error.response.data.attendance || null,
            registrationId: error.response.data.registrationId || null,
            passCode: error.response.data.passCode || null,
            participantName: error.response.data.participantName || null,
            eventTitle: error.response.data.eventTitle || null,
          });
        } else {
          const message = await getAttendanceErrorMessage(
            error,
            "Unable to verify QR code right now."
          );
          setResult({
            checkedIn: false,
            reason: "INVALID_TOKEN",
            message,
          });
        }
      } finally {
        setIsVerifying(false);
        processingRef.current = false;
      }
    },
    [eventId, onCheckInSuccess, stopScanner]
  );

  const startScanner = async () => {
    setCameraError("");
    setResult(null);
    setIsStarting(true);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setIsStarting(false);
      setCameraError(
        "Camera access is not supported in this browser or requires a secure (HTTPS / localhost) connection. Use manual verification below instead."
      );
      return;
    }

    try {
      await stopScanner();
      const instance = new Html5Qrcode(containerId);
      scannerRef.current = instance;

      await instance.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 220, height: 220 },
          aspectRatio: 1.0,
        },
        (decodedText) => {
          submitToken(decodedText);
        },
        () => {}
      );

      setIsScanning(true);
    } catch (err) {
      scannerRef.current = null;
      setIsScanning(false);
      const errText = String(err?.name || err?.message || err || "");
      if (/NotAllowed|Permission|denied/i.test(errText)) {
        setCameraError(
          "Camera permission was denied. Please allow camera access in your browser settings and try again, or use manual entry below."
        );
      } else if (/NotFound|device|No cameras/i.test(errText)) {
        setCameraError(
          "No camera device was detected on this computer or phone. Use manual entry below instead."
        );
      } else if (/NotReadable|in use|Could not start/i.test(errText)) {
        setCameraError(
          "Your camera is currently in use by another application. Close it and try again, or use manual entry below."
        );
      } else {
        setCameraError(
          "Unable to start the camera scanner. Please verify camera permissions or use manual entry below."
        );
      }
    } finally {
      setIsStarting(false);
    }
  };

  const handleFallbackSubmit = (event) => {
    event.preventDefault();
    if (!fallbackToken.trim()) {
      return;
    }
    submitToken(fallbackToken);
  };

  return (
    <div className="qr-scanner-panel">
      <div className="qr-scanner-head">
        <div>
          <h3>Camera QR Scanner</h3>
          <p>
            Point the camera at the participant&apos;s EventSphere QR pass to
            verify and check in.
          </p>
        </div>
        <div className="qr-scanner-controls">
          {!isScanning ? (
            <button
              type="button"
              className="qr-scanner-btn"
              disabled={isStarting || isVerifying}
              onClick={startScanner}
            >
              <Camera size={16} />
              {isStarting ? "Starting Camera..." : "Start Scanner"}
            </button>
          ) : (
            <button
              type="button"
              className="qr-scanner-btn qr-scanner-btn-stop"
              onClick={stopScanner}
            >
              <CameraOff size={16} />
              Stop Scanner
            </button>
          )}
        </div>
      </div>

      {cameraError && (
        <div className="qr-scanner-error-card" role="alert">
          <VideoOff size={20} />
          <div>
            <strong>Camera Access Unavailable</strong>
            <span>{cameraError}</span>
          </div>
        </div>
      )}

      {!result && (
        <div className="qr-scanner-viewport-wrap">
          <div id={containerId} className="qr-scanner-viewport" />
          {!isScanning && !isStarting && (
            <div className="qr-scanner-placeholder">
              <QrCode size={44} strokeWidth={1.4} />
              <strong>{isVerifying ? "Verifying pass..." : "Scanner paused"}</strong>
              <span>
                {isVerifying
                  ? "Checking pass authenticity and recording attendance."
                  : "Click Start Scanner to request camera permission and scan QR passes."}
              </span>
            </div>
          )}
        </div>
      )}

      {isScanning && (
        <p className="qr-scanner-status">
          Camera active. Hold the QR code steadily inside the frame.
        </p>
      )}

      {result && (
        <CheckInResult
          result={result}
          resetLabel="Scan Next Pass"
          onReset={() => {
            setResult(null);
            setCameraError("");
          }}
        />
      )}

      <form className="qr-scanner-fallback" onSubmit={handleFallbackSubmit}>
        <label htmlFor={`qr-fallback-${containerId}`}>
          Manual QR token fallback (if camera is unavailable)
        </label>
        <div className="qr-scanner-fallback-row">
          <input
            id={`qr-fallback-${containerId}`}
            type="text"
            className="qr-scanner-fallback-input"
            placeholder="Paste scanned QR token..."
            autoComplete="off"
            value={fallbackToken}
            onChange={(e) => setFallbackToken(e.target.value)}
          />
          <button
            type="submit"
            className="qr-scanner-btn"
            disabled={isVerifying || !fallbackToken.trim()}
          >
            {isVerifying ? "Verifying..." : "Verify & Check In"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default QrScanner;
