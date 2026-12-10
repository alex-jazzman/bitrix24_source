import { ajax, Loc } from 'main.core';
import { Center as NotificationCenter } from 'ui.notification';

import { type TabConfig } from '../catalog';
import {
	type CatalogItem,
	type CatalogItemAction,
	type CatalogItemActionCallbacks,
	type CatalogRequestError,
} from '../tab-controller';

const UNDO_TOAST_DELAY_MS = 5000;

type CatalogPopupItemHideActionOptions = CatalogItemActionCallbacks;

type HiddenIntent = { isHidden: boolean, restorePin: boolean };
type HiddenMutationContext = {
	revision: number,
	running: boolean,
	queue: Array<() => Promise<void>>,
	desiredHidden: boolean | null,
	isHidden: boolean,
	isPinned: boolean,
	toasts: number,
};

// An Undo can outlive its card and must share the next card's mutation queue.
const hiddenMutations: Map<string, HiddenMutationContext> = new Map();

type CatalogPopupItemHideMenuItem = {
	title: string,
	onClick: () => void,
};

export class CatalogPopupItemHideAction
{
	#item: CatalogItem;
	#tab: TabConfig | null;
	#options: CatalogPopupItemHideActionOptions;

	constructor(
		item: CatalogItem,
		tab: TabConfig | null = null,
		options: CatalogPopupItemHideActionOptions = {},
	)
	{
		this.#item = item;
		this.#tab = tab;
		this.#options = options;
	}

	canBeHidden(): boolean
	{
		return this.#item.isMine !== true || this.#item.editUrl !== null;
	}

	getMenuItem(): ?CatalogPopupItemHideMenuItem
	{
		if (!this.canBeHidden())
		{
			return null;
		}

		return {
			title: Loc.getMessage(
				this.#getDesiredHidden()
					? 'VIBECODECONNECTOR_CATALOG_MENU_UNHIDE'
					: 'VIBECODECONNECTOR_CATALOG_MENU_HIDE',
			),
			onClick: () => this.#setHidden(!this.#getDesiredHidden()),
		};
	}

	#getContextKey(): string
	{
		return `${this.#tab?.extraData?.previewUserId ?? 0}:${this.#item.id}`;
	}

	#getDesiredHidden(): boolean
	{
		return hiddenMutations.get(this.#getContextKey())?.desiredHidden ?? this.#item.isHidden;
	}

	#setHidden(isHidden: boolean, restorePin: boolean = false): void
	{
		const key = this.#getContextKey();
		let context = hiddenMutations.get(key);
		if (!context)
		{
			context = {
				revision: 0,
				running: false,
				queue: [],
				desiredHidden: null,
				isHidden: this.#item.isHidden,
				isPinned: this.#item.isPinned,
				toasts: 0,
			};
			hiddenMutations.set(key, context);
		}
		else if (!context.running)
		{
			context.isPinned = this.#item.isPinned;
		}

		const revision = ++context.revision;
		context.desiredHidden = isHidden;
		context.queue.push(() => this.#applyHidden({ isHidden, restorePin }, context, revision));
		void this.#runQueue(context);
	}

	async #runQueue(context: HiddenMutationContext): Promise<void>
	{
		if (context.running)
		{
			return;
		}

		context.running = true;

		await this.#runNextRequest(context);
	}

	async #runNextRequest(context: HiddenMutationContext): Promise<void>
	{
		const request = context.queue.shift();
		if (!request)
		{
			this.#finishQueue(context);

			return;
		}

		try
		{
			await request();
		}
		catch (error)
		{
			this.#finishQueue(context);

			throw error;
		}

		await this.#runNextRequest(context);
	}

	#finishQueue(context: HiddenMutationContext): void
	{
		context.running = false;
		context.desiredHidden = null;
		this.#releaseContext(context);
	}

	#releaseContext(context: HiddenMutationContext): void
	{
		const key = this.#getContextKey();
		if (!context.running && context.queue.length === 0 && context.toasts === 0
			&& hiddenMutations.get(key) === context)
		{
			hiddenMutations.delete(key);
		}
	}

	async #applyHidden(intent: HiddenIntent, context: HiddenMutationContext, revision: number): Promise<void>
	{
		if (context.isHidden === intent.isHidden)
		{
			return;
		}

		const confirmedPinned = context.isPinned;
		const action = { itemId: this.#item.id, isHidden: intent.isHidden };
		this.#options.onItemActionPending?.(action);

		try
		{
			await this.#runAction(intent.isHidden
				? 'vibecodeconnector.Catalog.hide'
				: 'vibecodeconnector.Catalog.unhide');
		}
		catch (error)
		{
			this.#notifyError(action, error);

			return;
		}

		context.isHidden = intent.isHidden;
		context.isPinned = intent.isHidden ? false : confirmedPinned;
		if (!intent.isHidden && intent.restorePin)
		{
			try
			{
				await this.#runAction('vibecodeconnector.Catalog.pin');
				context.isPinned = true;
			}
			catch (error)
			{
				context.isPinned = false;
				this.#notifyError(action, error);
			}
		}

		if (intent.isHidden && revision === context.revision)
		{
			this.#showUndoToast(confirmedPinned, context, revision);
		}
		this.#options.onItemActionCommitted?.({ ...action, isPinned: context.isPinned });
	}

	#notifyError(action: CatalogItemAction, error: CatalogRequestError): void
	{
		this.#options.onItemActionError?.(action, error);
		this.#showError();
		console.error('[vibecodeconnector.catalog] failed to change hidden state', this.#item.id, error);
	}

	#showUndoToast(wasPinned: boolean, context: HiddenMutationContext, revision: number): void
	{
		let consumed = false;
		let closed = false;
		context.toasts++;
		NotificationCenter.notify({
			content: Loc.getMessage('VIBECODECONNECTOR_CATALOG_HIDE_TOAST'),
			autoHideDelay: UNDO_TOAST_DELAY_MS,
			events: {
				onClose: () => {
					if (!closed)
					{
						closed = true;
						context.toasts--;
						this.#releaseContext(context);
					}
				},
			},
			actions: [
				{
					title: Loc.getMessage('VIBECODECONNECTOR_CATALOG_HIDE_TOAST_UNDO'),
					events: {
						click: (event, balloon) => {
							if (!consumed && !closed && revision === context.revision)
							{
								consumed = true;
								this.#setHidden(false, wasPinned);
							}
							balloon?.close();
						},
					},
				},
			],
		});
	}

	#runAction(action: string): Promise<any>
	{
		return ajax.runAction(action, {
			data: { ...this.#tab?.extraData, catalogItemId: this.#item.id },
		});
	}

	#showError(): void
	{
		NotificationCenter.notify({
			content: Loc.getMessage('VIBECODECONNECTOR_CATALOG_HIDE_ERROR'),
		});
	}
}
