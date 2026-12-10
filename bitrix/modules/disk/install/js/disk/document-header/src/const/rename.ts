/**
 * Why the rename did not happen. `InvalidName` belongs next to the input - it is about the entered
 * value; everything else is about the attempt and is reported away from the field.
 */
export const RenameRefusal = Object.freeze({
	InvalidName: 'invalidName',
	Refused: 'refused',
} as const);

export type RenameRefusalValue = typeof RenameRefusal[keyof typeof RenameRefusal];

export type RenameResult = { success: true, name: string, editorSynchronized: boolean }
	| { success: false, refusal: RenameRefusalValue, message: string };
