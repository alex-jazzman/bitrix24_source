import { readSavedCustomSectionState, type SavedCustomSectionState } from '../after-save/after-save';

// The workplaces the form showed when it was opened, sent with the save as fields[customSectionsSnapshot]:
// the server deletes or renames only the workplaces of this list, so a workplace created or renamed in
// another tab after the opening is left as it is.
export type CustomSectionSnapshotEntry = {
	id: number;
	title: string;
};

export type WorkspaceUpdate = {
	id: number;
	title: string;
};

type SectionLike = {
	id: number | string;
	title: string;
};

function isObjectLike(raw: unknown): boolean
{
	return raw !== null && raw !== undefined && Object(raw) === raw;
}

function readRecord(raw: unknown): Record<string, unknown> | null
{
	return (isObjectLike(raw) && !Array.isArray(raw)) ? raw as Record<string, unknown> : null;
}

// Only a saved workplace: a positive integer or its string form. The temporary `new_<random>` id of
// the inline editor and "0" are not workplaces of the server yet.
function readSavedSectionId(raw: unknown): number | null
{
	if (Number.isInteger(raw))
	{
		return (raw as number) > 0 ? raw as number : null;
	}

	const text = isObjectLike(raw) ? '' : String(raw ?? '').trim();
	const id = /^\d+$/.test(text) ? Number(text) : 0;

	return id > 0 ? id : null;
}

export function buildCustomSectionsSnapshot(sections: unknown): CustomSectionSnapshotEntry[]
{
	if (!Array.isArray(sections))
	{
		return [];
	}

	const snapshot: CustomSectionSnapshotEntry[] = [];
	sections.forEach((raw: unknown) => {
		const section = readRecord(raw);
		const id = section === null ? null : readSavedSectionId(section.id);
		if (id === null || snapshot.some((entry) => entry.id === id))
		{
			return;
		}

		snapshot.push({ id, title: String(section?.title ?? '') });
	});

	return snapshot;
}

export function renameInCustomSectionsSnapshot(
	snapshot: CustomSectionSnapshotEntry[],
	id: number,
	title: string,
): CustomSectionSnapshotEntry[]
{
	return snapshot.map((entry) => (entry.id === id ? { id: entry.id, title } : { ...entry }));
}

// An empty list is dropped by the form encoding, and then the server sees no snapshot at all.
export function encodeCustomSectionsSnapshot(
	snapshot: CustomSectionSnapshotEntry[],
): CustomSectionSnapshotEntry[] | ''
{
	return snapshot.length > 0 ? snapshot.map((entry) => ({ ...entry })) : '';
}

// The snapshot after a save that re-seeds the open form: the workplaces of the answer, which the form shows
// from now on. An answer without them keeps the current snapshot.
export function takeCustomSectionsSnapshotFromSaveResponse(
	current: CustomSectionSnapshotEntry[],
	responseData: unknown,
): CustomSectionSnapshotEntry[]
{
	const saved = readSavedCustomSectionState(responseData);

	return saved === null
		? current.map((entry) => ({ ...entry }))
		: buildCustomSectionsSnapshot(saved.customSections);
}

// What a save that keeps the form open re-seeds from its answer: the workplace list of the form and the snapshot
// together, or neither. Null when the form stays as it is: an edit made during the request keeps it dirty (a snapshot
// ahead of the shown list would delete or rename the workplaces the form does not show), or the answer has no list.
export function resolveSavedInPlaceCustomSections(
	isClean: boolean,
	responseData: unknown,
): SavedCustomSectionState | null
{
	return isClean ? readSavedCustomSectionState(responseData) : null;
}

// The data of the toolbar event a workplace slider sends after its save, in another tab as well.
export function readWorkspaceUpdate(data: unknown): WorkspaceUpdate | null
{
	const record = readRecord(data);
	if (record === null)
	{
		return null;
	}

	const id = Number.parseInt(String(record.intranetCustomSectionId ?? ''), 10);
	const title = String(record.title ?? '');
	if (!Number.isFinite(id) || id <= 0 || title === '')
	{
		return null;
	}

	return { id, title };
}

// The workplace list and the selection after the event: the workplace gets the new title or joins the
// list, and joins the selection; it becomes primary only if nothing is chosen.
export function applyWorkspaceUpdate<T extends SectionLike>(
	sections: T[],
	selectedIds: Array<number | string>,
	update: WorkspaceUpdate,
): { customSections: Array<T | SectionLike>, selectedIds: Array<number | string> }
{
	const isUpdated = (id: number | string): boolean => Number.parseInt(String(id), 10) === update.id;
	const known = sections.some((section) => isUpdated(section.id));
	const customSections: Array<T | SectionLike> = sections.map(
		(section) => (isUpdated(section.id) ? { ...section, title: update.title } : section),
	);
	if (!known)
	{
		customSections.push({ id: update.id, title: update.title });
	}

	const nextSelectedIds = [...selectedIds];
	if (!nextSelectedIds.some((id) => isUpdated(id)))
	{
		nextSelectedIds.push(update.id);
	}

	return { customSections, selectedIds: nextSelectedIds };
}

// The snapshot one form keeps from the opening to its close: built from the workplaces of the opened
// form, renamed by the toolbar event, replaced by the answer of a save only when the form list is re-seeded
// from it: a save that finds an edit made during the request leaves both as they are.
export class CustomSectionsSnapshotState
{
	#entries: CustomSectionSnapshotEntry[];

	constructor(sections: unknown)
	{
		this.#entries = buildCustomSectionsSnapshot(sections);
	}

	get(): CustomSectionSnapshotEntry[]
	{
		return this.#entries.map((entry) => ({ ...entry }));
	}

	rename(id: number, title: string): void
	{
		this.#entries = renameInCustomSectionsSnapshot(this.#entries, id, title);
	}

	takeFromSaveResponse(responseData: unknown): void
	{
		this.#entries = takeCustomSectionsSnapshotFromSaveResponse(this.#entries, responseData);
	}
}
