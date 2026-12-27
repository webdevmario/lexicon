import { useEffect, useState } from "react";
import { CircleAlert, Shuffle, Sunrise, Sun, Moon } from "lucide-react";
import { getWordOfTheDay, getDiscoveryWords } from "@/lib/wotd";
import { useWordLookup } from "@/hooks/useWordLookup";
import WordCard from "@/components/WordCard";
import WordChip from "@/components/WordChip";
import styles from "./DiscoverPage.module.css";

const BATCH_SIZE = 6;

export default function DiscoverPage() {
  const [today, setToday] = useState(() => new Date());
  // Refresh the greeting and the daily entry even if this tab stays open overnight.
  useEffect(() => {
    const refresh = () => setToday(new Date());
    const next = new Date(today);
    next.setHours(today.getHours() + 1, 0, 0, 0);
    const timer = window.setTimeout(refresh, next.getTime() - Date.now());
    window.addEventListener("focus", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [today]);
  const todaysWord = getWordOfTheDay(today);
  const { data, isPending, isPaused, refetch } = useWordLookup(todaysWord);
  const [offset, setOffset] = useState(0);
  const words = getDiscoveryWords(BATCH_SIZE, offset, today);
  const hour = today.getHours();
  const period = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  const Icon = hour < 12 ? Sunrise : hour < 18 ? Sun : Moon;
  const dateString = today.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <h1 className={styles.title}>Good {period}.</h1>
        <span className={styles.date}>
          <Icon size={18} />
          {dateString}
        </span>
      </header>

      {data?.[0] ? (
        <WordCard key={todaysWord} entry={data[0]} featured />
      ) : (
        <section className={styles.placeholder}>
          <h2>Word of the Day</h2>
          <p className={styles.word}>{todaysWord}</p>
          {isPending && !isPaused ? (
            <p role="status">Loading definition…</p>
          ) : (
            <div className={styles.error}>
              <p role="alert">
                <CircleAlert size={20} />
                Couldn’t load the definition.
              </p>
              <button onClick={() => void refetch()}>Try again</button>
            </div>
          )}
        </section>
      )}

      <section aria-labelledby="explore">
        <div className={styles.sectionHeader}>
          <h2 id="explore">Explore</h2>
          <button className={styles.shuffle} onClick={() => setOffset((i) => i + BATCH_SIZE)}>
            <Shuffle size={16} /> Shuffle
          </button>
        </div>
        <div className={styles.chipGrid} aria-live="polite" aria-atomic="true">
          {words.map((word) => (
            <WordChip key={word} word={word} />
          ))}
        </div>
      </section>
    </div>
  );
}
