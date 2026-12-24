import { Link, type LinkProps } from "react-router-dom";

//react-bootstrap's Button announces a router link as a button, so this only borrows its look
const LinkButton = ({ variant, ...props }: Omit<LinkProps, "className"> & { variant: string }) =>
    <Link className={`btn btn-sm btn-${variant}`} {...props} />;

export default LinkButton;
