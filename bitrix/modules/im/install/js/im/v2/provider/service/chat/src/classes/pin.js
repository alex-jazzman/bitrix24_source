import { Type } from 'main.core';
import { type Store } from 'ui.vue3.vuex';

import { Core } from 'im.v2.application.core';
import { RestMethod } from 'im.v2.const';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { Logger } from 'im.v2.lib.logger';
import { runAction } from 'im.v2.lib.rest';
import { Notifier } from 'im.v2.lib.notifier';

type PinRequestData = {
	dialogId: string,
	folderId?: number,
};

export class PinService
{
	#store: Store;

	constructor()
	{
		this.#store = Core.getStore();
	}

	pinChat(dialogId: string, folderId: ?number = null): void
	{
		Logger.warn('PinService: pinChat', dialogId, folderId);
		this.#writePinnedState(dialogId, folderId, true);

		runAction(RestMethod.imV2RecentPin, { data: this.#getRequestData(dialogId, folderId) })
			.catch(([error]) => {
				console.error('PinService: error pinning chat', error);
				Notifier.recent.handlePinError(error);

				this.#writePinnedState(dialogId, folderId, false);
			});
	}

	unpinChat(dialogId: string, folderId: ?number = null): void
	{
		Logger.warn('PinService: unpinChat', dialogId, folderId);
		this.#writePinnedState(dialogId, folderId, false);

		runAction(RestMethod.imV2RecentUnpin, { data: this.#getRequestData(dialogId, folderId) })
			.catch(([error]) => {
				console.error('PinService: error unpinning chat', error);
				Notifier.recent.onUnpinError();

				this.#writePinnedState(dialogId, folderId, true);
			});
	}

	// The same rule the reading side follows (see RecentManager.getPinnedIds): the set of a folder is
	// touched only while the server writes pins per folder. The scope of the gesture bounds both the
	// optimistic write and its rollback, so a pin made inside a folder is taken back from the set of
	// that folder and never from the flag of the row. With the feature off the folder named by the
	// gesture is ignored by the server, which fans the pin out instead - the flag of the row is then
	// the only state worth writing.
	#writePinnedState(dialogId: string, folderId: ?number, pinned: boolean): void
	{
		const useFolderSet = Type.isNumber(folderId)
			&& FeatureManager.isFeatureAvailable(Feature.isFolderScopedPinsAvailable);
		if (useFolderSet)
		{
			this.#store.commit('recent/pinned/toggleInFolder', {
				folderId,
				dialogId: String(dialogId),
				pinned,
			});

			return;
		}

		void this.#store.dispatch('recent/pin', { dialogId, action: pinned });
	}

	// The folder rides the request only when the caller named one. Without it the server resolves the
	// scope by the chat itself - that is what the sidebar header menu relies on.
	#getRequestData(dialogId: string, folderId: ?number): PinRequestData
	{
		if (Type.isNumber(folderId))
		{
			return { dialogId, folderId };
		}

		return { dialogId };
	}
}
