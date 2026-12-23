import { useEffect } from "react";
import { useBattleStore } from "../../store/battleStore";
import { useGameDataStore } from "../../store/gameDataStore";
import Navbar from "./Navbar";

async function loadGameData() {
    const { loading, damageTypes, fetchGameData } = useGameDataStore.getState();
    if (loading || damageTypes.length > 0) return;
    await fetchGameData();
    useBattleStore.getState().syncPartyStats(useGameDataStore.getState().characterList);
}

function Layout({ children, onLogout }) {
    const fetchError = useGameDataStore(state => state.fetchError);
    useEffect(() => { loadGameData(); }, []);

    return (
        <>
            <Navbar onLogout={onLogout} />
            {fetchError && <div role="alert" className="alert alert-danger m-2">{fetchError}</div>}
            <main style={{ padding: "20px" }}>{children}</main>
        </>
    );
}

export default Layout;
