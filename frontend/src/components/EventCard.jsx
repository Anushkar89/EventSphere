import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, MapPin, Users } from "lucide-react";
import {
  formatDateTime,
  resolvePosterUrl,
  STATUS_LABELS,
} from "../services/eventService";
import "./EventCard.css";

function EventCard({ event, showStatus = false, actions = null }) {
  const [imageError, setImageError] = useState(false);
  const resolvedPoster = resolvePosterUrl(event.posterUrl);
  const showImage = Boolean(resolvedPoster) && !imageError;
  const statusClass = `event-status-badge event-status-${event.status.toLowerCase()}`;

  return (
    <article className="event-card">
      <div className="event-card-media">
        {showImage ? (
          <img
            src={resolvedPoster}
            alt={event.title}
            className="event-card-img"
            loading="lazy"
            onError={() => setImageError(true)}
          />
        ) : (
          <div className="event-card-fallback">
            <CalendarDays size={38} strokeWidth={1.5} />
            <span>{event.category}</span>
          </div>
        )}

        <div className="event-card-badges">
          <span className="event-card-category">{event.category}</span>
          {showStatus && (
            <span className={statusClass}>
              {STATUS_LABELS[event.status] || event.status}
            </span>
          )}
        </div>
      </div>

      <div className="event-card-body">
        <h3 className="event-card-title">{event.title}</h3>

        <div className="event-card-meta">
          <div className="event-card-meta-row">
            <CalendarDays size={15} />
            <span>{formatDateTime(event.startTime)}</span>
          </div>
          <div className="event-card-meta-row">
            <MapPin size={15} />
            <span>
              {event.venue}
              {event.location ? ` · ${event.location}` : ""}
            </span>
          </div>
          <div className="event-card-meta-row">
            <Users size={15} />
            <span>
              {event.registeredCount} / {event.capacity} registered ·{" "}
              {Math.max(0, event.availableSeats ?? event.capacity - event.registeredCount)} left
            </span>
          </div>
        </div>

        <div className="event-card-footer">
          <Link to={`/events/${event.id}`} className="event-card-link">
            View Details
            <ArrowRight size={15} />
          </Link>
        </div>

        {actions && <div className="event-card-actions">{actions}</div>}
      </div>
    </article>
  );
}

export default EventCard;
