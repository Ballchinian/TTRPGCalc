import { useCallback, useEffect, useMemo, useState } from "react";
import { Container, Card, Button, Form, Row, Col, Spinner, Alert } from "react-bootstrap";
import SlotCard from "./SlotCard";
import Readout from "./Readout";
import ReplayDiff from "./ReplayDiff";
import {
    runScenario, replayScenario, listScenarios, loadScenario,
    createScenario, updateScenario, deleteScenario,
} from "./planModeApi";
import { WHERE_THE_LOOP_IS_WRONG, AVG_IS_ABSENT } from "./planVocabulary";
import { usePlanModeStore, LIMITS, slotsOf } from "../../store/planModeStore";
import { usePlanRecorderStore } from "../../store/planRecorderStore";
import { useGameDataStore } from "../../store/gameDataStore";

/*
    Plan mode: what a plan does over a thousand fights, rather than what one fight did.

    The mode prices decisions and does not make them. Every other tool in this space either answers one
    roll exactly, which the calculator already does, or runs a party through a fight while choosing the
    party's actions for it, which cannot answer a question about a gameplan because it writes the
    gameplan. What is being asked here is the author's own list, run until the noise settles.

    The page is three things in one column: the matchup, the lists, and what came back. They stay
    together because the premises and the numbers are the same object: two runs are comparable only
    when the premises match, and a readout on its own page is a readout somebody quotes without them.
*/

const seedFrom = () => Math.floor(Math.random() * 100000);

export default function PlanMode() {
    const { scenario, scenarioId, savedName, setField, addSlot, adopt, reset } = usePlanModeStore();
    const takes = usePlanRecorderStore(state => state.takes);
    const characterList = useGameDataStore(state => state.characterList);
    const globalEffects = useGameDataStore(state => state.globalEffects);
    const fetchGameData = useGameDataStore(state => state.fetchGameData);

    const [stored, setStored] = useState([]);
    const [busy, setBusy] = useState("");
    const [error, setError] = useState({ message: "", problems: [] });
    const [result, setResult] = useState(null);
    const [diff, setDiff] = useState(null);

    useEffect(() => { if (characterList.length === 0) fetchGameData(); }, [characterList.length, fetchGameData]);

    const refreshStored = useCallback(() => {
        listScenarios().then(setStored).catch(() => setStored([]));
    }, []);
    useEffect(() => { refreshStored(); }, [refreshStored]);

    const slots = useMemo(() => slotsOf(scenario), [scenario]);
    const conditions = useMemo(
        () => (globalEffects ?? []).map(e => e.name.toLowerCase()).sort(),
        [globalEffects],
    );

    const fail = (err) => setError({ message: err.message, problems: err.problems ?? [] });
    const clear = () => setError({ message: "", problems: [] });

    const onRun = async () => {
        clear(); setBusy("run"); setDiff(null);
        try {
            setResult(await runScenario(scenario));
        } catch (err) { setResult(null); fail(err); }
        finally { setBusy(""); }
    };

    const onReplay = async () => {
        clear(); setBusy("replay"); setResult(null);
        try {
            setDiff(await replayScenario(scenario, takes));
        } catch (err) {
            //A refusal here is a list of reasons the recording will not line up, which is worth showing whole
            setDiff({ ran: false, problems: err.problems?.length ? err.problems : [err.message] });
        } finally { setBusy(""); }
    };

    const onSave = async () => {
        clear(); setBusy("save");
        try {
            const saved = scenarioId
                ? await updateScenario(scenarioId, scenario)
                : await createScenario(scenario);
            adopt(saved.data, { id: saved.id, name: saved.name });
            refreshStored();
        } catch (err) { fail(err); }
        finally { setBusy(""); }
    };

    const onLoad = async (id) => {
        clear(); setBusy("load"); setResult(null); setDiff(null);
        try {
            const doc = await loadScenario(id);
            adopt(doc.data, { id: doc.id, name: doc.name });
        } catch (err) { fail(err); }
        finally { setBusy(""); }
    };

    const onDelete = async () => {
        if (!scenarioId) return;
        clear(); setBusy("delete");
        try {
            await deleteScenario(scenarioId);
            reset();
            refreshStored();
        } catch (err) { fail(err); }
        finally { setBusy(""); }
    };

    const runnable = slots.length > 0 && slots.every(s => s.characterId);

    return (
        <Container className="py-4">
            <div className="d-flex align-items-center gap-2 flex-wrap mb-2">
                <h2 className="mb-0">Plan mode</h2>
                {savedName && <span className="text-muted">saved as {savedName}</span>}
            </div>

            <p className="text-muted">{WHERE_THE_LOOP_IS_WRONG}</p>

            {error.message && (
                <Alert variant="warning" onClose={clear} dismissible>
                    <div>{error.message}</div>
                    {error.problems.map(p => <div className="small" key={p}>{p}</div>)}
                </Alert>
            )}

            <Card className="mb-3">
                <Card.Header>The matchup</Card.Header>
                <Card.Body>
                    <Row className="g-2 align-items-end">
                        <Col xs={12} md={4}>
                            <Form.Label className="small text-muted mb-0">Name</Form.Label>
                            <Form.Control
                                size="sm"
                                value={scenario.name}
                                onChange={(e) => setField("name", e.target.value)}
                            />
                        </Col>
                        <Col xs={6} md={2}>
                            <Form.Label className="small text-muted mb-0">Runs</Form.Label>
                            <Form.Control
                                size="sm" type="number" min={1} max={LIMITS.runs}
                                value={scenario.runs}
                                onChange={(e) => setField("runs", Number(e.target.value))}
                            />
                        </Col>
                        <Col xs={6} md={2}>
                            <Form.Label className="small text-muted mb-0">Round cap</Form.Label>
                            <Form.Control
                                size="sm" type="number" min={1} max={LIMITS.roundCap}
                                value={scenario.roundCap}
                                onChange={(e) => setField("roundCap", Number(e.target.value))}
                            />
                        </Col>
                        <Col xs={6} md={2}>
                            <Form.Label className="small text-muted mb-0">Seed</Form.Label>
                            <div className="d-flex gap-1">
                                <Form.Control
                                    size="sm" type="number"
                                    value={scenario.seed}
                                    onChange={(e) => setField("seed", Number(e.target.value))}
                                />
                                <Button size="sm" variant="outline-secondary" onClick={() => setField("seed", seedFrom())}>
                                    New
                                </Button>
                            </div>
                        </Col>
                        <Col xs={6} md={2}>
                            <Form.Label className="small text-muted mb-0">Out of the fight at</Form.Label>
                            <Form.Select
                                size="sm"
                                value={scenario.outRule}
                                onChange={(e) => setField("outRule", e.target.value)}
                            >
                                <option value="zeroHP">zero hit points</option>
                                <option value="dying">dying</option>
                            </Form.Select>
                        </Col>
                    </Row>

                    <div className="text-muted small mt-2">
                        A thousand runs puts the interval on a frequency at about 1.6 points, which is what makes
                        45 in 100 and 50 in 100 tellable apart. A hundred runs does not. The seed is what makes a
                        run arguable with: the same seed is the same thousand fights.
                    </div>

                    <div className="d-flex gap-2 flex-wrap mt-3">
                        <Button size="sm" onClick={() => addSlot("hero")} disabled={slots.length >= LIMITS.combatants}>
                            Add a hero
                        </Button>
                        <Button size="sm" variant="outline-danger" onClick={() => addSlot("foe")} disabled={slots.length >= LIMITS.combatants}>
                            Add a foe
                        </Button>
                        <Button size="sm" variant="outline-secondary" onClick={reset}>Start again</Button>

                        <div className="ms-auto d-flex gap-2 flex-wrap">
                            <Form.Select
                                size="sm" style={{ maxWidth: "14rem" }}
                                value={scenarioId ?? ""}
                                onChange={(e) => e.target.value && onLoad(e.target.value)}
                                aria-label="Load a saved scenario"
                            >
                                <option value="">load a saved scenario</option>
                                {stored.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                            </Form.Select>
                            <Button size="sm" variant="outline-primary" onClick={onSave} disabled={!!busy}>
                                {scenarioId ? "Save" : "Save as new"}
                            </Button>
                            {scenarioId && (
                                <Button size="sm" variant="outline-danger" onClick={onDelete} disabled={!!busy}>
                                    Delete
                                </Button>
                            )}
                        </div>
                    </div>
                </Card.Body>
            </Card>

            {slots.length === 0 && (
                <Card className="mb-3"><Card.Body className="text-muted">
                    Nobody is in this fight yet. Add a hero and something to fight, put characters in the slots,
                    and either draft each list from a fight you have played or write one from the top.
                </Card.Body></Card>
            )}

            {(scenario.heroes ?? []).map(slot => (
                <SlotCard key={slot.id} slot={slot} side="hero"
                    characters={characterList} conditions={conditions} slots={slots} />
            ))}
            {(scenario.foes ?? []).map(slot => (
                <SlotCard key={slot.id} slot={slot} side="foe"
                    characters={characterList} conditions={conditions} slots={slots} />
            ))}

            <Card className="mb-3">
                <Card.Body>
                    <div className="d-flex gap-2 flex-wrap align-items-center">
                        <Button onClick={onRun} disabled={!!busy || !runnable}>
                            {busy === "run" ? <Spinner animation="border" size="sm" /> : `Run ${scenario.runs} fights`}
                        </Button>
                        <Button variant="outline-primary" onClick={onReplay} disabled={!!busy || !runnable || takes.length === 0}>
                            {busy === "replay" ? <Spinner animation="border" size="sm" /> : `Replay the recorded fight (${takes.length})`}
                        </Button>
                        {!runnable && <span className="text-muted small">every slot needs somebody in it first</span>}
                        {takes.length === 0 && (
                            <span className="text-muted small">
                                nothing recorded yet: play a fight in the simulator and the actions come here
                            </span>
                        )}
                    </div>
                    <div className="text-muted small mt-2">{AVG_IS_ABSENT}</div>
                </Card.Body>
            </Card>

            <ReplayDiff result={diff} />
            <Readout result={result} />
        </Container>
    );
}
