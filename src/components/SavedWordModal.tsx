import WordCard from "@/components/WordCard";
import WordModal from "@/components/WordModal";
import { useWordLookup } from "@/hooks/useWordLookup";
import styles from "@/pages/SavedPage.module.css";

/** A saved word's full card, or why it couldn't be loaded. */
export default function SavedWordModal({ word, onClose }: { word: string | null; onClose: () => void }) {
  const { data, isLoading, error } = useWordLookup(word ?? undefined);
  const entry = data?.[0];

  return (
    <WordModal isOpen={!!word} onClose={onClose} label={word ?? "Word"}>
      {isLoading && (
        <div className={styles.modalLoading}>
          <div className={styles.spinner} />
        </div>
      )}
      {error && (
        <p className={styles.modalError} role="alert">
          {error.message}
        </p>
      )}
      {entry && <WordCard entry={entry} />}
    </WordModal>
  );
}
