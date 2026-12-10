import { Type } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';

import { CODE_QUEUE_NOT_EMPTY, type EditorLike, type ReloadAnswer } from './history-sync';

export type CarrierReloadOptions = {
	container: HTMLElement,
	getEditor: () => EditorLike | null,
};

type BeforeReloadData = {
	node?: unknown,
} | null | undefined;

// sent by block.js of landing.master before it asks the server for the content of a block
const EVENT_BEFORE_RELOAD = 'BX.Landing.Block:onBeforeReload';

/**
 * Takes the reload of the carrier block over: landing would request the content of the block, and the carrier
 * printed for the editor has no payload, so the editor would be replaced by an empty node. The reload is
 * cancelled and the retouch editor rereads the page instead; the reload of any other block goes as before.
 */
export class CarrierReload
{
	#container: HTMLElement;
	#getEditor: () => EditorLike | null;
	#attached: boolean = false;

	constructor(options: CarrierReloadOptions)
	{
		this.#container = options.container;
		this.#getEditor = options.getEditor;
	}

	attach(): void
	{
		if (this.#attached)
		{
			return;
		}

		EventEmitter.subscribe(EVENT_BEFORE_RELOAD, this.#handleBeforeReload);
		this.#attached = true;
	}

	detach(): void
	{
		if (!this.#attached)
		{
			return;
		}

		EventEmitter.unsubscribe(EVENT_BEFORE_RELOAD, this.#handleBeforeReload);
		this.#attached = false;
	}

	#handleBeforeReload = (event: BaseEvent): void => {
		const node = (event.getData() as BeforeReloadData)?.node;
		if (!Type.isDomNode(node) || !(node as Node).contains(this.#container))
		{
			return;
		}

		event.preventDefault();
		void this.#reload();
	};

	async #reload(): Promise<void>
	{
		const editor = this.#getEditor();
		if (!Type.isObject(editor) || !Type.isFunction(editor.reload))
		{
			return;
		}

		try
		{
			const result: unknown = await editor.reload();
			if (!Type.isObject(result))
			{
				return;
			}

			// the reread put off for the new edits is no failure (contract 2.2 of the SDK), as in HistorySync
			const answer = result as ReloadAnswer;
			if (answer.ok === false && answer.code !== CODE_QUEUE_NOT_EMPTY)
			{
				console.error('landing.markup-editor: the editor was not reread on the reload of the carrier', answer);
			}
		}
		catch (error)
		{
			console.error('landing.markup-editor: the editor was not reread on the reload of the carrier', error);
		}
	}
}
