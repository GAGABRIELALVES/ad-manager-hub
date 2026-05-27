import { Component, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  info: { componentStack?: string } | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null, info: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, info: null };
  }

  componentDidCatch(error: Error, info: { componentStack?: string }) {
    console.error("[ErrorBoundary] Caught error:", error);
    if (info?.componentStack) console.error("[ErrorBoundary] Component stack:", info.componentStack);
    this.setState({ info });
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      const { error, info } = this.state;
      return (
        <div
          style={{
            minHeight: "100vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
            background: "hsl(var(--background))",
            color: "hsl(var(--foreground))",
            fontFamily: "Inter, system-ui, -apple-system, sans-serif",
          }}
        >
          <div style={{ maxWidth: 720, width: "100%" }}>
            <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>
              Algo quebrou ao renderizar a aplicação.
            </h1>
            <p style={{ fontSize: 14, opacity: 0.8, marginBottom: 16 }}>
              Detalhes abaixo para diagnóstico. Se o problema persistir, copie o stack e compartilhe com o time.
            </p>
            <pre
              style={{
                fontSize: 12,
                lineHeight: 1.5,
                padding: 16,
                borderRadius: 8,
                background: "hsl(var(--muted))",
                border: "1px solid hsl(var(--border))",
                overflow: "auto",
                maxHeight: "50vh",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
              }}
            >
              <strong>{error?.name ?? "Error"}:</strong> {error?.message ?? "sem mensagem"}
              {error?.stack ? `\n\n${error.stack}` : ""}
              {info?.componentStack ? `\n\nComponent stack:${info.componentStack}` : ""}
            </pre>
            <button
              onClick={this.handleReload}
              style={{
                marginTop: 16,
                padding: "8px 16px",
                fontSize: 14,
                fontWeight: 600,
                borderRadius: 8,
                border: "1px solid hsl(var(--border))",
                background: "hsl(var(--primary))",
                color: "hsl(var(--primary-foreground))",
                cursor: "pointer",
              }}
            >
              Recarregar
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
