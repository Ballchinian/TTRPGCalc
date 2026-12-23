import TitledCard from "../utility/TitledCard";

const SheetCard = ({ width, ...card }) => <TitledCard heading="h3" titleClass="text-center" style={{ width }} {...card} />;

export default SheetCard;
