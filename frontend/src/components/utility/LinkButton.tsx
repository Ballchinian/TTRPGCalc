import type { ElementType } from "react";
import { Button, type ButtonProps } from "react-bootstrap";
import { Link } from "react-router-dom";

//react-bootstrap's types only accept the name of an html element here, though it renders any component
const AS_LINK = Link as ElementType as "a";

const LinkButton = ({ to, ...props }: ButtonProps & { to: string }) => <Button as={AS_LINK} {...{ to }} {...props} />;

export default LinkButton;
