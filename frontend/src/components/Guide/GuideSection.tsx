import type { ReactNode } from "react";
import { Table } from "react-bootstrap";
import TitledCard from "../utility/TitledCard";

interface GuideSectionProps {
    id: string;
    title: string;
    children: ReactNode;
}

interface ReferenceTableProps {
    headings: [string, string];
    rows: [name: string, meaning: string][];
}

interface FoldedTableProps extends ReferenceTableProps {
    summary: string;
}

export const GuideSection = ({ id, title, children }: GuideSectionProps) => (
    <TitledCard heading="h4" className="mb-4 small" id={id} title={title}>
        {children}
    </TitledCard>
);

export const ReferenceTable = ({ headings: [first, second], rows }: ReferenceTableProps) => (
    <Table bordered responsive variant="dark">
        <thead>
            <tr><th style={{ width: "30%" }}>{first}</th><th>{second}</th></tr>
        </thead>
        <tbody>
            {rows.map(([name, meaning]) => <tr key={name}><td>{name}</td><td>{meaning}</td></tr>)}
        </tbody>
    </Table>
);

export const FoldedTable = ({ summary, ...table }: FoldedTableProps) => (
    <details>
        <summary className="fw-semibold mb-2">{summary}</summary>
        <ReferenceTable {...table} />
    </details>
);
