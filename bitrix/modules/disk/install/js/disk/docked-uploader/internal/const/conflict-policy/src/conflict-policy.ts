// Folder-level name-conflict policy (AC-071/AC-072). The values are the wire values
// of the backend enum Bitrix\Disk\Internal\Enum\DockedUpload\ConflictPolicy and travel
// unchanged in create (API-01) and createFolderTree (API-04).

export const ConflictPolicy = Object.freeze({
	Skip: 'skip',
	ReplaceAll: 'replace_all',
});

export type ConflictPolicyValue = typeof ConflictPolicy[keyof typeof ConflictPolicy];
