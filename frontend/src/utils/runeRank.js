export function runeRank(rune, name) {
    const text = String(rune || "").toLowerCase();
    if (text.includes("major")) return 3;
    if (text.includes("greater")) return 2;
    return text.includes(name) ? 1 : 0;
}
