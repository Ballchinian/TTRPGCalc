import dotenv from "dotenv";

//Other modules read process.env as they load, so this has to be imported before them
dotenv.config({ quiet: true });
