import { Runtime } from 'main.core';

import { CONTEXT_ID, MODULE_ID } from './copilot-adapter';
import {
	CopilotAdapterMode,
	type CopilotBindRect,
	type CopilotRequestContext,
	type CopilotShowOptions,
} from './type';

/**
 * PORT-01 in view mode. The list is deliberately shorter than `CopilotPorts`: there is no port that
 * writes to the document, so the view mode has no way of changing a document the user may not edit.
 * The guarantee is structural, not a check that could be forgotten.
 */
export type CopilotReadonlyPorts = {
	collectContext: () => CopilotRequestContext,
};

export type CopilotReadonlyMenuOptions = {
	category: string,
	ports: CopilotReadonlyPorts,
};

/**
 * The part of `ai.copilot` the view mode relies on. Declared here rather than imported so that the
 * shell stays out of `rel` and is loaded on demand, the same way `CopilotShell` is.
 */
type CopilotContextMenuShell = {
	init: () => Promise<void>,
	show: () => void,
	hide: () => void,
	isShown: () => boolean,
	setContext: (context: string) => void,
	setBindElement: (bindElement: HTMLElement | CopilotBindRect) => void,
};

type CopilotContextMenuExtension = {
	CopilotContextMenu: new (options: { [key: string]: any }) => CopilotContextMenuShell,
};

/**
 * Owns the lifecycle of the command menu shown over a selection in a document the user may only
 * read. The answer stays inside the menu: nothing here reaches the document, and no claim of
 * [P2.T1] is made, because there is nothing to apply.
 *
 * One instance means one menu, so the editor keeps a single instance per application - the same
 * arrangement `CopilotAdapter` has for the full dialog.
 *
 * @memberof BX.Note
 */
export class CopilotReadonlyMenuAdapter
{
	#category: string;
	#ports: CopilotReadonlyPorts;

	#menu: CopilotContextMenuShell | null = null;
	#opening: Promise<void> | null = null;
	#closeRequested: boolean = false;

	constructor(options: CopilotReadonlyMenuOptions)
	{
		this.#category = options.category;
		this.#ports = options.ports;
	}

	/**
	 * Resolves once the menu is on screen, so the caller can show a loader while it opens. A repeated
	 * call reopens the menu that is already built rather than building a second one, and two presses
	 * that overlap start one load.
	 */
	open(showOptions: CopilotShowOptions = {}): Promise<void>
	{
		if (this.#menu)
		{
			this.#closeRequested = false;
			this.#show(this.#menu, showOptions);

			return Promise.resolve();
		}

		if (!this.#opening)
		{
			this.#closeRequested = false;
			this.#opening = this.#create(showOptions)
				.catch((error) => {
					// Every user facing message belongs to the shell, so a failure leaves the document
					// exactly as it was and says nothing of its own.
					console.error('note.ai-copilot: failed to open the AI command menu', error);
				})
				.finally(() => {
					this.#opening = null;
				})
			;
		}

		return this.#opening;
	}

	close(): void
	{
		this.#closeRequested = true;
		this.#menu?.hide();
	}

	async #create(showOptions: CopilotShowOptions): Promise<void>
	{
		// loadExtension is declared as returning a list, while it resolves to the merged exports.
		const { CopilotContextMenu } = await Runtime.loadExtension('ai.copilot') as unknown as CopilotContextMenuExtension;

		const menu = new CopilotContextMenu({
			moduleId: MODULE_ID,
			contextId: CONTEXT_ID[CopilotAdapterMode.READONLY],
			// DTO-01 decides which prompts the view mode offers; the category is never written here.
			category: this.#category,
			bindElement: showOptions.bindElement ?? null,
			angle: true,
		});

		await menu.init();

		if (this.#closeRequested)
		{
			return;
		}

		this.#menu = menu;
		this.#show(menu, showOptions);
	}

	#show(menu: CopilotContextMenuShell, showOptions: CopilotShowOptions): void
	{
		const { selectedText, context } = this.#ports.collectContext();
		// Read at every press, not once: the menu outlives any single selection. The precedence is the
		// shell's own (copilot-context-menu.js seeds its engine with `selectedText || context`) - the
		// commands rework what is selected, and the section around it only stands in when nothing is.
		menu.setContext(selectedText || context);

		// Asked for here and not at the press, for the reason the dialog asks here too
		// (copilot-adapter.ts): the load above sits between the two, and both the document and the
		// scroll of the page move while it runs.
		const bindElement = showOptions.resolveBindRect?.() ?? showOptions.bindElement ?? null;
		if (bindElement)
		{
			menu.setBindElement(bindElement);
		}

		menu.show();
	}
}
