export { useNotesStore } from './stores/notes';
export { createConnectionIndex, resolveConnectionMidpoint, resolveMarkerPosition } from './utils/anchor';
export { PIN_SIZE, PIN_TIP_X, PIN_TIP_Y } from './utils/pin';

export type {
	NewNote,
	NoteAnchor,
	NoteAnchorType,
	NotePoint,
	NotesState,
	TemplateNote,
	TemplateNoteLimits,
	TemplateNoteMessage,
	WrittenMessageOutcome,
} from './types';

export type { NoteConnectionIndex, NoteSchemaConnection, NoteSchemaRect, NotesSchema } from './utils/anchor';
