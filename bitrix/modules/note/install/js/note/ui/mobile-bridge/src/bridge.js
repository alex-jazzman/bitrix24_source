import { Event, Type } from 'main.core';
import { NoteBridgeEvent } from './events';
import { NoteMobileBridgeContext } from './bridge-context';
import { isPortalUrl } from './url-guard';

const BRIDGE_READY_EVENT = 'BXNativeBridgeReady';

// What the page is allowed to say. The names the shell sends are deliberately out: an event of the
// app sent from the web is not part of the contract.
const OUTGOING_EVENTS = Object.freeze([
	NoteBridgeEvent.PAGE_READY,
	NoteBridgeEvent.NAVIGATION_STATE,
	NoteBridgeEvent.LINK_OPEN,
	NoteBridgeEvent.FILE_OPEN,
	NoteBridgeEvent.FILE_PICK,
	NoteBridgeEvent.FILE_TEXT_PICK,
	NoteBridgeEvent.FILE_IMPORT_PICK,
	NoteBridgeEvent.FILE_UPLOAD_CANCEL,
	NoteBridgeEvent.SHEET_OPEN,
	NoteBridgeEvent.SHEET_CLOSE,
	NoteBridgeEvent.HEADER_SET,
	NoteBridgeEvent.TOAST_SHOW,
	NoteBridgeEvent.CLIPBOARD_COPY,
	NoteBridgeEvent.PEOPLE_PICK,
]);

// The page must not trust the shell, and the shell must not trust the page either: an address leaves
// this page only through the same rule that lets one in.
const OUTGOING_URL_RULE = Object.freeze({
	[NoteBridgeEvent.PAGE_READY]: { allowAbsoluteExternal: false },
	[NoteBridgeEvent.FILE_OPEN]: { allowAbsoluteExternal: false },
	[NoteBridgeEvent.LINK_OPEN]: { allowAbsoluteExternal: true },
});

// A reader is free to press the file button twice, and the picker of the app answers late and out of
// order: a notification under a label this page never asked for belongs to somebody else's press.
const REQUESTED_PICK_LIMIT = 16;

const handlersByEvent: Map<string, Set<Function>> = new Map();
const requestedPickIds: Array<string> = [];
let attachedBridge = null;
let shellSecret: ?string = null;
// Only the authenticated announcement resets shell navigation, once per page load.
let pageReadySent = false;
let pageReadyAsked = false;

const pageReadyAskedListeners: Set<Function> = new Set();
const pageReadyListeners: Set<Function> = new Set();
const bridgeAttachedListeners: Set<Function> = new Set();

function addListener(listeners: Set<Function>, handler: Function): () => void
{
	if (!Type.isFunction(handler))
	{
		return () => {};
	}

	listeners.add(handler);

	return () => {
		listeners.delete(handler);
	};
}

/**
 * For the neighbours of the bridge inside this extension, not for the page: heard once, when the page
 * first asks to be announced, whether the bridge is there or not.
 */
export function onPageReadyAsked(handler: () => void): () => void
{
	return addListener(pageReadyAskedListeners, handler);
}

/**
 * For the neighbours of the bridge inside this extension, not for the page: heard once, right after
 * `note:page:ready` has reached the shell.
 */
export function onPageReadySent(handler: () => void): () => void
{
	return addListener(pageReadyListeners, handler);
}

/**
 * For the neighbours of the bridge inside this extension, not for the page: heard on every new
 * announcement of the bridge, each one a new object.
 */
export function onBridgeAttached(handler: () => void): () => void
{
	return addListener(bridgeAttachedListeners, handler);
}

function getNativeBridge(): Object | null
{
	const bridge = globalThis.window?.BXNativeBridge;

	return Type.isFunction(bridge?.sendEvent) ? bridge : null;
}

function readEventName(event: Object): string
{
	const name = event.eventType || event.type || event.name;

	return Type.isStringFilled(name) ? name : '';
}

function readEventData(event: Object): Object
{
	if (Type.isPlainObject(event.data))
	{
		return event.data;
	}

	if (Type.isPlainObject(event.params))
	{
		return event.params;
	}

	return {};
}

function rememberPick(pickId: string): void
{
	if (!Type.isStringFilled(pickId))
	{
		return;
	}

	requestedPickIds.push(pickId);
	if (requestedPickIds.length > REQUESTED_PICK_LIMIT)
	{
		requestedPickIds.shift();
	}
}

// The answers of the pickers carry the label the page asked with; every other event of the shell is
// addressed to the page as a whole and has nothing to be told apart by.
const LABELLED_NOTIFICATIONS = Object.freeze([
	NoteBridgeEvent.FILE_PICKED,
	NoteBridgeEvent.FILE_TEXT_PICKED,
	NoteBridgeEvent.PEOPLE_PICKED,
	NoteBridgeEvent.FILE_IMPORT_READING,
	NoteBridgeEvent.FILE_IMPORT_CHUNK,
	NoteBridgeEvent.FILE_IMPORT_PICKED,
]);

const LABELLED_REQUESTS = Object.freeze([
	NoteBridgeEvent.FILE_PICK,
	NoteBridgeEvent.FILE_TEXT_PICK,
	NoteBridgeEvent.FILE_IMPORT_PICK,
	NoteBridgeEvent.PEOPLE_PICK,
]);

function isOwnNotification(name: string, data: Object): boolean
{
	return !LABELLED_NOTIFICATIONS.includes(name) || requestedPickIds.includes(data.pickId);
}

function receiveSecret(value: mixed): void
{
	if (!Type.isString(value) || value.length !== 64 || !/^[0-9a-f]{64}$/.test(value))
	{
		return;
	}

	shellSecret = value;
	announcePageReady();
}

function dispatchIncoming(event: Object): void
{
	const incoming = Type.isPlainObject(event) ? event : {};
	const name = readEventName(incoming);
	if (name === NoteBridgeEvent.SHELL_SECRET)
	{
		receiveSecret(readEventData(incoming).secret);

		return;
	}

	const handlers = handlersByEvent.get(name);
	if (!handlers || handlers.size === 0)
	{
		return;
	}

	const data = readEventData(incoming);
	if (!isOwnNotification(name, data))
	{
		return;
	}

	handlers.forEach((handler: Function) => handler(data));
}

// The bridge is announced asynchronously and more than once, every time as a new object. Subscribing
// once at load costs the connection on the second announcement - the single most expensive defect
// this bridge has.
function attachToBridge(): void
{
	const bridge = getNativeBridge();
	if (!bridge || bridge === attachedBridge)
	{
		return;
	}

	attachedBridge = bridge;
	if (Type.isFunction(bridge.onReceiveEvent))
	{
		bridge.onReceiveEvent(dispatchIncoming);
	}

	NoteMobileBridgeContext.set(true);
	announcePageReady();
	bridgeAttachedListeners.forEach((handler: Function) => handler());
}

// Requests without trust only ask for delivery; they must not consume the authenticated announcement.
function announcePageReady(): void
{
	if (pageReadySent || !pageReadyAsked)
	{
		return;
	}

	const payload = { url: String(globalThis.window?.location?.href ?? '') };
	if (shellSecret === null)
	{
		NoteMobileBridge.send(NoteBridgeEvent.PAGE_READY, payload);

		return;
	}

	pageReadySent = true;
	pageReadySent = NoteMobileBridge.send(NoteBridgeEvent.PAGE_READY, payload);
	if (pageReadySent)
	{
		pageReadyListeners.forEach((handler: Function) => handler());
	}
}

export const NoteMobileBridge = {
	isAvailable(): boolean
	{
		return getNativeBridge() !== null;
	},

	// The page asks for delivery until trusted, then announces itself once per load.
	announceReady(): void
	{
		if (!pageReadyAsked)
		{
			pageReadyAsked = true;
			pageReadyAskedListeners.forEach((handler: Function) => handler());
		}
		announcePageReady();
	},

	/**
	 * @param name one of NoteBridgeEvent, of those the page is allowed to send.
	 * @param data payload of the contract for that name.
	 * @returns whether the event reached the shell.
	 */
	send(name: string, data: Object = {}): boolean
	{
		if (!OUTGOING_EVENTS.includes(name))
		{
			return false;
		}

		if (shellSecret === null && name !== NoteBridgeEvent.PAGE_READY)
		{
			return false;
		}

		const payload = Type.isPlainObject(data) ? { ...data } : {};
		if (shellSecret === null)
		{
			delete payload.secret;
		}
		else
		{
			payload.secret = shellSecret;
		}

		const urlRule = OUTGOING_URL_RULE[name];
		if (urlRule && !isPortalUrl(payload.url, urlRule))
		{
			console.error(`[note] mobile bridge: blocked ${name} with a disallowed address`);

			return false;
		}

		const bridge = getNativeBridge();
		if (!bridge)
		{
			return false;
		}

		try
		{
			bridge.sendEvent(name, payload);
			if (LABELLED_REQUESTS.includes(name))
			{
				rememberPick(payload.pickId);
			}

			return true;
		}
		catch
		{
			console.error('[note] mobile bridge: event delivery failed');

			return false;
		}
	},

	/**
	 * @param name one of NoteBridgeEvent, of those the shell sends.
	 * @param handler receives the payload of the event.
	 * @returns unsubscribe function.
	 */
	subscribe(name: string, handler: (data: Object) => void): () => void
	{
		if (!Type.isStringFilled(name) || !Type.isFunction(handler))
		{
			return () => {};
		}

		const handlers = handlersByEvent.get(name) ?? new Set();
		handlers.add(handler);
		handlersByEvent.set(name, handlers);

		return () => {
			handlersByEvent.get(name)?.delete(handler);
		};
	},
};

if (globalThis.document)
{
	Event.bind(document, BRIDGE_READY_EVENT, attachToBridge);
	attachToBridge();
}
