import { useEffect, useRef } from "react";
import { useBattleStore } from "../store/battleStore";

const TYPING_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);
const BROWSER_ACTIVATION_KEYS = new Set(["enter", " "]);
const ACTIVATABLE = "button, a[href], summary, [role='button']";

const isTyping = (target) => !!target && (TYPING_TAGS.has(target.tagName) || target.isContentEditable);
const pressesFocusedControl = ({ key, target }) =>
    BROWSER_ACTIVATION_KEYS.has(key.toLowerCase()) && !!target?.closest?.(ACTIVATABLE);
const isDialogOpen = () => document.body.classList.contains("modal-open");
const belongsElsewhere = (e) =>
    e.ctrlKey || e.metaKey || e.altKey || e.repeat || isTyping(e.target) || pressesFocusedControl(e) || isDialogOpen();

export function useHotkey(key, handler, enabled = true) {
    //WCAG 2.1.4: shortcuts made of one character can be turned off
    const allowed = useBattleStore(state => key.length > 1 || (state.settings.hotkeys ?? true));
    const active = enabled && allowed;
    const saved = useRef(handler);
    saved.current = handler;

    useEffect(() => {
        if (!active) return undefined;
        const onKeyDown = (e) => {
            if (belongsElsewhere(e) || e.key.toLowerCase() !== key.toLowerCase()) return;
            e.preventDefault();
            saved.current(e);
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [key, active]);
}
