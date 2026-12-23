import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "react-bootstrap";
import { useBattleStore } from "../../store/battleStore";
import { useRewindStore } from "../../store/rewindStore";

interface BoundaryState {
    error: Error | null;
}

class ErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
    override state: BoundaryState = { error: null };

    static getDerivedStateFromError(error: Error | null): BoundaryState {
        return { error: error ?? new Error() };
    }

    override componentDidCatch(error: Error, info: ErrorInfo) {
        console.error("ErrorBoundary caught:", error, info);
    }

    retry = () => {
        useBattleStore.getState().resetBattle();
        useRewindStore.getState().clearRewind();
        this.setState({ error: null });
    };

    override render() {
        const { error } = this.state;
        if (!error) return this.props.children;
        return (
            <div role="alert" className="d-flex flex-column align-items-center justify-content-center" style={{ minHeight: "60vh", padding: "2rem" }}>
                <h2 className="text-danger mb-3">Something went wrong</h2>
                <p className="text-muted mb-4">{error.message ?? "An unexpected error occurred."}</p>
                <Button variant="outline-secondary" onClick={this.retry}>Try again</Button>
            </div>
        );
    }
}

export default ErrorBoundary;
