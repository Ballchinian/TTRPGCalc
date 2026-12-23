export function runeRank(rune: unknown, name: string) {
    const text = String(rune || "").toLowerCase();
    if (text.includes("major")) return 3;
    if (text.includes("greater")) return 2;
    return text.includes(name) ? 1 : 0;
}
