import { useEffect, useRef, useState } from "react";
import { apiFetch } from "../../auth";
import { BACKEND_BASE_URL } from "../../config";
import { featureFocusPoints } from "../../data/classFeatures";
import {
    DEFAULT_CHARACTER_STATS, buildCharacterPayload, buildClassConfig, classOptionFields, formFromCharacter,
    loadBuilder, mergeStats,
} from "./characterForm";
import { useStatBuilder } from "./useStatBuilder";

//Every editable value on the sheet, loaded from the saved character or seeded from an import
export function useCharacterForm({ characterID, isNew, imported }) {
    const [characterStorage, setCharacterStorage] = useState([]);
    const [characterName, setCharacterName] = useState("");
    const [level, setLevel] = useState(1);
    const [imgUrl, setImgUrl] = useState("");
    const [characterStats, setCharacterStats] = useState(DEFAULT_CHARACTER_STATS);
    const [resistances, setResistances] = useState([]);
    const [weaknesses, setWeaknesses] = useState([]);
    const [immunities, setImmunities] = useState([]);
    const [classFeature, setClassFeature] = useState("");
    const [classStyle, setClassStyle] = useState("");
    const [classConfig, setClassConfig] = useState({});
    //Empty for anyone who does not cast, which switches the tracking off
    const [resources, setResources] = useState({ focusPoints: 0, spellSlots: [] });
    const builder = useStatBuilder({ isNew, level, characterStats, setCharacterStats });
    //The payload as loaded, null until then; the auto-save compares against it
    const loadedSnapshotRef = useRef(null);

    const chooseFeature = (feature) => {
        setClassFeature(feature);
        setClassStyle("");
        setClassConfig(feature ? buildClassConfig(feature) : {});
        //Seeded only when nothing was recorded, so a pool the player already set is never overwritten
        const focus = featureFocusPoints(feature);
        if (focus > 0) setResources(prev => (prev.focusPoints ? prev : { ...prev, focusPoints: focus }));
    };

    const applyClassOption = (fields) => {
        setClassFeature(fields.classFeature);
        setClassStyle(fields.classStyle);
        setClassConfig(fields.classConfig);
    };

    const loadCharacter = (char) => {
        const form = formFromCharacter(char);
        setCharacterName(form.characterName);
        setLevel(form.level);
        setCharacterStats(form.characterStats);
        setImgUrl(form.imgUrl);
        setResistances(form.resistances);
        setWeaknesses(form.weaknesses);
        setImmunities(form.immunities);
        setResources(form.resources);
        applyClassOption(form);
        builder.applyBuilder(form);
        loadedSnapshotRef.current = JSON.stringify(buildCharacterPayload(form));
    };

    //An importer that only has totals sends no builder, and its totals stay as typed values
    const seedFromImport = () => {
        setCharacterName(imported.characterName ?? "");
        setLevel(imported.level ?? 1);
        setCharacterStats(prev => mergeStats(prev, imported.flatStats ?? {}));
        builder.applyBuilder(loadBuilder(imported.builder));
        if (imported.resistances) setResistances(imported.resistances);
        if (imported.weaknesses) setWeaknesses(imported.weaknesses);
        if (imported.immunities) setImmunities(imported.immunities);
        if (imported.resources) setResources(imported.resources);
        applyClassOption(classOptionFields(imported.classOption));
    };

    useEffect(() => {
        const fetchCharacters = async () => {
            try {
                const res = await apiFetch(`${BACKEND_BASE_URL}/characters`, { method: "GET" });
                if (!res) return;
                const data = await res.json();
                setCharacterStorage(data);
                const char = isNew ? null : data.find(c => c._id === characterID);
                if (char) loadCharacter(char);
            } catch (err) {
                console.error(err);
            }
        };
        fetchCharacters();
    }, [characterID, isNew]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (isNew && imported) seedFromImport();
    }, [isNew, imported]); // eslint-disable-line react-hooks/exhaustive-deps

    const { proficiencies, dcAbility, armour, derivedStats } = builder;
    return {
        values: {
            characterName, level, characterStats, imgUrl, resistances, weaknesses, immunities, classFeature, classStyle,
            classConfig, proficiencies, dcAbility, armour, derivedStats, resources, characterStorage,
        },
        builder, loadedSnapshotRef, chooseFeature,
        setCharacterStorage, setCharacterName, setLevel, setImgUrl, setCharacterStats, setResistances, setWeaknesses,
        setImmunities, setClassStyle, setClassConfig, setResources,
    };
}
