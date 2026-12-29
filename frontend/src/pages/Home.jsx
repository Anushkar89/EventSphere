import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  GraduationCap,
  Menu,
  Music,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trophy,
  Users,
  X,
} from "lucide-react";
import EventCard from "../components/EventCard";
import NotificationBell from "../components/NotificationBell";
import { useAuth } from "../context/useAuth";
import {
  fetchPublishedEventsPage,
  getEventErrorMessage,
  SORT_OPTIONS,
} from "../services/eventService";
import "./Home.css";

const categories = [
  { name: "All Events", icon: Sparkles },
  { name: "Technology", icon: GraduationCap },
  { name: "Business", icon: BriefcaseBusiness },
  { name: "Music", icon: Music },
  { name: "Competitions", icon: Trophy },
];

function Home() {
  const { user, isAuthenticated } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [category, setCategory] = useState("All Events");
  const [sort, setSort] = useState("date_asc");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [events, setEvents] = useState([]);
  const [isLoadingEvents, setIsLoadingEvents] = useState(true);
  const [eventsError, setEventsError] = useState("");
  const [reloadCounter, setReloadCounter] = useState(0);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setIsLoadingEvents(true);
      setEventsError("");
      try {
        const params = { sort, page, limit: 6 };
        if (category !== "All Events") {
          params.category = category;
        }
        if (activeSearch) {
          params.search = activeSearch;
        }
        if (locationFilter.trim()) {
          params.location = locationFilter.trim();
        }
        if (dateFrom) {
          params.dateFrom = dateFrom;
        }
        if (dateTo) {
          params.dateTo = dateTo;
        }
        const result = await fetchPublishedEventsPage(params);
        if (active) {
          setEvents(result.events);
          setPagination(result.pagination);
        }
      } catch (error) {
        if (active) {
          setEventsError(
            getEventErrorMessage(error, "Unable to load events right now.")
          );
          setEvents([]);
        }
      } finally {
        if (active) {
          setIsLoadingEvents(false);
        }
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [category, activeSearch, locationFilter, dateFrom, dateTo, sort, page, reloadCounter]);

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    setPage(1);
    setActiveSearch(searchInput.trim());
  };

  const canManageEvents =
    user?.role === "ORGANIZER" || user?.role === "ADMIN";
  const isParticipant = user?.role === "PARTICIPANT";
  const isVolunteer = user?.role === "VOLUNTEER";
  const isAdmin = user?.role === "ADMIN";

  return (
    <div className="home-page">
      <nav className="navbar">
        <Link to="/" className="brand">
          <span className="brand-icon"><CalendarDays size={21} /></span>
          <span>Event<span>Sphere</span></span>
        </Link>

        <button
          type="button"
          className="menu-toggle"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X /> : <Menu />}
        </button>

        <div className={`nav-links ${menuOpen ? "active" : ""}`}>
          <a href="#explore" onClick={() => setMenuOpen(false)}>Explore</a>
          <a href="#about" onClick={() => setMenuOpen(false)}>About</a>
          {isAuthenticated ? (
            <>
              {canManageEvents && (
                <Link to="/organizer" onClick={() => setMenuOpen(false)}>
                  Manage Events
                </Link>
              )}
              {isParticipant && (
                <Link to="/participant" onClick={() => setMenuOpen(false)}>
                  My Registrations
                </Link>
              )}
              {isVolunteer && (
                <Link to="/volunteer" onClick={() => setMenuOpen(false)}>
                  Check-in
                </Link>
              )}
              {isAdmin && (
                <Link to="/admin" onClick={() => setMenuOpen(false)}>
                  Admin
                </Link>
              )}
              <NotificationBell />
              <Link to="/dashboard" className="nav-button" onClick={() => setMenuOpen(false)}>
                Account <ArrowRight size={16} />
              </Link>
            </>
          ) : (
            <>
              <Link to="/login">Sign in</Link>
              <Link to="/register" className="nav-button">
                Get Started <ArrowRight size={16} />
              </Link>
            </>
          )}
        </div>
      </nav>

      <main>
        <section className="hero">
          <div className="hero-content">
            <div className="eyebrow">
              <Sparkles size={15} /> YOUR NEXT EXPERIENCE STARTS HERE
            </div>

            <h1>
              Discover events.
              <br />
              <span>Experience more.</span>
            </h1>

            <p>
              Explore exciting events, connect with people who share your
              interests, and create unforgettable experiences.
            </p>

            <div className="hero-actions">
              <a href="#explore" className="primary-button">
                Explore Events <ArrowRight size={18} />
              </a>
              <Link
                to={isAuthenticated ? "/dashboard" : "/register"}
                className="secondary-button"
              >
                {isAuthenticated ? "Open Account" : "Join EventSphere"}
              </Link>
            </div>

            <div className="hero-stats">
              <div><Users size={19} /><span>One platform, endless connections</span></div>
              <div><ShieldCheck size={19} /><span>Organised event registration</span></div>
            </div>
          </div>

          <div className="hero-visual">
            <div className="visual-card visual-main">
              <div className="visual-tag">THE EXPERIENCE</div>
              <div className="visual-illustration">
                <CalendarDays size={90} strokeWidth={1} />
                <Sparkles className="sparkle-one" size={30} />
                <Sparkles className="sparkle-two" size={22} />
              </div>
              <div className="visual-bottom">
                <span>Discover something new.</span>
                <ArrowRight size={20} />
              </div>
            </div>
            <div className="floating-card">
              <Ticket size={22} />
              <div>
                <strong>Your next event</strong>
                <span>Is waiting for you</span>
              </div>
            </div>
          </div>
        </section>

        <section className="explore-section" id="explore">
          <div className="section-heading">
            <div>
              <span className="section-label">FIND YOUR EXPERIENCE</span>
              <h2>Explore events</h2>
              <p>Find opportunities to learn, connect and participate.</p>
            </div>
            <select
              className="sort-select"
              aria-label="Sort published events"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <form className="search-container" onSubmit={handleSearchSubmit}>
            <Search size={21} />
            <input
              type="text"
              placeholder="Search events by name, venue, location, or keyword..."
              value={searchInput}
              onChange={(e) => {
                const value = e.target.value;
                setSearchInput(value);
                if (!value.trim() && activeSearch) {
                  setActiveSearch("");
                }
              }}
            />
            <button type="submit">Search</button>
          </form>

          <div className="category-list">
            {categories.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  type="button"
                  key={item.name}
                  className={category === item.name ? "category active" : "category"}
                  onClick={() => {
                    setCategory(item.name);
                    setPage(1);
                  }}
                >
                  <Icon size={17} />
                  {item.name}
                </button>
              );
            })}
          </div>

          <div
            style={{
              marginTop: "16px",
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
              gap: "10px",
            }}
          >
            <input
              type="text"
              aria-label="Filter by location"
              placeholder="Filter by city or venue..."
              value={locationFilter}
              onChange={(e) => {
                setLocationFilter(e.target.value);
                setPage(1);
              }}
              style={{
                height: "42px",
                border: "1px solid #e2ddd2",
                borderRadius: "9px",
                padding: "0 12px",
                background: "#ffffff",
                color: "#1d3553",
              }}
            />
            <input
              type="date"
              aria-label="Start date from"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              style={{
                height: "42px",
                border: "1px solid #e2ddd2",
                borderRadius: "9px",
                padding: "0 12px",
                background: "#ffffff",
                color: "#1d3553",
              }}
            />
            <input
              type="date"
              aria-label="Start date to"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              style={{
                height: "42px",
                border: "1px solid #e2ddd2",
                borderRadius: "9px",
                padding: "0 12px",
                background: "#ffffff",
                color: "#1d3553",
              }}
            />
            {(locationFilter || dateFrom || dateTo || activeSearch || category !== "All Events") && (
              <button
                type="button"
                className="retry-button"
                style={{ marginTop: 0, height: "42px" }}
                onClick={() => {
                  setLocationFilter("");
                  setDateFrom("");
                  setDateTo("");
                  setSearchInput("");
                  setActiveSearch("");
                  setCategory("All Events");
                  setPage(1);
                }}
              >
                Clear Filters
              </button>
            )}
          </div>

          {isLoadingEvents && (
            <div className="empty-events">
              <div className="empty-icon"><CalendarDays size={32} /></div>
              <h3>Loading published events...</h3>
              <p>Fetching the latest events from EventSphere.</p>
            </div>
          )}

          {!isLoadingEvents && eventsError && (
            <div className="empty-events" role="alert">
              <div className="empty-icon"><AlertCircle size={32} /></div>
              <h3>Unable to load events</h3>
              <p>{eventsError}</p>
              <button
                type="button"
                className="retry-button"
                onClick={() => setReloadCounter((prev) => prev + 1)}
              >
                Try Again
              </button>
            </div>
          )}

          {!isLoadingEvents && !eventsError && events.length === 0 && (
            <div className="empty-events">
              <div className="empty-icon"><CalendarDays size={32} /></div>
              <h3>
                {activeSearch || category !== "All Events"
                  ? "No matching published events"
                  : "Something exciting is coming!"}
              </h3>
              <p>
                {activeSearch || category !== "All Events"
                  ? "Try clearing your search keyword or selecting another category."
                  : "Events published by organisers will appear here."}
              </p>
              <span>Selected category: {category}</span>
            </div>
          )}

          {!isLoadingEvents && !eventsError && events.length > 0 && (
            <>
              <div className="events-grid">
                {events.map((eventItem) => (
                  <EventCard key={eventItem.id} event={eventItem} />
                ))}
              </div>
              {pagination.totalPages > 1 && (
                <div
                  style={{
                    marginTop: "28px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "12px",
                    fontSize: "13.5px",
                    color: "#546478",
                  }}
                >
                  <button
                    type="button"
                    className="retry-button"
                    style={{ marginTop: 0 }}
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </button>
                  <span>
                    Page {pagination.page} of {pagination.totalPages} ({pagination.total} events)
                  </span>
                  <button
                    type="button"
                    className="retry-button"
                    style={{ marginTop: 0 }}
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        <section className="about-section" id="about">
          <span className="section-label">WHY EVENTSPHERE?</span>
          <h2>Everything events. One platform.</h2>
          <div className="feature-grid">
            <div className="feature-card">
              <CalendarDays size={27} />
              <h3>Discover</h3>
              <p>Find workshops, seminars, conferences and competitions in one place.</p>
            </div>
            <div className="feature-card">
              <Ticket size={27} />
              <h3>Register</h3>
              <p>Register for events and receive a unique digital entry pass.</p>
            </div>
            <div className="feature-card">
              <ShieldCheck size={27} />
              <h3>Verify</h3>
              <p>Enjoy organised entry verification and attendance management.</p>
            </div>
          </div>
        </section>

        <section className="organizer-cta">
          <div>
            <span className="section-label">FOR EVENT ORGANISERS</span>
            <h2>Bring your events to life.</h2>
            <p>Create events, manage registrations and track attendance in one place.</p>
          </div>
          <Link
            to={canManageEvents ? "/organizer" : "/login"}
            className="primary-button"
          >
            {canManageEvents ? "Manage Events" : "Get Started"}{" "}
            <ArrowRight size={18} />
          </Link>
        </section>
      </main>

      <footer className="footer">
        <Link to="/" className="brand">
          <span className="brand-icon"><CalendarDays size={20} /></span>
          <span>Event<span>Sphere</span></span>
        </Link>
        <p>Discover events. Register. Participate.</p>
        <span>© 2026 EventSphere. All rights reserved.</span>
      </footer>
    </div>
  );
}

export default Home;
