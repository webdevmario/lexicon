import { useRef } from "react";
import { Upload } from "lucide-react";
import styles from "@/pages/SavedPage.module.css";

export default function ImportButton({ onFile }: { onFile: (file: File) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <button className={styles.toolBtn} onClick={() => inputRef.current?.click()}>
        <Upload size={14} strokeWidth={2} />
        Import
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".json"
        aria-label="Import file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onFile(file);
        }}
        style={{ display: "none" }}
      />
    </>
  );
}
