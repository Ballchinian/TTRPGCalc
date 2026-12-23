import { buildComparisonTable } from "./comparisonTable";
import { METRIC_VIEWS } from "./battleComparison";
import { describeDiceModes } from "./recapMetrics";

/*
    Taking a comparison out of the app: a table to paste into a spreadsheet, or the underlying figures
    to keep. Discussing results with a table is most of the reason someone runs these in the first
    place, and screenshotting the page is not that.

    Exports carry the view they were taken at, because "142" and "18.4%" are the same row read two
    ways and a bare number in a file cannot say which.
*/

//Escapes one CSV field: quote it when it holds a comma, a quote or a newline, and double any quotes
function csvField(value) {
    if (value === null || value === undefined) return "";
    const text = String(value);
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const csvRow = (fields) => fields.map(csvField).join(",");

const viewLabel = (view) => METRIC_VIEWS.find(v => v.key === view)?.label ?? view;

/*
    The compare table as CSV: one column per battle, baseline first, in the order shown on screen.
    Figures are written raw (12.5, not "12.5%") so a spreadsheet can do arithmetic on them; the header
    says which view they were read at.
*/
export function comparisonToCSV(columns, view = "total") {
    const lines = [
        csvRow(["Figures read as", viewLabel(view)]),
        csvRow(["Baseline", columns[0]?.name ?? ""]),
        [],
        csvRow(["Metric", ...columns.map(b => b.name)]),
        csvRow(["What was tested", ...columns.map(b => b.notes ?? "")]),
        csvRow(["Tags", ...columns.map(b => (b.tags ?? []).join(" "))]),
        csvRow(["Resolved as", ...columns.map(b => describeDiceModes(b.summary))]),
    ];

    buildComparisonTable(columns, view).forEach(section => {
        lines.push([]);
        lines.push(csvRow([section.title]));
        section.rows.forEach(row => {
            const label = row.note ? `${row.label} (${row.note})` : row.label;
            lines.push(csvRow([label, ...row.cells.map(c => c.value)]));
        });
    });

    return lines.join("\r\n");
}

//The same comparison as JSON: the summaries in full, for anything a table cannot hold
export function comparisonToJSON(columns, view = "total") {
    return JSON.stringify({
        exportedAt: new Date().toISOString(),
        view,
        baseline: columns[0]?.name ?? null,
        battles: columns.map(b => ({
            name: b.name,
            notes: b.notes ?? "",
            tags: b.tags ?? [],
            settings: b.settings,
            summary: b.summary,
        })),
        table: buildComparisonTable(columns, view),
    }, null, 2);
}

//A single battle, whole: the snapshot as stored plus the name and note it was filed under, so it can
//be kept outside the account or handed to someone else
export function battleToJSON(battle) {
    return JSON.stringify({
        exportedAt: new Date().toISOString(),
        name: battle.name,
        notes: battle.notes ?? "",
        tags: battle.tags ?? [],
        data: battle.data,
    }, null, 2);
}

//Hands the browser a file. Revoking the object URL matters: without it every export leaks its blob
//for the life of the tab.
export function downloadFile(filename, mimeType, text) {
    const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

//Trims a name down to something a filesystem will take
export const safeFilename = (name) => (name || "battle").replace(/[^a-z0-9-_ ]/gi, "").trim().slice(0, 60) || "battle";
