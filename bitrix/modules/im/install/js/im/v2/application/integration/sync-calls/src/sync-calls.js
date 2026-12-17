import { type JsonObject } from 'main.core';

import 'im.v2.css.tokens';
import { Core } from 'im.v2.application.core';

import { SyncCallsChatOpener } from './components/sync-calls-chat-opener';

const APP_NAME = 'SyncCallsApplication';

type LaunchParams = JsonObject & { applicationData?: JsonObject };

// the dialog is named because a load may answer after the reader has moved on to another dialog
type LoadRefusalHandler = (dialogId: string, error: Error) => void;

type MountPayload = {
	rootContainer: string | HTMLElement,
	dialogId: string,
	onLoadRefused: LoadRefusalHandler,
};

type ChangeDialogPayload = {
	dialogId: string,
	onLoadRefused: LoadRefusalHandler,
};

export class SyncCallsApplication
{
	bitrixVue: ?Object = null;

	#initPromise: Promise<SyncCallsApplication>;
	#applicationData: JsonObject;
	#rootComponent: ?Object = null;
	// replaced on every dialog change: refusals go to whoever asked for the dialog shown now
	#onLoadRefused: ?LoadRefusalHandler = null;

	constructor(params: LaunchParams = {})
	{
		this.#applicationData = params.applicationData ?? {};
		this.#initPromise = this.#init();
	}

	ready(): Promise<SyncCallsApplication>
	{
		return this.#initPromise;
	}

	async mount(payload: MountPayload): Promise
	{
		await this.ready();

		const { rootContainer, dialogId, onLoadRefused } = payload;
		if (!rootContainer)
		{
			return Promise.reject(new Error('Provide node or selector for root container'));
		}

		this.#onLoadRefused = onLoadRefused;

		this.#rootComponent = await Core.createVue(this, {
			name: APP_NAME,
			el: rootContainer,
			// a failure of the tree carries no dialog of its own, so it is named by the dialog shown now
			onError: (error: Error) => this.#reportRefusal(this.#rootComponent?.dialogId ?? dialogId, error),
			components: { SyncCallsChatOpener },
			// root data, not template interpolation: changeDialog() swaps the dialog without rebuilding the app
			data: () => ({
				dialogId,
				onLoadRefused: (refusedDialogId: string, error: Error) => {
					this.#reportRefusal(refusedDialogId, error);
				},
			}),
			template: '<SyncCallsChatOpener :dialogId="dialogId" :onLoadRefused="onLoadRefused" />',
		});

		return this.#rootComponent;
	}

	/**
	 * Shows another dialog in the mounted application without rebuilding it.
	 * Returns false when nothing is mounted: the caller has to mount instead.
	 */
	changeDialog(payload: ChangeDialogPayload): boolean
	{
		if (!this.#rootComponent)
		{
			return false;
		}

		this.#onLoadRefused = payload.onLoadRefused;
		this.#rootComponent.dialogId = payload.dialogId;

		return true;
	}

	unmount(): void
	{
		if (!this.bitrixVue)
		{
			return;
		}

		this.bitrixVue.unmount();
		this.bitrixVue = null;
		this.#rootComponent = null;
		this.#onLoadRefused = null;
	}

	#reportRefusal(dialogId: string, error: Error): void
	{
		this.#onLoadRefused?.(dialogId, error);
	}

	async #init(): Promise<SyncCallsApplication>
	{
		Core.setApplicationData(this.#applicationData);
		await Core.ready();

		return this;
	}
}
