import { Runtime, Type } from 'main.core';

export type AiMessageEvent = { type: 'unavailable' } | {
	type: 'outgoing', operationId: string, chatId: number, fileId: number,
} | {
	type: 'accepted', operationId: string, messageId: number,
} | {
	type: 'unknown', operationId: string,
};

type Store = { subscribeAction(listener: (action: unknown) => void): () => void };
type MessengerCore = { getStore(): Store | null, getUserId(): number };

export class AiMessage
{
	#store: Store | null;
	#ready: () => Promise<Store>;
	#getUserId: () => number;
	#connect: (() => Promise<void>) | null = null;

	constructor(
		store: Store | null = null,
		getUserId?: () => number,
		ready?: () => Promise<Store>,
	)
	{
		let core: MessengerCore | null = null;
		this.#store = store;
		this.#getUserId = getUserId ?? (() => core?.getUserId() ?? 0);
		this.#ready = ready ?? (async () => {
			const extension = await Runtime.loadExtension('im.v2.application.core') as unknown as { Core: MessengerCore };
			core = extension.Core;
			const messengerStore = core.getStore();
			if (messengerStore === null)
			{
				throw new Error('Messenger store is unavailable.');
			}

			return messengerStore;
		});
	}

	connect(): Promise<void>
	{
		return this.#connect?.() ?? Promise.reject(new Error('Messenger subscription is unavailable.'));
	}

	subscribe(listener: (event: AiMessageEvent) => void): () => void
	{
		const onAction = (action: unknown): void => {
			if (!Type.isPlainObject(action) || !Type.isPlainObject(action.payload))
			{
				return;
			}
			const payload = action.payload;
			if (action.type === 'messages/add')
			{
				const copilot = Type.isPlainObject(payload.copilot) ? payload.copilot : null;
				const pageContext = Type.isPlainObject(copilot?.pageContext) ? copilot.pageContext : null;
				const custom = Type.isPlainObject(pageContext?.custom) ? pageContext.custom : null;
				const disk = Type.isPlainObject(custom?.disk) ? custom.disk : null;
				const marker = disk?.file;
				if (
					payload.sending !== true
					|| payload.authorId !== this.#getUserId()
					|| !isUuid(payload.temporaryId)
					|| !Type.isNumber(payload.chatId) || !Number.isSafeInteger(payload.chatId) || payload.chatId <= 0
					|| payload.dialogId !== `chat${payload.chatId}`
					|| !Type.isPlainObject(marker) || marker.entityType !== 'file' || marker.htmlEditor !== true
					|| !Type.isStringFilled(marker.objectId)
					|| !Number.isSafeInteger(Number(marker.objectId)) || Number(marker.objectId) <= 0
				)
				{
					return;
				}
				listener({
					type: 'outgoing',
					operationId: payload.temporaryId,
					chatId: payload.chatId,
					fileId: Number(marker.objectId),
				});
			}
			else if (isUuid(payload.id) && Type.isPlainObject(payload.fields))
			{
				if (action.type === 'messages/updateWithId' && Type.isNumber(payload.fields.id)
					&& Number.isSafeInteger(payload.fields.id)
					&& payload.fields.id > 0)
				{
					listener({ type: 'accepted', operationId: payload.id, messageId: payload.fields.id });
				}
				else if (action.type === 'messages/update' && payload.fields.error === true)
				{
					listener({ type: 'unknown', operationId: payload.id });
				}
			}
		};
		let disposed = false;
		let unsubscribe: (() => void) | null = null;
		let pending: Promise<void> | null = null;
		this.#connect = async (): Promise<void> => {
			if (unsubscribe === null)
			{
				pending ??= this.#ready().then((store) => {
					if (!disposed)
					{
						unsubscribe = store.subscribeAction(onAction);
					}
				}).finally(() => {
					pending = null;
				});
				await pending;
			}

			if (disposed)
			{
				throw new Error('Messenger subscription is disposed.');
			}
		};

		if (this.#store !== null)
		{
			unsubscribe = this.#store.subscribeAction(onAction);
		}

		return () => {
			disposed = true;
			this.#connect = null;
			unsubscribe?.();
			unsubscribe = null;
		};
	}
}

function isUuid(value: unknown): value is string
{
	return Type.isString(value) && /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(value);
}
