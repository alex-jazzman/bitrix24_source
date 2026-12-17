import { Core } from 'im.v2.application.core';

import { WorkflowChatOpener } from './components/workflow-chat-opener';

const APP_NAME = 'WorkflowChatApplication';

type MountPayload = {
	rootContainer: string | HTMLElement,
	chatId: number,
	onError?: (error: Error) => void,
};

/**
 * The embedded chat of a bizproc workflow: the card of a task mounts it instead of the forum comments.
 *
 * Unlike the task application next door it serves one kind of external chat only - BIZPROC_WORKFLOW -
 * so the payload of the mount carries no chat type to choose from.
 */
export class WorkflowApplication
{
	#initPromise: Promise<WorkflowApplication>;
	// Mounts go one after another. `Core.createVue` overwrites `bitrixVue` of the application, so two of
	// them at once would leave the first vue application unreachable for `unmount()` - alive on the store
	// of the messenger with the whole tree of its chat behind it.
	#mountQueue: Promise<void> = Promise.resolve();

	constructor()
	{
		this.#initPromise = this.#init();
	}

	ready(): Promise<WorkflowApplication>
	{
		return this.#initPromise;
	}

	async mount(payload: MountPayload): Promise
	{
		await this.ready();

		const { rootContainer, chatId, onError } = payload;
		if (!rootContainer)
		{
			return Promise.reject(new Error('Provide node or selector for root container'));
		}

		const mounted = this.#mountQueue.then(() => this.#createApplication({ rootContainer, chatId, onError }));
		// the queue keeps only the order of the mounts and never rejects: the root instance the mount resolves
		// with stays with the caller, otherwise the queue would hold the tree of the chat after `unmount()`
		this.#mountQueue = mounted.then(() => {}, () => {});

		return mounted;
	}

	/**
	 * Takes the chat down and forgets the vue application behind it, so the consumer that mounted it has a
	 * way of its own out of the contract instead of reaching for `bitrixVue`. A second call does nothing.
	 */
	unmount(): void
	{
		this.bitrixVue?.unmount();
		this.bitrixVue = null;
	}

	#createApplication(payload: MountPayload): Promise
	{
		// the application that stood here goes down before the new one takes its place: its lifetime
		// belongs to the application, not to the consumer that asked for another mount
		this.bitrixVue?.unmount();

		const { rootContainer, chatId, onError } = payload;

		return Core.createVue(this, {
			name: APP_NAME,
			el: rootContainer,
			onError,
			components: { WorkflowChatOpener },
			template: `<WorkflowChatOpener :chatId="${chatId}" />`,
		});
	}

	async #init(): Promise<WorkflowApplication>
	{
		await Core.ready();

		return this;
	}
}
