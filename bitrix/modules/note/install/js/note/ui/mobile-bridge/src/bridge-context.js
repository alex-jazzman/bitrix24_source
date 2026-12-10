import { EventEmitter } from 'main.core.events';

const NOTE_MOBILE_BRIDGE_EVENT = 'BX.Note.MobileBridgeContext:changed';

let declared: boolean = false;

// The page learns it lives inside the native shell only when the shell announces its bridge, and that
// happens after the first frame. So the answer is a subscription, not a value read once at start.
export const NoteMobileBridgeContext = {
	set(value: boolean): void
	{
		const next = value === true;
		if (next === declared)
		{
			return;
		}

		declared = next;
		EventEmitter.emit(NOTE_MOBILE_BRIDGE_EVENT, { declared: next });
	},

	get(): boolean
	{
		return declared;
	},

	subscribe(handler: (event: Object) => void): () => void
	{
		EventEmitter.subscribe(NOTE_MOBILE_BRIDGE_EVENT, handler);

		return () => EventEmitter.unsubscribe(NOTE_MOBILE_BRIDGE_EVENT, handler);
	},
};
