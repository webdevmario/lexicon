import { useEffect } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Search, Compass, Heart, GraduationCap } from "lucide-react";
import SearchModal from "@/components/SearchModal";
import SyncNotice from "@/components/SyncNotice";
import { useSearchStore } from "@/stores/searchStore";
import { useWordStore } from "@/stores/wordStore";
import styles from "./Shell.module.css";

const NAV_ITEMS = [
  { to: "/", icon: Compass, label: "Discover" },
  { to: "/saved", icon: Heart, label: "Saved" },
  { to: "/practice", icon: GraduationCap, label: "Practice" },
] as const;

export default function Shell() {
  const savedCount = useWordStore((s) => s.count());
  const location = useLocation();
  const navigate = useNavigate();
  const { isOpen, word, open, close } = useSearchStore();

  // Deep link /search?q=word: open the modal over Discover, then drop the search route
  useEffect(() => {
    if (location.pathname === "/search") {
      const params = new URLSearchParams(location.search);
      open(params.get("q") ?? "");
      navigate("/", { replace: true });
    }
  }, [location.pathname, location.search, open, navigate]);

  // Keyboard shortcut: Cmd+K or Ctrl+K
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        const dialog = document.querySelector('[role="dialog"]');
        if (dialog) dialog.querySelector("input")?.focus();
        else open();
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open]);

  return (
    <div className={styles.layout}>
      <nav className={styles.sidebar}>
        <div className={styles.brand}>
          <img width="32" height="32" src="/favicon.svg" alt="" />
          <span className={styles.brandName}>Lexicon</span>
        </div>

        {/* Search trigger */}
        <button className={styles.searchTrigger} onClick={() => open()} aria-label="Look up a word">
          <Search size={18} strokeWidth={2} />
          <span className={styles.searchTriggerText}>Look up a word</span>
          <kbd className={styles.searchTriggerKbd}>&#8984;K</kbd>
        </button>

        <ul className={styles.navList}>
          {NAV_ITEMS.map(({ to, icon: Icon, label }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={to === "/"}
                className={({ isActive }) => `${styles.navLink} ${isActive ? styles.active : ""}`}
              >
                <Icon size={20} strokeWidth={2} />
                <span>{label}</span>
                {to === "/saved" && savedCount > 0 && (
                  <span className={styles.savedCount} aria-hidden="true">
                    {savedCount}
                  </span>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <main className={styles.content}>
        <Outlet />
      </main>

      <SyncNotice />
      <SearchModal isOpen={isOpen} onClose={close} initialWord={word} />
    </div>
  );
}
