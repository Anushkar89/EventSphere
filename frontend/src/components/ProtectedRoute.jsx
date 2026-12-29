import { Link, Navigate, useLocation } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "../context/useAuth";

function ProtectedRoute({ allowedRoles, children }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#faf8f2",
          color: "#1d3553",
          fontWeight: 600,
        }}
      >
        Verifying your session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (
    Array.isArray(allowedRoles) &&
    allowedRoles.length > 0 &&
    !allowedRoles.includes(user.role)
  ) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          background: "#faf8f2",
          color: "#182b43",
          textAlign: "center",
          gap: "12px",
        }}
      >
        <ShieldAlert size={40} color="#bd792d" />
        <h1 style={{ fontFamily: "'Playfair Display', serif", color: "#1d3553" }}>
          Access restricted
        </h1>
        <p style={{ maxWidth: "440px", color: "#65758a", lineHeight: 1.6 }}>
          Your account role does not have permission to view this page.
        </p>
        <Link
          to="/dashboard"
          style={{
            marginTop: "8px",
            background: "#1d3553",
            color: "#ffffff",
            padding: "12px 20px",
            borderRadius: "8px",
            fontWeight: 700,
            fontSize: "14px",
          }}
        >
          Back to Account
        </Link>
      </div>
    );
  }

  return children;
}

export default ProtectedRoute;
