import { useState } from "react";
import { AlertCircle, Save, Trash2, Upload } from "lucide-react";
import {
  EVENT_CATEGORIES,
  getEventErrorMessage,
  removeEventPosterRequest,
  resolvePosterUrl,
  toDateTimeLocalValue,
  uploadEventPosterRequest,
} from "../services/eventService";
import "./EventForm.css";

const buildInitialValues = (event) => ({
  title: event?.title || "",
  category: event?.category || EVENT_CATEGORIES[0],
  description: event?.description || "",
  venue: event?.venue || "",
  location: event?.location || "",
  startTime: toDateTimeLocalValue(event?.startTime),
  endTime: toDateTimeLocalValue(event?.endTime),
  registrationDeadline: toDateTimeLocalValue(event?.registrationDeadline),
  capacity: event?.capacity ? String(event.capacity) : "",
  posterUrl: event?.posterUrl || "",
  status: event?.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
});

function EventForm({ initialEvent = null, onSubmit, onCancel, isSubmitting }) {
  const isEditing = Boolean(initialEvent);
  const [form, setForm] = useState(() => buildInitialValues(initialEvent));
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState("");
  const [posterBusy, setPosterBusy] = useState(false);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState(
    initialEvent?.posterUrl || ""
  );

  const handlePosterFileChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file || !initialEvent?.id) {
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setApiError("Poster image must not exceed 5 MB.");
      return;
    }
    setPosterBusy(true);
    setApiError("");
    try {
      const result = await uploadEventPosterRequest(initialEvent.id, file);
      const nextUrl = result.event?.posterUrl || "";
      setPosterPreviewUrl(nextUrl);
      setForm((prev) => ({ ...prev, posterUrl: nextUrl }));
    } catch (err) {
      setApiError(
        getEventErrorMessage(err, "Unable to upload poster image.")
      );
    } finally {
      setPosterBusy(false);
      event.target.value = "";
    }
  };

  const handleRemovePoster = async () => {
    if (!initialEvent?.id) {
      setPosterPreviewUrl("");
      setForm((prev) => ({ ...prev, posterUrl: "" }));
      return;
    }
    setPosterBusy(true);
    setApiError("");
    try {
      await removeEventPosterRequest(initialEvent.id);
      setPosterPreviewUrl("");
      setForm((prev) => ({ ...prev, posterUrl: "" }));
    } catch (err) {
      setApiError(
        getEventErrorMessage(err, "Unable to remove poster image.")
      );
    } finally {
      setPosterBusy(false);
    }
  };

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
    if (apiError) {
      setApiError("");
    }
  };

  const validate = () => {
    const nextErrors = {};
    const title = form.title.trim();
    const venue = form.venue.trim();
    const location = form.location.trim();
    const capacityNum = Number(form.capacity);

    if (title.length < 3 || title.length > 200) {
      nextErrors.title = "Title must be between 3 and 200 characters.";
    }
    if (!form.category.trim()) {
      nextErrors.category = "Please select a category.";
    }
    if (form.description.trim().length > 5000) {
      nextErrors.description = "Description must not exceed 5000 characters.";
    }
    if (venue.length < 2 || venue.length > 255) {
      nextErrors.venue = "Venue must be between 2 and 255 characters.";
    }
    if (location.length < 2 || location.length > 255) {
      nextErrors.location = "Location must be between 2 and 255 characters.";
    }

    const startDate = form.startTime ? new Date(form.startTime) : null;
    const endDate = form.endTime ? new Date(form.endTime) : null;
    const deadlineDate = form.registrationDeadline
      ? new Date(form.registrationDeadline)
      : null;

    if (!startDate || Number.isNaN(startDate.getTime())) {
      nextErrors.startTime = "Please choose a valid start date and time.";
    }
    if (!endDate || Number.isNaN(endDate.getTime())) {
      nextErrors.endTime = "Please choose a valid end date and time.";
    } else if (startDate && !Number.isNaN(startDate.getTime()) && endDate <= startDate) {
      nextErrors.endTime = "End time must be after start time.";
    }
    if (form.registrationDeadline) {
      if (!deadlineDate || Number.isNaN(deadlineDate.getTime())) {
        nextErrors.registrationDeadline = "Please choose a valid deadline.";
      } else if (
        startDate &&
        !Number.isNaN(startDate.getTime()) &&
        deadlineDate > startDate
      ) {
        nextErrors.registrationDeadline =
          "Deadline must be on or before the start time.";
      }
    }

    if (
      form.capacity === "" ||
      !Number.isInteger(capacityNum) ||
      capacityNum < 1 ||
      capacityNum > 1000000
    ) {
      nextErrors.capacity =
        "Capacity must be a whole number between 1 and 1,000,000.";
    }

    const trimmedPoster = form.posterUrl.trim();
    if (trimmedPoster && !trimmedPoster.startsWith("/api/uploads/posters/")) {
      try {
        const parsed = new URL(trimmedPoster);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          nextErrors.posterUrl = "Poster URL must start with http:// or https://.";
        }
      } catch {
        nextErrors.posterUrl = "Please enter a valid poster image URL.";
      }
    }

    return nextErrors;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setApiError("");

    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    const payload = {
      title: form.title.trim(),
      category: form.category.trim(),
      description: form.description.trim(),
      venue: form.venue.trim(),
      location: form.location.trim(),
      startTime: new Date(form.startTime).toISOString(),
      endTime: new Date(form.endTime).toISOString(),
      registrationDeadline: form.registrationDeadline
        ? new Date(form.registrationDeadline).toISOString()
        : null,
      capacity: Number(form.capacity),
      posterUrl: form.posterUrl.trim() || null,
    };

    if (!isEditing) {
      payload.status = form.status;
    }

    try {
      await onSubmit(payload);
    } catch (error) {
      setApiError(
        getEventErrorMessage(
          error,
          "Unable to save event. Please review your details and try again."
        )
      );
    }
  };

  return (
    <section className="event-form-card">
      <div className="event-form-header">
        <div>
          <h2>{isEditing ? "Edit Event" : "Create New Event"}</h2>
          <p>
            {isEditing
              ? "Update your event schedule, venue, capacity, or poster image."
              : "Add your event details. You can save as a draft or publish immediately."}
          </p>
        </div>
      </div>

      <form className="event-form" onSubmit={handleSubmit} noValidate>
        <div className="event-form-grid">
          <div className="event-form-field">
            <label className="event-form-label" htmlFor="event-title">
              Event Title
            </label>
            <input
              id="event-title"
              type="text"
              className={`event-form-input${errors.title ? " event-form-input-error" : ""}`}
              placeholder="Annual Tech Summit"
              value={form.title}
              onChange={(e) => updateField("title", e.target.value)}
            />
            {errors.title && (
              <span className="event-form-error-text" role="alert">
                {errors.title}
              </span>
            )}
          </div>

          <div className="event-form-field">
            <label className="event-form-label" htmlFor="event-category">
              Category
            </label>
            <select
              id="event-category"
              className={`event-form-select${errors.category ? " event-form-input-error" : ""}`}
              value={form.category}
              onChange={(e) => updateField("category", e.target.value)}
            >
              {EVENT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
            {errors.category && (
              <span className="event-form-error-text" role="alert">
                {errors.category}
              </span>
            )}
          </div>
        </div>

        <div className="event-form-field">
          <label className="event-form-label" htmlFor="event-description">
            Description
            <span className="event-form-optional">(optional)</span>
          </label>
          <textarea
            id="event-description"
            className={`event-form-textarea${errors.description ? " event-form-input-error" : ""}`}
            placeholder="Share what attendees can expect, agenda highlights, and participation details..."
            value={form.description}
            onChange={(e) => updateField("description", e.target.value)}
          />
          {errors.description && (
            <span className="event-form-error-text" role="alert">
              {errors.description}
            </span>
          )}
        </div>

        <div className="event-form-grid">
          <div className="event-form-field">
            <label className="event-form-label" htmlFor="event-venue">
              Venue
            </label>
            <input
              id="event-venue"
              type="text"
              className={`event-form-input${errors.venue ? " event-form-input-error" : ""}`}
              placeholder="Main Auditorium, Block A"
              value={form.venue}
              onChange={(e) => updateField("venue", e.target.value)}
            />
            {errors.venue && (
              <span className="event-form-error-text" role="alert">
                {errors.venue}
              </span>
            )}
          </div>

          <div className="event-form-field">
            <label className="event-form-label" htmlFor="event-location">
              Location
            </label>
            <input
              id="event-location"
              type="text"
              className={`event-form-input${errors.location ? " event-form-input-error" : ""}`}
              placeholder="Bengaluru, India"
              value={form.location}
              onChange={(e) => updateField("location", e.target.value)}
            />
            {errors.location && (
              <span className="event-form-error-text" role="alert">
                {errors.location}
              </span>
            )}
          </div>
        </div>

        <div className="event-form-grid-three">
          <div className="event-form-field">
            <label className="event-form-label" htmlFor="event-start">
              Start Date & Time
            </label>
            <input
              id="event-start"
              type="datetime-local"
              className={`event-form-input${errors.startTime ? " event-form-input-error" : ""}`}
              value={form.startTime}
              onChange={(e) => updateField("startTime", e.target.value)}
            />
            {errors.startTime && (
              <span className="event-form-error-text" role="alert">
                {errors.startTime}
              </span>
            )}
          </div>

          <div className="event-form-field">
            <label className="event-form-label" htmlFor="event-end">
              End Date & Time
            </label>
            <input
              id="event-end"
              type="datetime-local"
              className={`event-form-input${errors.endTime ? " event-form-input-error" : ""}`}
              value={form.endTime}
              onChange={(e) => updateField("endTime", e.target.value)}
            />
            {errors.endTime && (
              <span className="event-form-error-text" role="alert">
                {errors.endTime}
              </span>
            )}
          </div>

          <div className="event-form-field">
            <label className="event-form-label" htmlFor="event-deadline">
              Registration Deadline
              <span className="event-form-optional">(optional)</span>
            </label>
            <input
              id="event-deadline"
              type="datetime-local"
              className={`event-form-input${errors.registrationDeadline ? " event-form-input-error" : ""}`}
              value={form.registrationDeadline}
              onChange={(e) =>
                updateField("registrationDeadline", e.target.value)
              }
            />
            {errors.registrationDeadline && (
              <span className="event-form-error-text" role="alert">
                {errors.registrationDeadline}
              </span>
            )}
          </div>
        </div>

        <div className="event-form-grid">
          <div className="event-form-field">
            <label className="event-form-label" htmlFor="event-capacity">
              Capacity
            </label>
            <input
              id="event-capacity"
              type="number"
              min="1"
              max="1000000"
              step="1"
              className={`event-form-input${errors.capacity ? " event-form-input-error" : ""}`}
              placeholder="150"
              value={form.capacity}
              onChange={(e) => updateField("capacity", e.target.value)}
            />
            {errors.capacity && (
              <span className="event-form-error-text" role="alert">
                {errors.capacity}
              </span>
            )}
          </div>

          <div className="event-form-field">
            <label className="event-form-label" htmlFor="event-poster">
              Poster Image URL
              <span className="event-form-optional">(optional)</span>
            </label>
            <input
              id="event-poster"
              type="text"
              className={`event-form-input${errors.posterUrl ? " event-form-input-error" : ""}`}
              placeholder="https://example.com/poster.jpg"
              value={form.posterUrl}
              onChange={(e) => {
                updateField("posterUrl", e.target.value);
                setPosterPreviewUrl(e.target.value);
              }}
            />
            {errors.posterUrl && (
              <span className="event-form-error-text" role="alert">
                {errors.posterUrl}
              </span>
            )}
          </div>
        </div>

        {isEditing && (
          <div className="event-form-field">
            <span className="event-form-label">
              Upload Poster File
              <span className="event-form-optional">
                (JPEG, PNG, WebP, GIF · max 5 MB)
              </span>
            </span>
            <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
              <label className="event-form-btn-secondary" style={{ display: "inline-flex", alignItems: "center", gap: "7px", cursor: "pointer" }}>
                <Upload size={15} />
                {posterBusy ? "Uploading..." : "Upload Image"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  disabled={posterBusy}
                  onChange={handlePosterFileChange}
                  style={{ display: "none" }}
                />
              </label>
              {posterPreviewUrl && (
                <button
                  type="button"
                  className="event-form-btn-secondary"
                  disabled={posterBusy}
                  onClick={handleRemovePoster}
                  style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "#9c2d21" }}
                >
                  <Trash2 size={14} />
                  Remove Poster
                </button>
              )}
            </div>
            {posterPreviewUrl && (
              <img
                src={resolvePosterUrl(posterPreviewUrl)}
                alt="Event poster preview"
                style={{
                  marginTop: "8px",
                  maxWidth: "280px",
                  maxHeight: "160px",
                  objectFit: "cover",
                  borderRadius: "10px",
                  border: "1px solid #e2ddd2",
                }}
              />
            )}
          </div>
        )}

        {!isEditing && (
          <div className="event-form-field">
            <label className="event-form-label" htmlFor="event-status">
              Initial Visibility
            </label>
            <select
              id="event-status"
              className="event-form-select"
              value={form.status}
              onChange={(e) => updateField("status", e.target.value)}
            >
              <option value="DRAFT">Save as Draft (private until published)</option>
              <option value="PUBLISHED">Publish Immediately</option>
            </select>
          </div>
        )}

        {apiError && (
          <div className="event-form-api-error" role="alert">
            <AlertCircle size={17} />
            <span>{apiError}</span>
          </div>
        )}

        <div className="event-form-actions">
          <button
            type="button"
            className="event-form-btn-secondary"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="event-form-btn-primary"
            disabled={isSubmitting}
          >
            <Save size={16} />
            {isSubmitting
              ? isEditing
                ? "Saving Changes..."
                : "Creating Event..."
              : isEditing
                ? "Save Changes"
                : "Create Event"}
          </button>
        </div>
      </form>
    </section>
  );
}

export default EventForm;
