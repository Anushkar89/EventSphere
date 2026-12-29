import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  QrCode,
  Settings,
  Ticket,
  Users,
} from "lucide-react";
import QrPassModal from "../components/QrPassModal";
import { useAuth } from "../context/useAuth";
import {
  downloadEventCalendar,
  fetchEventById,
  formatDateTime,
  getEventErrorMessage,
  resolvePosterUrl,
  STATUS_LABELS,
} from "../services/eventService";
import {
  cancelRegistrationRequest,
  fetchMyRegistrations,
  getRegistrationErrorMessage,
  registerForEventRequest,
  REGISTRATION_STATUS_LABELS,
} from "../services/registrationService";
import "../components/EventCard.css";
import "./EventDetails.css";

function EventDetails() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const [event, setEvent] = useState(null);
  const [myRegistration, setMyRegistration] = useState(null);
  const [deadlinePassed, setDeadlinePassed] = useState(false);
  const [eventStarted, setEventStarted] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [imageError, setImageError] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [reloadCounter, setReloadCounter] = useState(0);

  const handlePassReady = useCallback((loadedPass) => {
    setMyRegistration((prev) =>
      prev && prev.id === loadedPass.registrationId
        ? {
            ...prev,
            pass: {
              id: loadedPass.id,
              passCode: loadedPass.passCode,
              status: loadedPass.status,
              issuedAt: loadedPass.issuedAt,
              revokedAt: loadedPass.revokedAt,
            },
          }
        : prev
    );
  }, []);

  useEffect(() => {
    if (authLoading) {
      return;
    }

    let active = true;

    const loadEvent = async () => {
      setIsLoading(true);
      setError("");
      setImageError(false);

      try {
        const data = await fetchEventById(id);
        let existingRegistration = null;

        if (user?.role === "PARTICIPANT") {
          try {
            const mine = await fetchMyRegistrations();
            existingRegistration =
              mine.registrations.find((reg) => reg.eventId === id) || null;
          } catch {
            existingRegistration = null;
          }
        }

        if (active) {
          const nowMs = Date.now();
          setEvent(data);
          setMyRegistration(existingRegistration);
          setDeadlinePassed(
            Boolean(data?.registrationDeadline) &&
              new Date(data.registrationDeadline).getTime() < nowMs
          );
          setEventStarted(
            Boolean(data?.startTime) &&
              new Date(data.startTime).getTime() <= nowMs
          );
        }
      } catch (err) {
        if (active) {
          setError(
            getEventErrorMessage(err, "Unable to load event details.")
          );
          setEvent(null);
          setMyRegistration(null);
          setDeadlinePassed(false);
          setEventStarted(false);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    loadEvent();

    return () => {
      active = false;
    };
  }, [id, authLoading, user?.role, user?.id, reloadCounter]);

  const canManage =
    Boolean(user && event) &&
    (user.role === "ADMIN" ||
      (user.role === "ORGANIZER" && event.organizerId === user.id));

  const isParticipant = user?.role === "PARTICIPANT";
  const isOrganizerOrVolunteer =
    user?.role === "ORGANIZER" || user?.role === "VOLUNTEER";

  const availableSeats = event
    ? Math.max(0, event.availableSeats ?? event.capacity - event.registeredCount)
    : 0;
  const isFull = Boolean(event) && availableSeats === 0;
  const isOpenForRegistration =
    Boolean(event) &&
    event.status === "PUBLISHED" &&
    !eventStarted &&
    !deadlinePassed;
  const resolvedPoster = resolvePosterUrl(event?.posterUrl);

  const handleRegister = async () => {
    if (!isAuthenticated) {
      navigate("/login", { state: { from: location } });
      return;
    }

    setIsRegistering(true);
    setFeedback(null);
    try {
      const result = await registerForEventRequest(event.id);
      setMyRegistration(result.registration);
      setEvent((prev) =>
        prev
          ? {
              ...prev,
              registeredCount: result.registration.event.registeredCount,
              availableSeats: result.registration.event.availableSeats,
            }
          : prev
      );
      setFeedback({
        type: "success",
        message:
          result.message ||
          "You are registered for this event. Your registration ID is shown below.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: getRegistrationErrorMessage(
          err,
          "Unable to complete your registration."
        ),
      });
      setReloadCounter((prev) => prev + 1);
    } finally {
      setIsRegistering(false);
    }
  };

  const handleCancelRegistration = async () => {
    if (!myRegistration) {
      return;
    }

    setIsCancelling(true);
    setConfirmCancel(false);
    setFeedback(null);
    try {
      const result = await cancelRegistrationRequest(myRegistration.id);
      setMyRegistration(result.registration);
      setEvent((prev) =>
        prev
          ? {
              ...prev,
              registeredCount: result.registration.event.registeredCount,
              availableSeats: result.registration.event.availableSeats,
            }
          : prev
      );
      setFeedback({
        type: "success",
        message: result.message || "Registration cancelled successfully.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: getRegistrationErrorMessage(
          err,
          "Unable to cancel your registration."
        ),
      });
    } finally {
      setIsCancelling(false);
    }
  };

  const statusMessage = () => {
    if (!event) {
      return "";
    }
    if (event.status === "CANCELLED") {
      return "This event has been cancelled by the organiser.";
    }
    if (event.status === "DRAFT") {
      return "This event is currently a draft and visible only to you and administrators.";
    }
    if (event.status === "COMPLETED") {
      return "This event has already concluded.";
    }
    if (isParticipant && myRegistration) {
      if (myRegistration.status === "CONFIRMED") {
        return "Your registration for this event is confirmed.";
      }
      if (myRegistration.status === "WAITLISTED") {
        return `You are currently #${myRegistration.waitlistPosition || "?"} on the waitlist. You will be promoted automatically if a seat opens.`;
      }
      if (myRegistration.status === "CANCELLED") {
        return "You previously cancelled your registration for this event.";
      }
      return `Your registration status is ${myRegistration.status}.`;
    }
    if (eventStarted) {
      return "Registration is closed because this event has already started.";
    }
    if (deadlinePassed) {
      return "The registration deadline for this event has passed.";
    }
    if (isFull) {
      return "This event is currently full. Join the waitlist to be promoted automatically if a seat opens.";
    }
    if (isOrganizerOrVolunteer) {
      return user.role === "ORGANIZER"
        ? "Organiser accounts cannot register as participants. Use your organiser workspace to manage events and view registrations."
        : "Check-in volunteer accounts cannot register as participants.";
    }
    if (user?.role === "ADMIN") {
      return "Administrator accounts cannot register as participants. You can manage this event and view its registrations.";
    }
    if (!isAuthenticated) {
      return `${availableSeats} seat${availableSeats === 1 ? "" : "s"} available. Sign in as a participant to register.`;
    }
    return `${availableSeats} seat${availableSeats === 1 ? "" : "s"} available for registration.`;
  };

  return (
    <div className="event-details-page">
      <header className="event-details-topbar">
        <Link to="/" className="event-details-brand">
          <span className="event-details-brand-icon">
            <CalendarDays size={19} />
          </span>
          <span>
            Event<span className="event-details-brand-accent">Sphere</span>
          </span>
        </Link>

        <div className="event-details-nav-actions">
          {isParticipant && (
            <Link to="/participant" className="event-details-back">
              My Registrations
            </Link>
          )}
          <Link to="/" className="event-details-back">
            <ArrowLeft size={16} />
            Back to Events
          </Link>
        </div>
      </header>

      <main className="event-details-main">
        {isLoading && (
          <div className="event-details-state">
            <p>Loading event details...</p>
          </div>
        )}

        {!isLoading && error && (
          <div className="event-details-state" role="alert">
            <AlertCircle size={36} color="#b44332" />
            <h1>Event Unavailable</h1>
            <p>{error}</p>
            <Link to="/" className="event-details-action-btn">
              <ArrowLeft size={16} />
              Return to Explore Events
            </Link>
          </div>
        )}

        {!isLoading && !error && event && (
          <article className="event-details-card">
            <div className="event-details-hero-media">
              {resolvedPoster && !imageError ? (
                <img
                  src={resolvedPoster}
                  alt={event.title}
                  className="event-details-hero-img"
                  onError={() => setImageError(true)}
                />
              ) : (
                <div className="event-details-hero-fallback">
                  <CalendarDays size={64} strokeWidth={1.25} />
                  <span>{event.category}</span>
                </div>
              )}
            </div>

            <div className="event-details-content">
              <div className="event-details-badges">
                <span className="event-details-category">{event.category}</span>
                <span
                  className={`event-status-badge event-status-${event.status.toLowerCase()}`}
                >
                  {STATUS_LABELS[event.status] || event.status}
                </span>
                {event.status === "PUBLISHED" && (
                  <span
                    className={`event-availability-badge${isFull ? " full" : ""}`}
                  >
                    {isFull
                      ? "Sold Out"
                      : `${availableSeats} seat${availableSeats === 1 ? "" : "s"} left`}
                  </span>
                )}
              </div>

              <h1 className="event-details-title">{event.title}</h1>
              {event.organizerName && (
                <p className="event-details-organizer">
                  Hosted by <strong>{event.organizerName}</strong>
                </p>
              )}

              <div className="event-details-grid">
                <div className="event-details-info-box">
                  <CalendarDays size={19} />
                  <div>
                    <span className="event-details-info-label">Schedule</span>
                    <span className="event-details-info-value">
                      {formatDateTime(event.startTime)}
                      <br />
                      to {formatDateTime(event.endTime)}
                    </span>
                  </div>
                </div>

                <div className="event-details-info-box">
                  <MapPin size={19} />
                  <div>
                    <span className="event-details-info-label">
                      Venue & Location
                    </span>
                    <span className="event-details-info-value">
                      {event.venue}
                      {event.location ? (
                        <>
                          <br />
                          {event.location}
                        </>
                      ) : null}
                    </span>
                  </div>
                </div>

                <div className="event-details-info-box">
                  <Users size={19} />
                  <div>
                    <span className="event-details-info-label">
                      Capacity & Availability
                    </span>
                    <span className="event-details-info-value">
                      {event.registeredCount} / {event.capacity} seats registered
                      <br />
                      {availableSeats} seat{availableSeats === 1 ? "" : "s"} available
                    </span>
                  </div>
                </div>

                <div className="event-details-info-box">
                  <Clock size={19} />
                  <div>
                    <span className="event-details-info-label">
                      Registration Deadline
                    </span>
                    <span className="event-details-info-value">
                      {event.registrationDeadline
                        ? formatDateTime(event.registrationDeadline)
                        : "Open until event start"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="event-details-description">
                <h2>About this event</h2>
                <p>
                  {event.description
                    ? event.description
                    : "The organiser has not added a detailed description for this event yet."}
                </p>
              </div>

              {feedback && (
                <div
                  className={`event-details-feedback event-details-feedback-${feedback.type}`}
                  role={feedback.type === "error" ? "alert" : "status"}
                >
                  {feedback.type === "error" ? (
                    <AlertCircle size={18} />
                  ) : (
                    <CheckCircle2 size={18} />
                  )}
                  <span>{feedback.message}</span>
                </div>
              )}

              {isParticipant && myRegistration && (
                <div className="event-details-registration-box">
                  <div className="event-details-registration-header">
                    <div>
                      <span className="event-details-reg-label">
                        Your Registration Status
                      </span>
                      <div className="event-details-reg-status-row">
                        <span
                          className={`reg-status-pill reg-status-pill-${myRegistration.status.toLowerCase()}`}
                        >
                          {REGISTRATION_STATUS_LABELS[myRegistration.status] ||
                            myRegistration.status}
                        </span>
                        <span className="event-details-reg-date">
                          Registered on{" "}
                          {formatDateTime(myRegistration.registeredAt)}
                        </span>
                      </div>
                    </div>
                    <div className="event-details-footer-actions">
                      {myRegistration.status === "CONFIRMED" &&
                        event.status !== "CANCELLED" &&
                        myRegistration.pass?.status !== "REVOKED" && (
                          <button
                            type="button"
                            className="event-details-register-btn"
                            onClick={() => setShowQrModal(true)}
                          >
                            <QrCode size={15} />
                            View QR Pass
                          </button>
                        )}
                      <Link
                        to="/participant"
                        className="event-details-secondary-btn"
                      >
                        <Ticket size={15} />
                        My Registrations
                      </Link>
                    </div>
                  </div>
                  <p className="event-details-reg-id">
                    Registration ID: <code>{myRegistration.id}</code>
                  </p>
                  {myRegistration.canCancel && !confirmCancel && (
                    <div className="event-details-reg-actions">
                      <button
                        type="button"
                        className="event-details-cancel-btn"
                        disabled={isCancelling}
                        onClick={() => setConfirmCancel(true)}
                      >
                        <Ban size={15} />
                        Cancel Registration
                      </button>
                    </div>
                  )}
                  {confirmCancel && (
                    <div className="event-details-confirm-box">
                      <span>
                        Cancel your registration for this event? Your seat will
                        be released and you cannot re-register later.
                      </span>
                      <div className="event-details-confirm-actions">
                        <button
                          type="button"
                          className="event-details-cancel-btn"
                          disabled={isCancelling}
                          onClick={handleCancelRegistration}
                        >
                          {isCancelling ? "Cancelling..." : "Confirm Cancel"}
                        </button>
                        <button
                          type="button"
                          className="event-details-secondary-btn"
                          disabled={isCancelling}
                          onClick={() => setConfirmCancel(false)}
                        >
                          Keep Registration
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="event-details-footer-bar">
                <div className="event-details-notice">
                  <Info size={18} />
                  <span>{statusMessage()}</span>
                </div>

                <div className="event-details-footer-actions">
                  <button
                    type="button"
                    className="event-details-secondary-btn"
                    onClick={() => downloadEventCalendar(event.id, event.title)}
                  >
                    <CalendarPlus size={15} />
                    Add to Calendar
                  </button>

                  {!isAuthenticated && isOpenForRegistration && (
                    <button
                      type="button"
                      className="event-details-register-btn"
                      onClick={handleRegister}
                    >
                      <Ticket size={16} />
                      {isFull ? "Sign in to Join Waitlist" : "Sign in to Register"}
                    </button>
                  )}

                  {isParticipant && !myRegistration && isOpenForRegistration && (
                    <button
                      type="button"
                      className="event-details-register-btn"
                      disabled={isRegistering}
                      onClick={handleRegister}
                    >
                      <Ticket size={16} />
                      {isRegistering
                        ? isFull
                          ? "Joining Waitlist..."
                          : "Registering..."
                        : isFull
                          ? "Join Waitlist"
                          : "Register Now"}
                    </button>
                  )}

                  {canManage && (
                    <Link to="/organizer" className="event-details-action-btn">
                      <Settings size={16} />
                      Manage Event
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </article>
        )}
      </main>

      {showQrModal && myRegistration && (
        <QrPassModal
          registrationId={myRegistration.id}
          existingPassId={myRegistration.pass?.id || null}
          onClose={() => setShowQrModal(false)}
          onPassReady={handlePassReady}
        />
      )}
    </div>
  );
}

export default EventDetails;
