import { type LocationDraft } from './types';

export function requiresApplyNavigation(draft: LocationDraft): boolean
{
	return !draft.id || draft.external.some((row) => (row.id && row.removed) || (!row.id && !row.removed));
}
