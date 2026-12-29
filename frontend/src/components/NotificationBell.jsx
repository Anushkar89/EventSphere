import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { formatDateTime } from "../services/eventService";
import {
  fetchNotifications,
  markAllNotificationsReadRequest,
  markNotificationReadRequest,
} from "../services/notificationService";
import "./NotificationBell.css";

function NotificationBell() {
  const wrapRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [reloadCounter, setReloadCounter] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await fetchNotifications({ limit: 15 });
        if (active) {
          setNotifications(data.notifications || []);
          setUnreadCount(Number(data.unreadCount || 0));
        }
      } catch {
        return;
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [reloadCounter, open]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleMarkRead = async (item) => {
    if (item.isRead) {
      return;
    }
    try {
      await markNotificationReadRequest(item.id);
      setReloadCounter((prev) => prev + 1);
    } catch {
      return;
    }
  };

  const handleMarkAll = async () => {
    try {
      await markAllNotificationsReadRequest();
      setReloadCounter((prev) => prev + 1);
    } catch {
      return;
    }
  };

  return (
    <div className="notif-wrap" ref={wrapRef}>
      <button
        type="button"
        className="notif-trigger"
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Bell size={17} />
        {unreadCount > 0 && (
          <span className="notif-badge">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="notif-dropdown" role="menu">
          <div className="notif-head">
            <strong>Notifications</strong>
            {unreadCount > 0 && (
              <button
                type="button"
                className="notif-readall-btn"
                onClick={handleMarkAll}
              >
                Mark all read
              </button>
            )}
          </div>
          <div className="notif-list">
            {notifications.length === 0 ? (
              <div className="notif-empty">No notifications yet.</div>
            ) : (
              notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`notif-item${item.isRead ? "" : " unread"}`}
                  onClick={() => handleMarkRead(item)}
                >
                  <strong>{item.title}</strong>
                  <p>{item.message}</p>
                  <span>{formatDateTime(item.createdAt)}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
