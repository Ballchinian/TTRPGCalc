import type { SavedAction } from "../../store/gameDataStore";

export interface PickerItem {
    name: string;
    tags: string[];
    description?: string;
}

const toItem = ({ name, description, group, tradition }: SavedAction): PickerItem =>
    ({ name, description, tags: group ? [group] : tradition ?? [] });

export const pickerItems = (actions: SavedAction[] = []) => actions.map(toItem);
