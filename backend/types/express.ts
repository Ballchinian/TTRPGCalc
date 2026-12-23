declare global {
    namespace Express {
        interface Request {
            //Set by tokenVerification, which guards every route that reads it
            userID: string;
        }
    }
}

export {};
