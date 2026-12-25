import { useState, useMemo, useCallback, useEffect } from "react";
import { Heart, Search, X, Download, Trash2, ChevronRight, ChevronLeft, Pencil } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useWordStore } from "@/stores/wordStore";
import { useWordLookup } from "@/hooks/useWordLookup";
import { useListStore, type WordList } from "@/stores/listStore";
import { useSearchStore } from "@/stores/searchStore";
import EmptyState from "@/components/EmptyState";
import ImportButton from "@/components/ImportButton";
import ListsSection from "@/components/ListsSection";
import SavedWordModal from "@/components/SavedWordModal";
import styles from "./SavedPage.module.css";

/** A single row in the word list */
function WordRow({ word, onOpen }: { word: string; onOpen: () => void }) {
  const { data } = useWordLookup(word);
  const entry = data?.[0];
  const firstDef = entry?.meanings[0]?.definitions[0]?.definition;

  return (
    <motion.button
      className={styles.wordRow}
      onClick={onOpen}
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
    >
      <span className={styles.wordRowWord}>{word}</span>
      <span className={styles.wordRowDef}>{firstDef ?? ""}</span>
      <ChevronRight size={14} className={styles.wordRowChevron} />
    </motion.button>
  );
}

/** Detail view when a list is opened */
function ListDetail({ list, onBack }: { list: WordList; onBack: () => void }) {
  const { deleteList, renameList } = useListStore();
  const [modalWord, setModalWord] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(list.name);

  const startEditing = () => {
    setEditName(list.name); // It may have been renamed on another device since
    setIsEditing(true);
  };

  const handleRename = () => {
    const trimmed = editName.trim();
    if (trimmed && trimmed !== list.name) {
      renameList(list.id, trimmed);
    }
    setIsEditing(false);
  };

  const handleDelete = () => {
    if (!window.confirm(`Delete the list "${list.name}"? Saved words stay saved.`)) return;
    onBack();
    deleteList(list.id);
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <button className={styles.backBtn} onClick={onBack}>
            <ChevronLeft size={16} />
            Back
          </button>
          {isEditing ? (
            <input
              className={styles.renameInput}
              aria-label="List name"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              onBlur={handleRename}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleRename();
                if (e.key === "Escape") {
                  setEditName(list.name);
                  setIsEditing(false);
                }
              }}
              autoFocus
            />
          ) : (
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a shortcut for the pencil button
            <h2 className={styles.title} onDoubleClick={startEditing}>
              {list.name}
              <button className={styles.renameBtn} onClick={startEditing} aria-label="Rename list">
                <Pencil size={14} strokeWidth={2} />
              </button>
            </h2>
          )}
          <span className={styles.count}>
            {list.words.length} word{list.words.length !== 1 ? "s" : ""}
          </span>
        </div>
        {!list.isDefault && (
          <button className={styles.toolBtn} onClick={handleDelete}>
            <Trash2 size={14} strokeWidth={2} />
            Delete
          </button>
        )}
      </header>

      {list.words.length === 0 ? (
        <EmptyState
          icon={<Heart size={28} />}
          title="This list is empty"
          description="Add words to this list from any word card."
        />
      ) : (
        <div className={styles.wordList}>
          <AnimatePresence mode="popLayout">
            {list.words.map((word) => (
              <WordRow key={word} word={word} onOpen={() => setModalWord(word)} />
            ))}
          </AnimatePresence>
        </div>
      )}

      <SavedWordModal word={modalWord} onClose={() => setModalWord(null)} />
    </div>
  );
}

export default function SavedPage() {
  const openSearch = useSearchStore((s) => s.open);
  const { getSavedWords, exportData, importData } = useWordStore();
  const lists = useListStore((s) => s.lists);
  const savedWords = getSavedWords();
  const [search, setSearch] = useState("");
  const [modalWord, setModalWord] = useState<string | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [activeListId, setActiveListId] = useState<string | null>(null);

  const activeList = activeListId ? lists.find((l) => l.id === activeListId) : null;

  const sorted = useMemo(() => {
    const alpha = [...savedWords].sort((a, b) => a.word.localeCompare(b.word));
    if (!search.trim()) return alpha;
    const q = search.toLowerCase();
    return alpha.filter((w) => w.word.includes(q));
  }, [savedWords, search]);

  const handleExport = useCallback(() => {
    const json = exportData();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lexicon-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [exportData]);

  const handleImport = async (file: File) => {
    try {
      const { added, skipped, unreadable } = importData(await file.text());
      setImportMsg(
        [
          `Imported ${added} word${added !== 1 ? "s" : ""}`,
          skipped > 0 && `${skipped} already saved`,
          unreadable > 0 && `${unreadable} couldn't be read`,
        ]
          .filter(Boolean)
          .join(" · "),
      );
    } catch {
      setImportMsg("That file isn't a Lexicon export, so nothing was imported.");
    }
  };

  // The result of an import shows for a few seconds
  useEffect(() => {
    if (!importMsg) return;
    const t = setTimeout(() => setImportMsg(null), 4000);
    return () => clearTimeout(t);
  }, [importMsg]);

  // Show list detail view
  if (activeList) {
    return <ListDetail list={activeList} onBack={() => setActiveListId(null)} />;
  }

  if (savedWords.length === 0) {
    return (
      <div className={styles.page}>
        <header className={styles.header}>
          <h2 className={styles.title}>Saved</h2>
          <ImportButton onFile={(file) => void handleImport(file)} />
        </header>
        {importMsg && (
          <p className={styles.importMsg} role="status">
            {importMsg}
          </p>
        )}

        <ListsSection onOpen={setActiveListId} />

        <EmptyState
          icon={<Heart size={28} />}
          title="No saved words yet"
          description="Heart any word while browsing, or import a collection."
          action={
            <button className={styles.ctaBtn} onClick={() => openSearch()}>
              Start looking up words
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <h2 className={styles.title}>Saved</h2>
          <span className={styles.count}>
            {savedWords.length} word{savedWords.length !== 1 ? "s" : ""}
          </span>
        </div>
        <div className={styles.headerRight}>
          <ImportButton onFile={(file) => void handleImport(file)} />
          <button className={styles.toolBtn} onClick={handleExport}>
            <Download size={14} strokeWidth={2} />
            Export
          </button>
        </div>
      </header>

      {importMsg && (
        <p className={styles.importMsg} role="status">
          {importMsg}
        </p>
      )}

      <ListsSection onOpen={setActiveListId} />

      {/* All saved words */}
      <section>
        <div className={styles.allWordsHeader}>
          <h3 className={styles.listsSectionTitle}>All Words</h3>
          {savedWords.length > 10 && (
            <div className={styles.filterBar}>
              <Search size={14} strokeWidth={2} className={styles.filterIcon} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter words…"
                aria-label="Filter words"
                className={styles.filterInput}
              />
              <button
                className={`${styles.filterClear} ${search ? styles.filterClearVisible : ""}`}
                onClick={() => setSearch("")}
                aria-label="Clear"
                tabIndex={search ? 0 : -1}
              >
                <X size={12} strokeWidth={2.5} />
              </button>
            </div>
          )}
        </div>

        <div className={styles.wordList}>
          <AnimatePresence mode="popLayout">
            {sorted.map((sw) => (
              <WordRow key={sw.word} word={sw.word} onOpen={() => setModalWord(sw.word)} />
            ))}
          </AnimatePresence>
        </div>

        {sorted.length === 0 && search.trim() && (
          <p className={styles.noResults}>No words match "{search}"</p>
        )}
      </section>

      {/* Full word modal */}
      <SavedWordModal word={modalWord} onClose={() => setModalWord(null)} />
    </div>
  );
}
