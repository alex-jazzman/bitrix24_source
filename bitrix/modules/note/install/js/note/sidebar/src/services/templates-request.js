import { BaseEvent, EventEmitter } from 'main.core.events';

import { NoteEvent } from './note-events';

// The window of the templates lives with the app shell; the sidebar and the editor only ask for it.
export function requestTemplates(): void
{
	EventEmitter.emit(NoteEvent.TEMPLATES_OPEN_REQUESTED, new BaseEvent({ data: {} }));
}
