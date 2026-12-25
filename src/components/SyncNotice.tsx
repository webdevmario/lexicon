import { useSyncStore } from "@/stores/syncStore";
import styles from "./SyncNotice.module.css";

const MESSAGES = {
  waiting: "Couldn't sync with the Mac. Your changes are kept on this device.",
  "only-in-this-tab":
    "Couldn't sync with the Mac, and this browser has no room left. Close this page and your latest changes are lost.",
};

/** Floats over the page, so nothing moves when it comes and goes. */
export default function SyncNotice() {
  const problem = useSyncStore((s) => s.problem);
  return (
    <div role="status" className={styles.wrap}>
      {problem && <p className={styles.notice}>{MESSAGES[problem]}</p>}
    </div>
  );
}
