import { useEffect, useRef } from "react";

const TYPING_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);
//Keys the browser already spends on whatever has focus
const ACTIVATION_KEYS = new Set(["enter", " "]);
const ACTIVATABLE = "button, a[href], summary, [role='button']";

const isTyping = (target) =>
    !!target && (TYPING_TAGS.has(target.tagName) || target.isContentEditable);

//Enter on a focused button presses that button; taking it for a shortcut would fire the wrong one
const isActivatable = (target) => !!target?.closest?.(ACTIVATABLE);

/*
    One bare keypress bound to one handler, for the simulator paths walked several times a turn.
    Deliberately narrow: a modifier held, a focused field, or an open dialog all mean the keyboard
    belongs to something else, so nothing fires. `handler` is read through a ref, so passing a fresh
    arrow function each render does not resubscribe the listener.
*/
export function useHotkey(key, handler, enabled = true) {
    const saved = useRef(handler);
    saved.current = handler;

    useEffect(() => {
        if (!enabled) return undefined;

        const onKeyDown = (e) => {
            if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
            if (isTyping(e.target)) return;
            if (ACTIVATION_KEYS.has(e.key.toLowerCase()) && isActivatable(e.target)) return;
            //react-bootstrap marks the body while a modal is open; its own controls own the keyboard then
            if (document.body.classList.contains("modal-open")) return;
            if (e.key.toLowerCase() !== key.toLowerCase()) return;
            e.preventDefault();
            saved.current(e);
        };

        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [key, enabled]);
}
