import { useEffect, type ReactNode } from "react";
import { useSignedIn } from "../../signedIn";
import { useBattleStore } from "../../store/battleStore";
import { useGameDataStore } from "../../store/gameDataStore";
import LicenceNotice from "./LicenceNotice";
import Navbar from "./Navbar";

async function loadGameData() {
    const { loading, damageTypes, fetchGameData } = useGameDataStore.getState();
    if (loading || damageTypes.length > 0) return;
    await fetchGameData();
    useBattleStore.getState().syncPartyStats(useGameDataStore.getState().characterList);
}

function Layout({ onLogout, children }: { onLogout: () => void; children: ReactNode }) {
    const signedIn = useSignedIn();
    const fetchError = useGameDataStore(state => state.fetchError);
    useEffect(() => { if (signedIn) loadGameData(); }, [signedIn]);

    return (
        <>
            <Navbar onLogout={onLogout} />
            {fetchError && <div role="alert" className="alert alert-danger m-2">{fetchError}</div>}
            <main style={{ padding: "20px" }}>{children}</main>
            <LicenceNotice />
        </>
    );
}

export default Layout;
