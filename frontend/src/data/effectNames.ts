export const OFF_GUARD = "off-guard";

//Saved battles hold the pre-remaster name
const CURRENT_NAMES: Partial<Record<string, string>> = { "inspired-courage": "Courageous Anthem" };

export const effectLabel = (slug: string) => CURRENT_NAMES[slug] ?? slug;
