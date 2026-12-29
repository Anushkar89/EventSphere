import { Component } from "react";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Application rendering error:", error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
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
            fontFamily: "'DM Sans', system-ui, sans-serif",
          }}
        >
          <h1 style={{ fontSize: "28px", marginBottom: "12px", color: "#1d3553" }}>
            Something went wrong
          </h1>
          <p style={{ maxWidth: "520px", color: "#65758a", marginBottom: "16px", lineHeight: 1.6 }}>
            EventSphere encountered a rendering error. Please reload the page or return home.
          </p>
          {this.state.error?.message && (
            <pre
              style={{
                maxWidth: "640px",
                width: "100%",
                padding: "12px 16px",
                marginBottom: "20px",
                background: "#f1eee5",
                border: "1px solid #d9d1c2",
                borderRadius: "8px",
                color: "#8a2c2c",
                fontSize: "13px",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                textAlign: "left",
              }}
            >
              {this.state.error.message}
            </pre>
          )}
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", justifyContent: "center" }}>
            <button
              type="button"
              onClick={this.handleReload}
              style={{
                background: "#1d3553",
                color: "#fff",
                border: "none",
                borderRadius: "7px",
                padding: "12px 20px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Reload Page
            </button>
            <a
              href="/"
              style={{
                border: "1px solid #d7d9d9",
                borderRadius: "7px",
                padding: "12px 20px",
                fontWeight: 700,
                color: "#1d3553",
              }}
            >
              Go Home
            </a>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
