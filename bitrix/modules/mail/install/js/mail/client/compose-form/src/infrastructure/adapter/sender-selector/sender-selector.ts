import { Dom, Event, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { SidePanel, type Slider } from 'main.sidepanel';
import { type Dialog, type Item } from 'ui.entity-selector';
import { SenderSelector } from 'ui.mail.sender-selector';

import {
	type SenderChoice,
	type SenderDto,
	type SenderIdentityState,
} from '../../../model/compose/types';

export type SenderSelectorHandlers = {
	onSelect(choice: SenderChoice): void,
	onShow(): void,
	onHide(event: { focusInside: boolean }): void,
	/** The selector has opened a slider of its own: its showcase, the settings of a mailbox, the alias editor. */
	onSliderOpen(slider: Slider): void,
};

export type SenderSelectorOpenOptions = {
	bindElement: HTMLElement,
	senders: SenderDto[],
	selected: SenderIdentityState,
	isSmtpAvailable: boolean,
};

export type SenderSelectorWarmUpOptions = Omit<SenderSelectorOpenOptions, 'bindElement'>;

/** Only the options that work without a container of the selector: it draws no field of its own here. */
type SelectorOptions = {
	mailboxes: SenderDto[],
	initialMailboxId: number | null,
	initialSenderId: number | null,
	isSenderAvailable: boolean,
};

/** `senderDialog` is public, yet undocumented: its events and the keys of `customData` are relied upon here. */
type SelectorInstance = {
	senderDialog: Dialog,
	showDialog(targetNode: HTMLElement): void,
};

export type SenderSelectorClass = new (options: SelectorOptions) => SelectorInstance;

type SelectorEntry = {
	selector: SelectorInstance,
	senders: SenderDto[],
	marked: SenderIdentityState,
	/**
	 * The selector has reread its own list, which is no longer the list of the form and marks no sender, or has
	 * opened a slider of its own, where a sender may have been added, renamed, removed or disabled.
	 */
	isStale: boolean,
};

type ItemEventData = { item: Item };

const IdleTimeoutMs = 2000;
const IdleFallbackDelayMs = 500;

/** The work the browser does when it has nothing else to do; the tests run it at a pace of their own. */
export const IdleWork = {
	/** Returns the cancellation of the work. */
	schedule(work: () => void): () => void
	{
		if (Type.isFunction(window.requestIdleCallback))
		{
			const request = window.requestIdleCallback(work, { timeout: IdleTimeoutMs });

			return (): void => {
				window.cancelIdleCallback(request);
			};
		}

		const timer = setTimeout(work, IdleFallbackDelayMs);

		return (): void => {
			clearTimeout(timer);
		};
	},
};

function toPositiveIdOrNull(value: unknown): number | null
{
	const id = Number(value ?? 0);

	return id > 0 ? id : null;
}

function isSameIdentity(left: SenderIdentityState, right: SenderIdentityState): boolean
{
	return left.senderId === right.senderId && left.mailboxId === right.mailboxId;
}

function toChoice(item: Item): SenderChoice
{
	const customData = item.getCustomData();

	return {
		senderId: toPositiveIdOrNull(customData.get('senderId')),
		mailboxId: toPositiveIdOrNull(customData.get('mailboxId')),
		name: String(customData.get('name') ?? ''),
		email: String(customData.get('email') ?? ''),
	};
}

/** A focused node of a hidden dialog loses the focus to the body of the page. */
function isFocusInside(dialog: Dialog): boolean
{
	const active = document.activeElement;
	if (!active || active === document.body)
	{
		return true;
	}

	return dialog.isRendered() && dialog.getPopup().getPopupContainer().contains(active);
}

/**
 * Opens the dialog of `BX.UI.Mail.SenderSelector` at an element of the form and reports the exact identity of
 * the sender picked in it. The selector rereads its list from main after its showcase or editors, so such an
 * instance is replaced on the next opening; the replaced ones are kept, as their selection may still arrive.
 */
export class SenderSelectorAdapter
{
	#handlers: SenderSelectorHandlers;
	#selectorClass: SenderSelectorClass;
	#entries: SelectorEntry[] = [];
	#current: SelectorEntry | null = null;
	/** The slider on top when the form opened the selector: the slider of the form, none for a page. */
	#openedOver: Slider | null = null;
	#isDestroyed: boolean = false;
	#cancelWarmUp: (() => void) | null = null;

	/** The class is given by the tests alone, which load the selector from the portal themselves. */
	constructor(
		handlers: SenderSelectorHandlers,
		selectorClass: SenderSelectorClass = SenderSelector as unknown as SenderSelectorClass,
	)
	{
		this.#handlers = handlers;
		this.#selectorClass = selectorClass;
	}

	/**
	 * Tells whether the dialog is on the screen: the selector shows nothing while it rereads its own list, and opens
	 * its showcase instead of the dialog when it has no sender to offer.
	 */
	open(options: SenderSelectorOpenOptions): boolean
	{
		if (this.#isDestroyed)
		{
			return false;
		}

		const entry = this.#takeCurrent(options);
		this.#openedOver = SidePanel.Instance.getTopSlider();
		entry.selector.showDialog(options.bindElement);
		if (this.#reportOpenedSlider())
		{
			entry.isStale = true;
		}

		return entry.selector.senderDialog.isOpen();
	}

	/**
	 * Builds the selector ahead of its opening once the browser is idle, so the opening only shows the dialog. The
	 * options are read when the time comes, `null` standing for none; a later call takes the place of a pending one.
	 */
	warmUp(readOptions: () => SenderSelectorWarmUpOptions | null): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		this.#cancelWarmUp?.();
		this.#cancelWarmUp = IdleWork.schedule((): void => {
			this.#cancelWarmUp = null;
			const options = readOptions();
			if (options !== null)
			{
				this.#prepare(options);
			}
		});
	}

	/** The list of the form may be behind what the current selector has seen: it is read anew before the next one. */
	isOutdated(): boolean
	{
		return !this.#isDestroyed && this.#current?.isStale === true;
	}

	destroy(): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		this.#isDestroyed = true;
		this.#cancelWarmUp?.();
		this.#cancelWarmUp = null;
		this.#entries.forEach((entry: SelectorEntry): void => {
			if (!entry.selector.senderDialog.destroyed)
			{
				entry.selector.senderDialog.destroy();
			}
		});
		this.#entries = [];
		this.#current = null;
	}

	/**
	 * A replaced instance is kept for the selection it may still report, while its window leaves the page: the form
	 * shows the window of the current instance alone.
	 */
	#retire(entry: SelectorEntry): void
	{
		const dialog = entry.selector.senderDialog;
		if (!dialog.destroyed && dialog.isRendered())
		{
			Dom.remove(dialog.getPopup().getPopupContainer());
		}
	}

	/**
	 * The selector opens its sliders synchronously, from the handler of a click in its dialog or from `showDialog()`,
	 * so a slider on top right after it that was not there when the form opened the selector is one it has opened.
	 * Another slider may have come over the form while its list was on its way, and the form slider is on top again
	 * once that one is closed: the form slider is never one of the selector.
	 */
	#reportOpenedSlider(): boolean
	{
		const slider = SidePanel.Instance.getTopSlider();
		if (slider === null || slider === this.#openedOver || slider === SidePanel.Instance.getSliderByWindow(window))
		{
			return false;
		}

		this.#handlers.onSliderOpen(slider);

		return true;
	}

	/**
	 * An open selector is left alone, and so is an outdated one: its opening reads the list of the form anew before
	 * it replaces the selector. An empty list opens the showcase instead of the dialog, so there is nothing to build.
	 */
	#prepare(options: SenderSelectorWarmUpOptions): void
	{
		const current = this.#current;
		if (
			this.#isDestroyed
			|| options.senders.length === 0
			|| current?.isStale
			|| current?.selector.senderDialog.isOpen()
		)
		{
			return;
		}

		// The window is drawn hidden as well; the dialog binds it to its element and places it anew on each opening.
		this.#takeCurrent(options).selector.senderDialog.getPopup();
	}

	#takeCurrent(options: SenderSelectorWarmUpOptions): SelectorEntry
	{
		if (!this.#current || !this.#isUpToDate(this.#current, options))
		{
			if (this.#current)
			{
				this.#retire(this.#current);
			}
			this.#current = this.#createEntry(options);
		}

		return this.#current;
	}

	#isUpToDate(entry: SelectorEntry, options: SenderSelectorWarmUpOptions): boolean
	{
		return !entry.isStale
			&& entry.senders === options.senders
			&& isSameIdentity(entry.marked, options.selected)
		;
	}

	/** The selector selects its initial sender while it is built, so the dialog is listened to only after that. */
	#createEntry(options: SenderSelectorWarmUpOptions): SelectorEntry
	{
		const entry: SelectorEntry = {
			selector: new this.#selectorClass({
				mailboxes: options.senders,
				initialMailboxId: options.selected.mailboxId,
				initialSenderId: options.selected.senderId,
				isSenderAvailable: options.isSmtpAvailable,
			}),
			senders: options.senders,
			marked: { ...options.selected },
			isStale: false,
		};

		const dialog = entry.selector.senderDialog;
		dialog.subscribe('Item:onSelect', (event: BaseEvent): void => {
			const { item } = event.getData() as ItemEventData;
			const choice = toChoice(item);
			entry.marked = { senderId: choice.senderId, mailboxId: choice.mailboxId };
			// The user picks in an open dialog; the selector picks by itself in a closed one, after rereading its list.
			entry.isStale = entry.isStale || !dialog.isOpen();
			this.#handlers.onSelect(choice);
		});
		// The selector opens the settings or the alias editor in its own handler of the link, which runs first.
		dialog.subscribe('ItemNode:onLinkClick', (): void => {
			entry.isStale = true;
			this.#reportOpenedSlider();
		});
		// "Add sender" opens the showcase from a plain click handler of the footer, which lets the click go on.
		dialog.subscribeOnce('onFirstShow', (): void => {
			Event.bind(dialog.getContainer(), 'click', (): void => {
				if (this.#reportOpenedSlider())
				{
					entry.isStale = true;
				}
			});
		});
		dialog.subscribe('onShow', (): void => {
			if (entry === this.#current)
			{
				this.#handlers.onShow();
			}
		});
		dialog.subscribe('onHide', (): void => {
			if (entry === this.#current)
			{
				this.#handlers.onHide({ focusInside: isFocusInside(dialog) });
			}
		});

		this.#entries.push(entry);

		return entry;
	}
}
