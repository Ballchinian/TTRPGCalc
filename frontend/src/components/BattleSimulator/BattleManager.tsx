import type { CSSProperties } from "react";
import { useGameDataStore } from "../../store/gameDataStore";
import BattleSimulator from "./BattleUI";

const loadingStyle: CSSProperties = { padding: "20px", color: "white" };
const errorStyle: CSSProperties = { padding: "20px", color: "var(--app-alert)" };
const retryStyle: CSSProperties = { marginLeft: "10px" };

function BattleManager() {
    const { fetchGameData, fetchError, loading } = useGameDataStore();

    if (loading) return <div role="status" style={loadingStyle}>Loading game data...</div>;
    if (fetchError) return (
        <div role="alert" style={errorStyle}>
            {fetchError}
            <button type="button" onClick={fetchGameData} style={retryStyle}>Retry</button>
        </div>
    );
    return <BattleSimulator />;
}

export default BattleManager;
