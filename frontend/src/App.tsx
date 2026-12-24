import { useEffect, useState, type ReactElement } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { getUserID, refreshAccessToken } from "./auth";
import ActionBuilder from "./components/ActionBuilder/actionBuilder";
import SpellBuilder from "./components/ActionBuilder/SpellBuilder/SpellBuilder";
import WeaponBuilder from "./components/ActionBuilder/WeaponBuilder/WeaponBuilder";
import BattleCalculator from "./components/BattleCalculator/BattleCalculator";
import BattleManager from "./components/BattleSimulator/BattleManager";
import CharacterDesign from "./components/CharacterDesign/CharacterDesign";
import CharacterSelection from "./components/CharacterSelection/CharacterSelection";
import ExampleBattle from "./components/Example/ExampleBattle";
import { loadExampleOnFirstVisit } from "./components/Example/loadExampleBattle";
import Guide from "./components/Guide/Guide";
import Homepage from "./components/Homepage/Homepage";
import LoginPage from "./components/LoginPage/LoginPage";
import Layout from "./components/Navbar/Layout";
import RegisterPage from "./components/RegisterPage/RegisterPage";
import ResetPassword from "./components/ResetPassword/ResetPassword";
import ErrorBoundary from "./components/utility/ErrorBoundary";
import WorthItPage from "./components/WorthIt/WorthItPage";
import { useBattleStore } from "./store/battleStore";
import { useGameDataStore } from "./store/gameDataStore";
import { useRewindStore } from "./store/rewindStore";

interface PagesProps {
    authed: boolean | null;
    onLogin: () => void;
    onLogout: () => void;
}

const SIGNED_IN_PAGES = {
    "/home": Homepage,
    "/action-builder": ActionBuilder,
    "/action-builder/weapon": WeaponBuilder,
    "/action-builder/spell": SpellBuilder,
    "/character-selection": CharacterSelection,
    "/character-selection/character-design/:characterID": CharacterDesign,
    "/battle-calculator": BattleCalculator,
    "/battle-calculator/battle-simulator": BattleManager,
};
const MOVED = ["/battle-calculator/battle-simulator/worth-it"];

loadExampleOnFirstVisit();

const NotFound = () => (
    <div className="d-flex flex-column align-items-center justify-content-center" style={{ minHeight: "60vh" }}>
        <h2>404: Page not found</h2>
    </div>
);

function Pages({ authed, onLogin, onLogout }: PagesProps) {
    const open = (page: ReactElement) => <Layout authed={authed} onLogout={onLogout}>{page}</Layout>;
    //Null until the server has said whether the visitor is signed in
    const gated = (allowed: boolean, page: ReactElement, elsewhere: string) => {
        if (authed === null) return null;
        return authed === allowed ? open(page) : <Navigate to={elsewhere} replace />;
    };
    const signedOut = (page: ReactElement) => gated(false, page, "/");
    const signedIn = (page: ReactElement) => gated(true, page, "/sign-in");
    return (
        <Routes>
            <Route path="/" element={open(<WorthItPage />)} />
            <Route path="/sign-in" element={signedOut(<LoginPage onLogin={onLogin} />)} />
            <Route path="/register" element={signedOut(<RegisterPage onLogin={onLogin} />)} />
            <Route path="/reset-password/:token" element={signedOut(<ResetPassword />)} />
            <Route path="/example-battle" element={open(<ExampleBattle authed={!!authed} />)} />
            <Route path="/guide" element={open(<Guide />)} />
            {Object.entries(SIGNED_IN_PAGES).map(([path, Page]) => <Route key={path} path={path} element={signedIn(<Page />)} />)}
            {MOVED.map(path => <Route key={path} path={path} element={<Navigate to="/" replace />} />)}
            <Route path="*" element={open(<NotFound />)} />
        </Routes>
    );
}

function App() {
    const [authed, setAuthed] = useState<boolean | null>(null);

    useEffect(() => {
        refreshAccessToken()
            .then(token => setAuthed(!!token))
            .catch(() => setAuthed(false));
    }, []);

    const handleLogin = () => {
        const isNewUser = useBattleStore.getState().claimForUser(getUserID());
        if (isNewUser) useRewindStore.getState().clearRewind();
        setAuthed(true);
    };

    const handleLogout = () => {
        useGameDataStore.getState().forgetAccount();
        setAuthed(false);
    };

    return (
        <BrowserRouter>
            <ErrorBoundary><Pages authed={authed} onLogin={handleLogin} onLogout={handleLogout} /></ErrorBoundary>
        </BrowserRouter>
    );
}

export default App;
