import { Component, type ReactNode } from "react";
import { AlertCircle } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import styles from "./ErrorScreen.module.css";

/** Shown instead of a blank page when the page breaks. */
export default class ErrorScreen extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  override render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main role="alert" className={styles.screen}>
        <EmptyState
          icon={<AlertCircle size={28} />}
          title="This page didn't open"
          description="Something went wrong. Your saved words are still there."
          action={
            <button className={styles.button} onClick={() => window.location.reload()}>
              Open it again
            </button>
          }
        />
      </main>
    );
  }
}
