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
import Guide from "./components/Guide/Guide";
import Homepage from "./components/Homepage/Homepage";
import LoginPage from "./components/LoginPage/LoginPage";
import Layout from "./components/Navbar/Layout";
import RegisterPage from "./components/RegisterPage/RegisterPage";
import ResetPassword from "./components/ResetPassword/ResetPassword";
import ErrorBoundary from "./components/utility/ErrorBoundary";
import WorthItPage from "./components/WorthIt/WorthItPage";
import { useBattleStore } from "./store/battleStore";
import { useRewindStore } from "./store/rewindStore";

interface PagesProps {
    authed: boolean;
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
    "/battle-calculator/battle-simulator/worth-it": WorthItPage,
};

const NotFound = () => (
    <div className="d-flex flex-column align-items-center justify-content-center" style={{ minHeight: "60vh" }}>
        <h2>404: Page not found</h2>
    </div>
);

function Pages({ authed, onLogin, onLogout }: PagesProps) {
    const signedOut = (page: ReactElement) => (authed ? <Navigate to="/home" replace /> : page);
    const signedIn = (page: ReactElement) => (authed ? <Layout onLogout={onLogout}>{page}</Layout> : <Navigate to="/" replace />);
    const open = (page: ReactElement) => (authed ? signedIn(page) : page);
    return (
        <Routes>
            <Route path="/" element={signedOut(<LoginPage onLogin={onLogin} />)} />
            <Route path="/register" element={signedOut(<RegisterPage onLogin={onLogin} />)} />
            <Route path="/reset-password/:token" element={signedOut(<ResetPassword />)} />
            <Route path="/example-battle" element={open(<ExampleBattle authed={authed} />)} />
            <Route path="/guide" element={open(<Guide />)} />
            {Object.entries(SIGNED_IN_PAGES).map(([path, Page]) => <Route key={path} path={path} element={signedIn(<Page />)} />)}
            <Route path="*" element={<NotFound />} />
        </Routes>
    );
}

function App() {
    const [ready, setReady] = useState(false);
    const [authed, setAuthed] = useState(false);

    useEffect(() => {
        refreshAccessToken()
            .then(token => setAuthed(!!token))
            .catch(() => {})
            .finally(() => setReady(true));
    }, []);

    const handleLogin = () => {
        const isNewUser = useBattleStore.getState().claimForUser(getUserID());
        if (isNewUser) useRewindStore.getState().clearRewind();
        setAuthed(true);
    };

    if (!ready) return null;
    return (
        <BrowserRouter>
            <ErrorBoundary><Pages authed={authed} onLogin={handleLogin} onLogout={() => setAuthed(false)} /></ErrorBoundary>
        </BrowserRouter>
    );
}

export default App;
