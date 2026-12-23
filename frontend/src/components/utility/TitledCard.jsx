import { Card } from "react-bootstrap";

const TitledCard = ({ title, heading: Heading = "h5", titleClass = "mb-3", children, ...card }) => (
    <Card {...card}>
        <Card.Body>
            <Heading className={titleClass}>{title}</Heading>
            {children}
        </Card.Body>
    </Card>
);

export default TitledCard;
