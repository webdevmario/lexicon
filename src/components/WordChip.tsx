import { useSearchStore } from "@/stores/searchStore";
import styles from "./WordChip.module.css";

interface WordChipProps {
  word: string;
  variant?: "default" | "outline" | "accent";
}

export default function WordChip({ word, variant = "default" }: WordChipProps) {
  const openSearch = useSearchStore((s) => s.open);

  return (
    <button
      className={`${styles.chip} ${styles[variant]}`}
      onClick={() => openSearch(word)}
    >
      {word}
    </button>
  );
}
