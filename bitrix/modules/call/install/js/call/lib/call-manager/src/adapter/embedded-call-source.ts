import { Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';

import {
	type CallEventHandler,
	type CallHandle,
	type LegacyCallInstance,
	type RecentCallsSource,
} from 'call.engine.registry';
import { type EmbeddedCallKey } from 'call.lib.embedded-chat-host';

import {
	type EmbeddedCallLifecycleHandlers,
	type EmbeddedCallSource,
	type RoutedCall,
} from '../service/embedded-chat-router';

const CALL_CREATED_EVENT = 'CallEvents::callCreated';
const CALL_DESTROYED_EVENT = 'CallEvents::callDestroyed';
const CALL_START_FAILED_EVENT = 'CallEvents::callStartFailed';

type EmbeddedCallSourceDeps = {
	getActiveCall: () => CallHandle | null,
	events: {
		subscribe: (event: string, handler: (baseEvent: BaseEvent) => void) => void,
		unsubscribe: (event: string, handler: (baseEvent: BaseEvent) => void) => void,
	},
	// Read at subscription time: the engine provides its recent source only after engineRegistry.create().
	recentSource: () => RecentCallsSource,
};

type CreatedCall = {
	id?: unknown,
	uuid?: unknown,
	associatedEntity?: { id?: string },
};

function toLegacyId(rawId: unknown): number | null
{
	if (!Type.isNumber(rawId) && !Type.isString(rawId))
	{
		return null;
	}

	const id = Number(rawId);

	return Number.isInteger(id) && id > 0 ? id : null;
}

function keyOf(uuid: unknown, rawId: unknown): EmbeddedCallKey
{
	return {
		uuid: Type.isStringFilled(uuid) ? uuid : null,
		id: toLegacyId(rawId),
	};
}

function createdCallOf(baseEvent: BaseEvent): RoutedCall | null
{
	const call: CreatedCall | undefined = baseEvent.getData()?.[0]?.call;
	const dialogId = call?.associatedEntity?.id;
	if (!dialogId)
	{
		return null;
	}

	return { key: keyOf(call.uuid, call.id), dialogId, instance: call };
}

// The JWT engine tells the uuid of the destroyed call, the legacy one its id.
function isDestroyedCall(call: RoutedCall, callId: unknown): boolean
{
	if (call.key.uuid !== null && call.key.uuid === callId)
	{
		return true;
	}

	return call.key.id !== null && call.key.id === toLegacyId(callId);
}

/**
 * The engine tells of a call before route() asks for it: an incoming call is created while it rings, a join
 * creates its call before it opens the chat. The active call is there only with somebody in it, so the calls
 * the engine created are kept until it destroys them, the latest one per dialog. The source is built with the call
 * manager, before any call of the page.
 */
export const createEmbeddedCallSource = (deps: EmbeddedCallSourceDeps): EmbeddedCallSource => {
	const createdCalls: Map<string, RoutedCall> = new Map();

	deps.events.subscribe(CALL_CREATED_EVENT, (baseEvent: BaseEvent): void => {
		const call = createdCallOf(baseEvent);
		if (call)
		{
			createdCalls.set(call.dialogId, call);
		}
	});
	deps.events.subscribe(CALL_DESTROYED_EVENT, (baseEvent: BaseEvent): void => {
		const callId: unknown = baseEvent.getData()?.[0]?.callId;
		createdCalls.forEach((call: RoutedCall, dialogId: string): void => {
			if (isDestroyedCall(call, callId))
			{
				createdCalls.delete(dialogId);
			}
		});
	});

	return {
		// The active call goes first: a child call of switchToChildCall() is never told by callCreated.
		getDialogCall(dialogId: string): RoutedCall | null
		{
			const active = deps.getActiveCall();
			if (active && active.dialogId === dialogId)
			{
				return {
					key: keyOf(active.uuid, active.raw?.id),
					dialogId,
					instance: active.raw,
				};
			}

			return createdCalls.get(dialogId) ?? null;
		},

		onCallCreated(listener: (call: RoutedCall) => void): () => void
		{
			const handler = (baseEvent: BaseEvent): void => {
				const call = createdCallOf(baseEvent);
				if (call)
				{
					listener(call);
				}
			};
			deps.events.subscribe(CALL_CREATED_EVENT, handler);

			return (): void => {
				deps.events.unsubscribe(CALL_CREATED_EVENT, handler);
			};
		},

		onCallStartFailed(listener: () => void): () => void
		{
			const handler = (): void => listener();
			deps.events.subscribe(CALL_START_FAILED_EVENT, handler);

			return (): void => {
				deps.events.unsubscribe(CALL_START_FAILED_EVENT, handler);
			};
		},

		onCallLifecycle(call: RoutedCall, handlers: EmbeddedCallLifecycleHandlers): () => void
		{
			const source = deps.recentSource();
			const instance = call.instance as LegacyCallInstance;
			const handleJoin: CallEventHandler = () => handlers.onJoin();
			const handleEnd: CallEventHandler = () => handlers.onEnd();
			// The user leaving the call, here or on another device, ends the wait as its destruction does.
			const listeners: Array<[string, CallEventHandler]> = [
				[source.callEvent.onJoin, handleJoin],
				[source.callEvent.onLeave, handleEnd],
				[source.callEvent.onDestroy, handleEnd],
			];
			listeners.forEach(([event, handler]) => source.addCallListener(instance, event, handler));

			return (): void => {
				listeners.forEach(([event, handler]) => source.removeCallListener(instance, event, handler));
			};
		},
	};
};
