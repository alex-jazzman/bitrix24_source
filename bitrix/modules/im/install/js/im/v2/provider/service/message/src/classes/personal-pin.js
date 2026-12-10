import { type Store } from 'ui.vue3.vuex';

import { Core } from 'im.v2.application.core';
import { RestMethod } from 'im.v2.const';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { Logger } from 'im.v2.lib.logger';
import { Notifier } from 'im.v2.lib.notifier';
import { runAction, type RunActionError } from 'im.v2.lib.rest';

import type { ImModelPersonalPin } from 'im.v2.model';

const ALREADY_PERSONAL_PIN_ERROR = 'MESSAGE_IS_ALREADY_PERSONAL_PIN';

// The server answers a mark with an empty body and sends the saved record by an event, so until that
// event the record lives with a negative temporary id. The rollback deletes by that id, so a record
// already replaced by the server one is not found by it.
let lastTemporaryPinId = 0;

const getTemporaryPinId = (): number => {
	lastTemporaryPinId--;

	return lastTemporaryPinId;
};

export class PersonalPinService
{
	#store: Store;

	constructor()
	{
		this.#store = Core.getStore();
	}

	/**
	 * Feature gate of the operation itself: two of the three callers are deferred `Undo` callbacks of
	 * a notification, which run long after the menu that carried the gate was built. The server does
	 * not forbid the operation, so an ungated call would write a record no chat load reads back.
	 */
	pinMessage(chatId: number, messageId: number): Promise<boolean>
	{
		if (!this.#isFeatureAvailable())
		{
			return Promise.resolve(false);
		}

		Logger.warn(`MessageService: PersonalPinService: pin message ${messageId}`);
		// The mark is already there, so there is nothing to ask the server for.
		if (this.#store.getters['messages/pin/isPersonalPinned']({ chatId, messageId }))
		{
			return Promise.resolve(true);
		}

		const personalPin = this.#createTemporaryPin(chatId, messageId);
		void this.#store.dispatch('messages/pin/addPersonalPin', { chatId, personalPin });

		return runAction(RestMethod.imV2ChatMessagePinPersonal, { data: { messageId } })
			.then(() => true)
			.catch((errors: RunActionError[]) => {
				return this.#handleRefusedPin(chatId, messageId, personalPin.id, errors);
			})
		;
	}

	unpinMessage(chatId: number, messageId: number): Promise<boolean>
	{
		if (!this.#isFeatureAvailable())
		{
			return Promise.resolve(false);
		}

		Logger.warn(`MessageService: PersonalPinService: unpin message ${messageId}`);
		const personalPin = this.#getPersonalPin(chatId, messageId);
		if (personalPin)
		{
			void this.#store.dispatch('messages/pin/deletePersonalPin', { chatId, id: personalPin.id });
		}

		return runAction(RestMethod.imV2ChatMessageUnpinPersonal, { data: { messageId } })
			.then(() => true)
			.catch(() => {
				this.#handleUnpinError(chatId, messageId, personalPin);

				return false;
			})
		;
	}

	#isFeatureAvailable(): boolean
	{
		return FeatureManager.isFeatureAvailable(Feature.isPersonalPinAvailable);
	}

	/**
	 * A mark the server already keeps is the state the caller asked for, so the refusal that says so
	 * answers as a mark that went through. Every other refusal takes the optimistic record back and
	 * answers that nothing stands.
	 */
	#handleRefusedPin(chatId: number, messageId: number, temporaryPinId: number, errors: RunActionError[]): boolean
	{
		if (this.#isAlreadyPersonalPin(errors))
		{
			return true;
		}

		this.#rollbackPin(chatId, temporaryPinId);
		Notifier.chat.handleMessagePinError(errors, {
			retry: () => {
				void this.pinMessage(chatId, messageId);
			},
		});

		return false;
	}

	#handleUnpinError(chatId: number, messageId: number, personalPin: ?ImModelPersonalPin): void
	{
		this.#rollbackUnpin(chatId, personalPin);
		Notifier.chat.handleMessageUnpinError({
			retry: () => {
				void this.unpinMessage(chatId, messageId);
			},
		});
	}

	#rollbackPin(chatId: number, temporaryPinId: number): void
	{
		if (!this.#hasPinWithId(chatId, temporaryPinId))
		{
			return;
		}

		void this.#store.dispatch('messages/pin/deletePersonalPin', { chatId, id: temporaryPinId });
	}

	#isAlreadyPersonalPin(errors: RunActionError[]): boolean
	{
		return errors.some((error: RunActionError) => error.code === ALREADY_PERSONAL_PIN_ERROR);
	}

	#hasPinWithId(chatId: number, pinId: number): boolean
	{
		const personalPins: ImModelPersonalPin[] = this.#store.getters['messages/pin/getPersonalPinned'](chatId);

		return personalPins.some((pin: ImModelPersonalPin) => pin.id === pinId);
	}

	#rollbackUnpin(chatId: number, personalPin: ?ImModelPersonalPin): void
	{
		if (!personalPin)
		{
			return;
		}

		void this.#store.dispatch('messages/pin/addPersonalPin', { chatId, personalPin });
	}

	#createTemporaryPin(chatId: number, messageId: number): ImModelPersonalPin
	{
		return {
			id: getTemporaryPinId(),
			messageId,
			chatId,
			authorId: Core.getUserId(),
			dateCreate: new Date().toISOString(),
		};
	}

	#getPersonalPin(chatId: number, messageId: number): ?ImModelPersonalPin
	{
		const personalPins: ImModelPersonalPin[] = this.#store.getters['messages/pin/getPersonalPinned'](chatId);

		return personalPins.find((pin: ImModelPersonalPin) => pin.messageId === messageId) ?? null;
	}
}
