import { useEffect, useEffectEvent, useRef } from "react";

/** Keep keyboard navigation inside the open overlay and return to the opener on close. */
export function useDialog(isOpen: boolean, onClose: () => void) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useEffectEvent(onClose);

  useEffect(() => {
    const dialog = panel.current;
    if (!isOpen || !dialog) return;
    const opener = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const controls = () => dialog.querySelectorAll<HTMLElement>("input:enabled, button:enabled, a[href]");
    (dialog.querySelector("input") ?? controls()[0])?.focus();

    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.isComposing) {
        close();
      }
      if (event.key !== "Tab") return;
      const items = controls();
      const first = items[0];
      const last = items[items.length - 1];
      if (
        !dialog?.contains(document.activeElement) ||
        document.activeElement === (event.shiftKey ? first : last)
      ) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }

    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = overflow;
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, [isOpen]);
  return panel;
}
