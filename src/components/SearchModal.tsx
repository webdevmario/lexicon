import { useState, useCallback, useRef } from "react";
import { Search, X, AlertCircle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useWordLookup } from "@/hooks/useWordLookup";
import WordCard from "@/components/WordCard";
import { useDialog } from "@/hooks/useDialog";
import styles from "./SearchModal.module.css";

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialWord?: string;
}

export default function SearchModal({ isOpen, onClose, initialWord = "" }: SearchModalProps) {
  const panel = useDialog(isOpen, onClose);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className={styles.overlay}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
        >
          <motion.div
            className={styles.panel}
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label="Look up a word"
            initial={{ opacity: 0, y: -20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <SearchPanel key={initialWord} initialWord={initialWord} onClose={onClose} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Search input + results. Keyed by initialWord, so state resets each time it opens. */
function SearchPanel({ initialWord, onClose }: { initialWord: string; onClose: () => void }) {
  const [query, setQuery] = useState(initialWord);
  const [activeWord, setActiveWord] = useState(initialWord);
  const inputRef = useRef<HTMLInputElement>(null);
  const { data, isLoading, error, refetch } = useWordLookup(activeWord);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = query.trim();
      if (!trimmed) inputRef.current?.focus();
      else if (trimmed === activeWord && error) void refetch();
      else setActiveWord(trimmed);
    },
    [query, activeWord, error, refetch],
  );

  const handleClear = useCallback(() => {
    setQuery("");
    setActiveWord("");
    inputRef.current?.focus();
  }, []);

  return (
    <>
      {/* Search input area */}
      <form className={styles.searchBar} onSubmit={handleSubmit}>
        <button className={styles.searchIcon} type="submit" aria-label="Search">
          <Search size={20} />
        </button>
        <input
          ref={inputRef}
          type="text"
          enterKeyHint="search"
          className={styles.input}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Look up a word…"
          aria-label="Word"
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
        />
        {query && (
          <button type="button" className={styles.clearBtn} onClick={handleClear} aria-label="Clear">
            <X size={18} />
          </button>
        )}
        <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close search">
          <span className={styles.closeBtnLabel}>Esc</span>
          <span className={styles.closeBtnLabelTouch}>Cancel</span>
        </button>
      </form>

      {/* Results */}
      <div key={activeWord} className={styles.results}>
        {!activeWord && !isLoading && (
          <div className={styles.hint}>
            <span className={styles.hintText}>Press Enter or tap the search icon.</span>
          </div>
        )}

        {isLoading && (
          <div className={styles.loadingWrap}>
            <div className={styles.spinner} />
          </div>
        )}

        {error && (
          <div className={styles.errorWrap} role="alert">
            <AlertCircle size={20} strokeWidth={2} />
            <span>{error.message}</span>
          </div>
        )}

        {data && data.map((entry, i) => <WordCard key={`${entry.word}-${i}`} entry={entry} />)}
      </div>
    </>
  );
}
