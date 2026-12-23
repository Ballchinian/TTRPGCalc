import type { ComponentProps } from "react";
import TitledCard from "../utility/TitledCard";

const SheetCard = ({ width, ...card }: ComponentProps<typeof TitledCard> & { width: string }) => <TitledCard heading="h3" titleClass="text-center" style={{ width }} {...card} />;

export default SheetCard;
