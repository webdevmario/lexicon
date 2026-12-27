import { useState, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import { Heart, Volume2, ExternalLink, ListPlus, Check, Sparkles } from "lucide-react";
import { getAudioUrl, getPhoneticText } from "@/lib/api";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useWordStore } from "@/stores/wordStore";
import { useListStore } from "@/stores/listStore";
import type { WordEntry } from "@/types";
import styles from "./WordCard.module.css";

interface WordCardProps {
  entry: WordEntry;
  featured?: boolean;
}

export default function WordCard({ entry, featured = false }: WordCardProps) {
  const { isSaved, saveWord, removeWord } = useWordStore();
  const { play, isPlaying, failed } = useAudioPlayer();
  const saved = isSaved(entry.word);
  const audioUrl = getAudioUrl(entry);
  const phonetic = getPhoneticText(entry);

  const handleHeart = () => {
    if (saved) removeWord(entry.word);
    else saveWord(entry.word);
  };

  const handlePronounce = () => {
    if (audioUrl) play(audioUrl);
  };

  return (
    <motion.article
      className={`${styles.card} ${featured ? styles.featured : ""}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
    >
      <header className={styles.header}>
        {featured && (
          <>
            <div className={styles.art} aria-hidden="true" />
            <p className={styles.eyebrow}>
              <Sparkles size={16} /> Word of the Day
            </p>
          </>
        )}
        <div className={`${styles.headword} ${entry.word.length > 8 ? styles.long : ""}`}>
          <h2 className={styles.word}>{entry.word}</h2>
          {phonetic && <span className={styles.phonetic}>{phonetic}</span>}
        </div>
        <div className={styles.actions}>
          <button
            className={`${styles.actionBtn} ${styles.save} ${saved ? styles.hearted : ""}`}
            onClick={handleHeart}
            aria-label={saved ? "Remove from saved" : "Save word"}
          >
            <Heart size={17} strokeWidth={2} fill={saved ? "currentColor" : "none"} />
            <span>{saved ? "Saved" : "Save"}</span>
          </button>
          {audioUrl && (
            <button
              className={`${styles.actionBtn} ${isPlaying ? styles.playing : ""}`}
              onClick={handlePronounce}
              aria-label={failed ? "Couldn't play the pronunciation. Try again" : "Pronounce word"}
            >
              <Volume2 size={17} strokeWidth={2} />
              <span className={failed ? undefined : styles.listenLabel}>
                {failed ? "Couldn't play" : "Listen"}
              </span>
            </button>
          )}
          <ListPicker word={entry.word} />
        </div>
      </header>

      {/* Meanings */}
      <div className={styles.meanings}>
        {entry.meanings.map((meaning, i) => (
          <section key={`${meaning.partOfSpeech}-${i}`}>
            <div className={styles.posHeader}>
              <span className={styles.posLabel}>{meaning.partOfSpeech}</span>
              <div className={styles.posDivider} />
            </div>

            <ol className={styles.defList}>
              {meaning.definitions.slice(0, 5).map((def, j) => (
                <li key={j} className={styles.defItem}>
                  <p className={styles.defText}>{def.definition}</p>
                  {def.example && <p className={styles.example}>“{def.example}”</p>}
                </li>
              ))}
            </ol>

            {meaning.synonyms && meaning.synonyms.length > 0 && (
              <div className={styles.synonyms}>
                <span className={styles.synLabel}>Synonyms</span>
                <div className={styles.synTags}>
                  {meaning.synonyms.slice(0, 6).map((syn) => (
                    <span key={syn} className={styles.synTag}>
                      {syn}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>
        ))}
      </div>

      {entry.origin && (
        <section className={styles.origin}>
          <h3 className={styles.originTitle}>Etymology</h3>
          <p className={styles.originText}>{entry.origin}</p>
        </section>
      )}

      <footer className={styles.footer}>
        {entry.sourceUrls && entry.sourceUrls.length > 0 && (
          <a
            href={entry.sourceUrls[0]}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.sourceLink}
          >
            Source <ExternalLink size={14} />
          </a>
        )}
        <a
          href={`https://www.merriam-webster.com/dictionary/${encodeURIComponent(entry.word)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.sourceLink}
        >
          Merriam-Webster <ExternalLink size={14} />
        </a>
      </footer>
    </motion.article>
  );
}

function ListPicker({ word }: { word: string }) {
  const { lists, addWordToList, removeWordFromList } = useListStore();
  const [showListMenu, setShowListMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const listTrigger = useRef<HTMLButtonElement>(null);

  // Capture Escape before the surrounding dialog handles it.
  useEffect(() => {
    if (!showListMenu) return;
    const handleClick = (e: MouseEvent) => {
      if (e.target instanceof Node && !menuRef.current?.contains(e.target)) {
        setShowListMenu(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.stopPropagation();
      setShowListMenu(false);
      listTrigger.current?.focus();
    };
    document.addEventListener("keydown", handleEscape, true);
    document.addEventListener("mousedown", handleClick);
    return () => {
      document.removeEventListener("keydown", handleEscape, true);
      document.removeEventListener("mousedown", handleClick);
    };
  }, [showListMenu]);

  const wordLower = word.toLowerCase();
  const wordListCount = lists.filter((l) => l.words.includes(wordLower)).length;

  return (
    <div
      className={styles.listMenuWrap}
      ref={menuRef}
      onBlur={(event) => {
        if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget))
          setShowListMenu(false);
      }}
    >
      <button
        className={`${styles.actionBtn} ${wordListCount > 0 ? styles.listed : ""}`}
        onClick={() => setShowListMenu((v) => !v)}
        ref={listTrigger}
        aria-expanded={showListMenu}
        aria-label="Add to list"
      >
        <ListPlus size={17} strokeWidth={2} />
        <span>
          {wordListCount > 0 ? `In ${wordListCount} list${wordListCount !== 1 ? "s" : ""}` : "Add to list"}
        </span>
      </button>
      {showListMenu && (
        <div className={styles.listMenu}>
          {lists.map((list) => {
            const inList = list.words.includes(wordLower);
            return (
              <button
                key={list.id}
                aria-pressed={inList}
                className={`${styles.listMenuItem} ${inList ? styles.listMenuItemActive : ""}`}
                onClick={() => {
                  if (inList) {
                    removeWordFromList(list.id, word);
                  } else {
                    addWordToList(list.id, word);
                    setShowListMenu(false);
                    listTrigger.current?.focus();
                  }
                }}
              >
                <span>{list.name}</span>
                {inList && <Check size={14} strokeWidth={2.5} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
