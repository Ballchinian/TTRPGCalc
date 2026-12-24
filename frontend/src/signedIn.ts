import { createContext, useContext } from "react";

//Null until the server has said whether the visitor is signed in
export const SignedInContext = createContext<boolean | null>(null);

export const useSignedIn = () => useContext(SignedInContext);
