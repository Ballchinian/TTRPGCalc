import type { CSSProperties } from "react";
import { amount, costWarning, degreeLabel, percent, type Judgement } from "./worthWords";

interface DegreesProps {
    degrees: Judgement["degrees"];
    targets: number;
}

interface OptionResultProps {
    name: string;
    result: Judgement;
    scale: number;
    wins: boolean;
}

const PARTS: { key: "direct" | "leftover" | "setUp"; label: string; color: string }[] = [
    { key: "direct", label: "Damage it deals itself", color: "#e0a030" },
    { key: "leftover", label: "Attacks with the actions left over", color: "#7f93a8" },
    { key: "setUp", label: "Extra damage it sets up", color: "#4fb3bf" },
];

const swatch = (color: string) => ({ display: "inline-block", width: 12, height: 12, borderRadius: 2, background: color, marginRight: 8 });

//Bootstrap's table text is black whatever the page behind it
const onDarkPage = { "--bs-table-color": "inherit", "--bs-table-bg": "transparent", borderColor: "var(--bs-secondary)" } as CSSProperties;

function Bar({ result, scale }: Pick<OptionResultProps, "result" | "scale">) {
    return (
        <div aria-hidden="true" className="d-flex rounded overflow-hidden mb-3" style={{ height: 18, background: "rgba(255,255,255,0.08)", gap: 2 }}>
            {PARTS.filter(p => result[p.key] > 0).map(p => (
                <div key={p.key} style={{ width: `${(result[p.key] / scale) * 100}%`, background: p.color }} />
            ))}
        </div>
    );
}

function Degrees({ degrees, targets }: DegreesProps) {
    return (
        <table className="table table-sm mb-0" style={onDarkPage}>
            <caption className="caption-top pb-1">{targets > 1 ? "By result, for each target on average" : "By result"}</caption>
            <thead>
                <tr><th scope="col">Result</th><th scope="col" className="text-end">Chance</th><th scope="col" className="text-end">Damage it adds</th></tr>
            </thead>
            <tbody>
                {degrees.map(d => (
                    <tr key={d.degree}>
                        <th scope="row" className="fw-normal">{degreeLabel(d.degree)}</th>
                        <td className="text-end">{percent(d.chance)}</td>
                        <td className="text-end">{amount(d.worth)}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

function OptionResult({ name, result, scale, wins }: OptionResultProps) {
    const warning = costWarning(result);
    return (
        <section className={`border rounded p-3 h-100 ${wins ? "border-success" : "border-secondary"}`} aria-label={name}>
            <div className="d-flex justify-content-between align-items-baseline mb-2">
                <h2 className="fs-5 mb-0">{name}</h2>
                <span><strong className="fs-4 text-white">{amount(result.total)}</strong> damage</span>
            </div>
            <Bar result={result} scale={scale} />
            {warning && <p className="text-warning">{warning}</p>}
            <dl className="mb-3">
                {PARTS.map(p => (
                    <div key={p.key} className="d-flex justify-content-between">
                        <dt className="fw-normal"><span aria-hidden="true" style={swatch(p.color)} />{p.label}</dt>
                        <dd className="mb-1">{amount(result[p.key])}</dd>
                    </div>
                ))}
                <div className="d-flex justify-content-between border-top border-secondary pt-2 mt-1">
                    <dt className="fw-normal">Damage your party avoids (not in the total)</dt>
                    <dd className="mb-0">{amount(result.prevented)}</dd>
                </div>
            </dl>
            {result.degrees.length > 0 && <Degrees degrees={result.degrees} targets={result.targets} />}
        </section>
    );
}

export default OptionResult;
