import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { refreshAccessToken, getUserID } from './auth';
import { useBattleStore } from './store/battleStore';
import { useRecapStore } from './store/recapStore';
import { useRewindStore } from "./store/rewindStore";
import ErrorBoundary from './components/utility/ErrorBoundary.jsx';
import Layout from './components/Navbar/Layout';
import LoginPage from './components/LoginPage/LoginPage';
import RegisterPage from './components/RegisterPage/RegisterPage.jsx';
import ResetPassword from './components/ResetPassword/ResetPassword.jsx';
import Homepage from './components/Homepage/Homepage';
import ActionBuilder from './components/ActionBuilder/actionBuilder';
import SpellBuilder from './components/ActionBuilder/SpellBuilder/SpellBuilder.jsx';
import WeaponBuilder from './components/ActionBuilder/WeaponBuilder/WeaponBuilder.jsx';
import CharacterSelection from './components/CharacterSelection/CharacterSelection';
import CharacterDesign from './components/CharacterDesign/CharacterDesign';
import BattleCalculator from './components/BattleCalculator/BattleCalculator';
import BattleManager from './components/BattleSimulator/BattleManager';
import RecapPage from './components/Recap/RecapPage';
import WorthItPage from './components/WorthIt/WorthItPage';
import PlanMode from './components/PlanMode/PlanMode.jsx';
import SavedBattles from './components/SavedBattles/SavedBattles';
import SharedBattle from './components/SavedBattles/SharedBattle.jsx';
import ExampleBattle from './components/Example/ExampleBattle.jsx';
import Guide from './components/Guide/Guide.jsx';

//Redirects unauthenticated users to login instead of showing a broken UI
function ProtectedRoute({ authed, children }) {
    if (!authed) return <Navigate to="/" replace />;
    return children;
}

function App() {
    //ready: blocks render until the initial token check resolves
    const [ready, setReady] = useState(false);
    //authed: set true when a valid refresh token is found or the user logs in
    const [authed, setAuthed] = useState(false);

    useEffect(() => {
        refreshAccessToken()
            .then(token => setAuthed(!!token))
            .catch(() => {})
            .finally(() => setReady(true));
    }, []);

    if (!ready) return null;

    const handleLogin = () => {
        //The same user keeps their battle across a login; only a different user clears it and the recap
        const wasReset = useBattleStore.getState().claimForUser(getUserID());
        if (wasReset) {
            useRecapStore.getState().clearRecap();
            useRewindStore.getState().clearRewind();
        }
        setAuthed(true);
    };
    const handleLogout = () => setAuthed(false);
    const protect = (children) => <ProtectedRoute authed={authed}>{children}</ProtectedRoute>;
    const wrap = (page) => protect(<Layout onLogout={handleLogout}>{page}</Layout>);

    return (
        <BrowserRouter>
        <ErrorBoundary>
        <Routes>
            <Route path="/" element={authed ? <Navigate to="/home" replace /> : <LoginPage onLogin={handleLogin} />} />
            <Route path="/register" element={authed ? <Navigate to="/home" replace /> : <RegisterPage onLogin={handleLogin} />} />
            <Route path="/reset-password/:token" element={authed ? <Navigate to="/home" replace /> : <ResetPassword />} />
            {/* Public: a share link has to open for someone with no account, so this sits outside protect() */}
            <Route path="/shared-battle/:token" element={<SharedBattle />} />
            {/* Public for the same reason: it is the one fight a visitor with no account can read
                end to end. Signed in it goes through Layout so the navbar comes with it. */}
            <Route path="/example-battle" element={authed ? <Layout onLogout={handleLogout}><ExampleBattle authed /></Layout> : <ExampleBattle />} />
            {/* Public too: the rules the engine applies are worth reading before deciding to sign up */}
            <Route path="/guide" element={authed ? <Layout onLogout={handleLogout}><Guide /></Layout> : <Guide />} />
            <Route path="/home" element={wrap(<Homepage />)} />
            <Route path="/action-builder" element={wrap(<ActionBuilder />)} />
            <Route path="/action-builder/weapon" element={wrap(<WeaponBuilder />)} />
            <Route path="/action-builder/spell" element={wrap(<SpellBuilder />)} />
            <Route path="/character-selection" element={wrap(<CharacterSelection />)} />
            <Route path="/character-selection/character-design/:characterID" element={wrap(<CharacterDesign />)} />
            <Route path="/battle-calculator" element={wrap(<BattleCalculator />)} />
            <Route path="/battle-calculator/battle-simulator" element={wrap(<BattleManager />)} />
            <Route path="/battle-calculator/battle-simulator/recap" element={wrap(<RecapPage />)} />
            <Route path="/battle-calculator/battle-simulator/worth-it" element={wrap(<WorthItPage />)} />
            <Route path="/plan-mode" element={wrap(<PlanMode />)} />
            <Route path="/saved-battles" element={wrap(<SavedBattles />)} />
            <Route path="*" element={<div className="d-flex flex-column align-items-center justify-content-center" style={{ minHeight: "60vh" }}><h2>404: Page not found</h2></div>} />
        </Routes>
        </ErrorBoundary>
        </BrowserRouter>
    );
}

export default App;
