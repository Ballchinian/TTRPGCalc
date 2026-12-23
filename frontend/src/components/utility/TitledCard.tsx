import type { ElementType, ReactNode } from "react";
import { Card, type CardProps } from "react-bootstrap";

interface TitledCardProps extends Omit<CardProps, "title"> {
    title: ReactNode;
    heading?: ElementType;
    titleClass?: string;
}

const TitledCard = ({ title, heading: Heading = "h5", titleClass = "mb-3", children, ...card }: TitledCardProps) => (
    <Card {...card}>
        <Card.Body>
            <Heading className={titleClass}>{title}</Heading>
            {children}
        </Card.Body>
    </Card>
);

export default TitledCard;
