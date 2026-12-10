import { Event, Page, Text, Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { type MessageEvent as SliderMessageEvent, type SliderManager } from 'main.sidepanel';

export type PrivateSharingChange = { objectId: number, eventId: string };

type ChangeHandler = (change: PrivateSharingChange) => void;
type RootWindow = Window & { BX?: { SidePanel?: { Instance?: SliderManager } } };

const eventName = 'Disk.Sharing:onPrivateChanged';
const sidePanelEventName = 'SidePanel.Slider:onMessage';
const retainedEventLimit = 256;
const handlers = new Set<ChangeHandler>();
const seenEvents = new Set<string>();
let listening = false;

function isChange(value: unknown): value is PrivateSharingChange
{
	return Type.isPlainObject(value)
		&& Type.isInteger(value.objectId)
		&& value.objectId > 0
		&& Type.isStringFilled(value.eventId)
	;
}

function onLocalChange(event: BaseEvent<unknown>): void
{
	const change = event.getData();
	if (!isChange(change) || seenEvents.has(change.eventId))
	{
		return;
	}

	seenEvents.add(change.eventId);
	if (seenEvents.size > retainedEventLimit)
	{
		const oldestEventId = seenEvents.values().next().value;
		if (oldestEventId)
		{
			seenEvents.delete(oldestEventId);
		}
	}

	for (const handler of handlers)
	{
		handler({ objectId: change.objectId, eventId: change.eventId });
	}
}

function onSidePanelMessage(event: BaseEvent<SliderMessageEvent[]>): void
{
	const [message] = event.getData() ?? [];
	if (message?.getEventId() === eventName && isChange(message.getData()))
	{
		EventEmitter.emit(eventName, new BaseEvent({ data: message.getData() }));
	}
}

function onNativeMessage(event: MessageEvent<unknown>): void
{
	if (event.origin !== location.origin || event.source === window || !event.source)
	{
		return;
	}

	try
	{
		if ((event.source as Window).opener !== window)
		{
			return;
		}
	}
	catch
	{
		return;
	}

	if (Type.isPlainObject(event.data) && event.data.type === eventName && isChange(event.data))
	{
		EventEmitter.emit(eventName, new BaseEvent({ data: event.data }));
	}
}

function stopListening(): void
{
	if (!listening)
	{
		return;
	}

	EventEmitter.unsubscribe(eventName, onLocalChange);
	EventEmitter.unsubscribe(sidePanelEventName, onSidePanelMessage);
	Event.unbind(window, 'message', onNativeMessage);
	Event.unbind(window, 'pagehide', onPageHide);
	seenEvents.clear();
	listening = false;
}

function onPageHide(event: PageTransitionEvent): void
{
	if (event.persisted)
	{
		return;
	}
	handlers.clear();
	stopListening();
}

export function subscribePrivateSharingChanged(handler: ChangeHandler): () => void
{
	handlers.add(handler);
	if (!listening)
	{
		EventEmitter.subscribe(eventName, onLocalChange);
		EventEmitter.subscribe(sidePanelEventName, onSidePanelMessage);
		Event.bind(window, 'message', onNativeMessage);
		Event.bind(window, 'pagehide', onPageHide);
		listening = true;
	}

	return () => {
		handlers.delete(handler);
		if (handlers.size === 0)
		{
			stopListening();
		}
	};
}

export function emitPrivateSharingChanged(objectId: number): PrivateSharingChange
{
	if (!Type.isInteger(objectId) || objectId <= 0)
	{
		throw new TypeError('Object ID must be a positive integer');
	}

	const change = { objectId, eventId: Text.getRandom(32) };
	EventEmitter.emit(eventName, new BaseEvent({ data: change }));
	try
	{
		const rootWindow = Page.getRootWindow() as RootWindow;
		const manager = rootWindow.BX?.SidePanel?.Instance;
		if (Type.isFunction(manager?.getSliderByWindow) && Type.isFunction(manager?.postMessage))
		{
			const slider = manager.getSliderByWindow(window);
			if (slider)
			{
				manager.postMessage(slider, eventName, change);
			}
		}
	}
	catch
	{
		// The root manager may become unavailable during slider disposal.
	}

	try
	{
		const opener = window.opener as Window | null;
		if (opener && !opener.closed && opener.location.origin === location.origin)
		{
			opener.postMessage({ type: eventName, ...change }, location.origin);
		}
	}
	catch
	{
		// The opener may close or navigate between the checks and delivery.
	}

	return change;
}
