import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertCircle } from "lucide-react";
import {
  fetchOrganizerAnalytics,
  getEventErrorMessage,
} from "../services/eventService";

function OrganizerAnalyticsPanel({ scope = "mine" }) {
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      setIsLoading(true);
      setError("");
      try {
        const res = await fetchOrganizerAnalytics(scope);
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(getEventErrorMessage(err, "Unable to load analytics."));
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [scope]);

  if (isLoading) {
    return <div className="organizer-empty">Loading analytics...</div>;
  }

  if (error) {
    return (
      <div className="organizer-empty" role="alert">
        <AlertCircle size={28} color="#b44332" />
        <p>{error}</p>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div className="organizer-stats-grid" style={{ marginTop: 0 }}>
        <div className="organizer-stat-card">
          <span className="organizer-stat-label">Capacity Used</span>
          <span className="organizer-stat-value">
            {data.summary.overallUtilization}%
          </span>
        </div>
        <div className="organizer-stat-card">
          <span className="organizer-stat-label">Confirmed</span>
          <span className="organizer-stat-value">
            {data.summary.totalConfirmed}
          </span>
        </div>
        <div className="organizer-stat-card">
          <span className="organizer-stat-label">Waitlisted</span>
          <span className="organizer-stat-value">
            {data.summary.totalWaitlisted}
          </span>
        </div>
        <div className="organizer-stat-card">
          <span className="organizer-stat-label">Attendance Rate</span>
          <span className="organizer-stat-value">
            {data.summary.overallAttendanceRate}%
          </span>
        </div>
      </div>

      <div
        style={{
          background: "#ffffff",
          border: "1px solid #ece8de",
          borderRadius: "16px",
          padding: "22px",
        }}
      >
        <h3
          style={{
            fontFamily: "'Playfair Display', serif",
            fontSize: "21px",
            color: "#1d3553",
            marginBottom: "14px",
          }}
        >
          14-Day Registration & Attendance Trend
        </h3>
        <div style={{ width: "100%", height: "260px" }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.trend}>
              <CartesianGrid strokeDasharray="3 3" stroke="#ece8de" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11, fill: "#65758a" }}
                tickFormatter={(v) => v.slice(5)}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "#65758a" }}
              />
              <Tooltip />
              <Legend />
              <Bar
                dataKey="registrations"
                name="Registrations"
                fill="#d78c39"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="check_ins"
                name="Check-ins"
                fill="#1d3553"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div
        style={{
          background: "#ffffff",
          border: "1px solid #ece8de",
          borderRadius: "16px",
          padding: "22px",
        }}
      >
        <h3
          style={{
            fontFamily: "'Playfair Display', serif",
            fontSize: "21px",
            color: "#1d3553",
            marginBottom: "14px",
          }}
        >
          Event Performance
        </h3>
        {data.eventPerformance.length === 0 ? (
          <div className="organizer-empty">No events to analyze yet.</div>
        ) : (
          <div className="organizer-table-wrap">
            <table className="organizer-regs-table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Confirmed</th>
                  <th>Waitlist</th>
                  <th>Checked In</th>
                  <th>Capacity Used</th>
                  <th>Attendance</th>
                </tr>
              </thead>
              <tbody>
                {data.eventPerformance.map((row) => (
                  <tr key={row.id}>
                    <td className="organizer-reg-name">{row.title}</td>
                    <td>
                      {row.confirmedCount} / {row.capacity}
                    </td>
                    <td>{row.waitlistCount}</td>
                    <td>{row.checkedInCount}</td>
                    <td>{row.utilizationRate}%</td>
                    <td>{row.attendanceRate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default OrganizerAnalyticsPanel;
