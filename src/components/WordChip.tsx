import { ArrowUpRight } from "lucide-react";
import { useSearchStore } from "@/stores/searchStore";
import styles from "./WordChip.module.css";

export default function WordChip({ word }: { word: string }) {
  const openSearch = useSearchStore((s) => s.open);

  return (
    <button className={styles.chip} onClick={() => openSearch(word)}>
      {word}
      <ArrowUpRight size={16} />
    </button>
  );
}
