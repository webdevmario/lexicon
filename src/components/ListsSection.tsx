import { useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { motion } from "framer-motion";
import { useListStore, type WordList } from "@/stores/listStore";
import styles from "@/pages/SavedPage.module.css";

function ListCard({ list, onOpen }: { list: WordList; onOpen: () => void }) {
  return (
    <motion.button
      className={styles.listCard}
      onClick={onOpen}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className={styles.listCardInfo}>
        <span className={styles.listCardName}>{list.name}</span>
        <span className={styles.listCardCount}>
          {list.words.length} word{list.words.length !== 1 ? "s" : ""}
        </span>
      </div>
      <ChevronRight size={16} className={styles.listCardArrow} />
    </motion.button>
  );
}

/** The lists on the Saved page, and the box for naming a new one. */
export default function ListsSection({ onOpen }: { onOpen: (id: string) => void }) {
  const { lists, createList } = useListStore();
  const [showNewList, setShowNewList] = useState(false);
  const [newListName, setNewListName] = useState("");

  const closeNewList = () => {
    setShowNewList(false);
    setNewListName("");
  };

  const handleCreateList = () => {
    const trimmed = newListName.trim();
    if (!trimmed) return;
    createList(trimmed);
    closeNewList();
  };

  return (
    <section className={styles.listsSection}>
      <div className={styles.listsSectionHeader}>
        <h3 className={styles.listsSectionTitle}>Lists</h3>
        <button className={styles.newListBtn} onClick={() => setShowNewList(true)} aria-label="New list">
          <Plus size={14} strokeWidth={2.5} />
        </button>
      </div>
      {showNewList && (
        <div className={styles.newListRow}>
          <input
            className={styles.newListInput}
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleCreateList();
              if (e.key === "Escape") closeNewList();
            }}
            placeholder="List name…"
            aria-label="List name"
            autoFocus
          />
          <button className={styles.newListSave} onClick={handleCreateList}>
            Create
          </button>
        </div>
      )}
      <div className={styles.listGrid}>
        {lists.map((list) => (
          <ListCard key={list.id} list={list} onOpen={() => onOpen(list.id)} />
        ))}
      </div>
    </section>
  );
}
