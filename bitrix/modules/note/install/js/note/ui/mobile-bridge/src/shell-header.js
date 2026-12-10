import { Type } from 'main.core';
import { EventEmitter } from 'main.core.events';

import { NoteBridgeEvent } from './events';
import { NoteMobileBridge, onBridgeAttached } from './bridge';
import { NoteShellFeatures } from './shell-features';

const CHANGED_EVENT = 'changed';

type ShellHeaderButton = {
	id: string,
	icon: string,
	label: string,
	active?: boolean,
	disabled?: boolean,
	onPress: ({ target: ?HTMLElement }) => void,
};

type ShellHeaderState = {
	owner: string | null,
	title: string | void,
	buttons: Array<ShellHeaderButton>,
	back: (() => void) | void,
};

type ShellHeaderSources = {
	getFeatures: () => { settled: boolean, header: boolean },
	subscribeFeatures: (handler: () => void) => () => void,
	onBridgeAttached: (handler: () => void) => () => void,
	send: (name: string, data: Object) => boolean,
	subscribe: (name: string, handler: (data: Object) => void) => () => void,
};

function emptyState(): ShellHeaderState
{
	return { owner: null, title: undefined, buttons: [], back: undefined };
}

function readButtons(buttons: any): Array<ShellHeaderButton>
{
	if (!Type.isArray(buttons))
	{
		return [];
	}

	return buttons
		.filter((button: any) => Type.isPlainObject(button) && Type.isStringFilled(button.id))
		.map((button: Object) => ({ ...button }))
	;
}

function oncePerTick(callback: () => void): () => void
{
	let scheduled = false;

	return () => {
		if (scheduled)
		{
			return;
		}

		scheduled = true;
		queueMicrotask(() => {
			scheduled = false;
			callback();
		});
	};
}

export function createShellHeader(sources: ShellHeaderSources): Object
{
	const emitter = new EventEmitter();
	emitter.setEventNamespace('BX.Note.ShellHeader');

	let state: ShellHeaderState = emptyState();

	function toPayload(): Object
	{
		const payload = {
			buttons: state.buttons.map((button: ShellHeaderButton) => ({
				id: button.id,
				icon: button.icon,
				label: button.label,
				active: button.active === true,
				disabled: button.disabled === true,
			})),
		};
		if (Type.isString(state.title))
		{
			payload.title = state.title;
		}

		return payload;
	}

	// Without the confirmation of the shell nothing is sent: an older shell would ignore it anyway, and
	// one that draws its own header while the page draws the row would show the reader two bars.
	function sendToShell(): void
	{
		if (sources.getFeatures().header === true)
		{
			sources.send(NoteBridgeEvent.HEADER_SET, toPayload());
		}
	}

	// A route change sets the placeholder of the app and the header of the page in the same tick:
	// the shell gets only the last set, so an empty title never flashes.
	const scheduleSend = oncePerTick(sendToShell);

	function resendStored(): void
	{
		if (state.owner !== null)
		{
			scheduleSend();
		}
	}

	function change(next: ShellHeaderState): void
	{
		state = next;
		scheduleSend();
		emitter.emit(CHANGED_EVENT, { header: getState() });
	}

	function getState(): ShellHeaderState
	{
		return { ...state, buttons: [...state.buttons] };
	}

	sources.subscribeFeatures(resendStored);
	// Every announcement of the bridge may be a shell that has never heard of the header.
	sources.onBridgeAttached(resendStored);
	sources.subscribe(NoteBridgeEvent.HEADER_PRESS, (data: Object) => {
		const id = Type.isPlainObject(data) ? data.id : null;
		const button = Type.isStringFilled(id) ? state.buttons.find((item) => item.id === id) : null;
		if (button && button.disabled !== true && Type.isFunction(button.onPress))
		{
			button.onPress({ target: undefined });
		}
	});

	return {
		/**
		 * @param owner key of the screen; the last one to set the header owns it.
		 * @param header title (none - the shell shows its default one), buttons and the step back.
		 */
		set(owner: string, header: Object = {}): void
		{
			if (!Type.isStringFilled(owner))
			{
				return;
			}

			const given = Type.isPlainObject(header) ? header : {};
			change({
				owner,
				title: Type.isString(given.title) ? given.title : undefined,
				buttons: readButtons(given.buttons),
				back: Type.isFunction(given.back) ? given.back : undefined,
			});
		},

		/**
		 * Only the current owner clears the header: a screen leaving late must not wipe the one that
		 * has already taken its place.
		 */
		clear(owner: string): void
		{
			if (state.owner === null || owner !== state.owner)
			{
				return;
			}

			change(emptyState());
		},

		get: getState,

		subscribe(handler: (event: Object) => void): () => void
		{
			emitter.subscribe(CHANGED_EVENT, handler);

			return () => emitter.unsubscribe(CHANGED_EVENT, handler);
		},

		/**
		 * Whether the page draws the header itself, as the row of the browser and of an older shell.
		 */
		isRowVisible(): boolean
		{
			const features = sources.getFeatures();

			return features.settled === true
				&& features.header !== true
				&& (state.buttons.length > 0 || state.back !== undefined)
			;
		},
	};
}

/**
 * The only header of the page: in the shell that confirmed it - the native one, otherwise - the row.
 */
export const NoteShellHeader = createShellHeader({
	getFeatures: () => NoteShellFeatures.get(),
	subscribeFeatures: (handler) => NoteShellFeatures.subscribe(handler),
	onBridgeAttached,
	send: (name, data) => NoteMobileBridge.send(name, data),
	subscribe: (name, handler) => NoteMobileBridge.subscribe(name, handler),
});
