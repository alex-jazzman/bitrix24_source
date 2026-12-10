import { Event, Loc, Tag } from 'main.core';
import { Popup } from 'main.popup';
import { BitrixVue, reactive, type VueCreateAppResult } from 'ui.vue3';

import {
	CompactChatCreationError,
	CompactChatCreationErrorCode,
} from '../const/compact-chat-creation';
import {
	createChat,
	isAccessDenied,
	isChatCreationEnabled,
	type ChatDraft,
	type CreateChatProvider,
	type CreatedChat,
} from '../feature/create-chat/create-chat';
import { DiskCompactChatCreationApp, type DialogView, type FormInstance } from './app';
import { loadFormElements, type FormElements } from './form-elements';

/**
 * The callbacks of one opening of the compact dialog; exactly one of them is called, once.
 */
export type CompactChatCreationOptions = {
	/** The chat was created; the dialog is already closed and the chat is not opened. */
	onCreate: (chat: CreatedChat) => void,
	/** The dialog was closed without a chat: by the person or by `close()`. */
	onCancel: () => void,
	/**
	 * Creates the chat instead of im.v2.Chat.add: gets the trimmed title and the unique positive user ids once
	 * per «Создать». A rejection or a result other than `{ chatId, dialogId: 'chat<chatId>' }` of a positive
	 * integer is a failure shown in the dialog, without onCreate and without a retry.
	 */
	createChat?: CreateChatProvider,
};

/**
 * The open compact dialog.
 */
export type CompactChatCreationDescriptor = {
	/**
	 * Closes the dialog. While a chat is being created, waits for the answer of the server and closes with
	 * `onCreate` on success, with `onCancel` otherwise. Resolves after the callback; once the dialog is closed,
	 * resolves without one. Every call returns the same Promise.
	 */
	close(): Promise<void>,
};

type DialogState = 'idle' | 'submitting' | 'closed';

let isSlotTaken = false;

/**
 * Opens the compact dialog of a new group chat: a title and members. Resolves once the dialog is shown.
 *
 * @throws CompactChatCreationError with `CompactChatCreationErrorCode.unavailable` when the public API or the form
 *         elements of the messenger are not available, `CompactChatCreationErrorCode.busy` when another compact
 *         dialog is open or being opened; then no dialog is shown and no callback is called
 */
export async function openCompactChatCreation(
	options: CompactChatCreationOptions,
): Promise<CompactChatCreationDescriptor>
{
	if (isSlotTaken)
	{
		throw new CompactChatCreationError(CompactChatCreationErrorCode.busy);
	}

	isSlotTaken = true;
	try
	{
		const elements = await isChatCreationEnabled() ? await loadFormElements() : null;
		if (elements === null)
		{
			throw new CompactChatCreationError(CompactChatCreationErrorCode.unavailable);
		}

		const dialog = new CompactChatCreationDialog(options, elements, () => {
			isSlotTaken = false;
		});
		dialog.show();

		return { close: () => dialog.close() };
	}
	catch (error)
	{
		isSlotTaken = false;
		throw error;
	}
}

class CompactChatCreationDialog
{
	#options: CompactChatCreationOptions;
	#elements: FormElements;
	#releaseSlot: () => void;
	#state: DialogState = 'idle';
	#closeRequested: boolean = false;
	#closing: Promise<void> | null = null;
	#resolveClosing: () => void = () => {};
	#view: DialogView = reactive({ submitting: false, creationBlocked: false, error: null });
	#popup: Popup | null = null;
	#app: VueCreateAppResult | null = null;
	#form: FormInstance | null = null;
	#returnFocusTo: HTMLElement | null = null;
	#keyTarget: Window | null = null;
	#isEscKeyUpAwaited: boolean = false;

	constructor(options: CompactChatCreationOptions, elements: FormElements, releaseSlot: () => void)
	{
		this.#options = options;
		this.#elements = elements;
		this.#releaseSlot = releaseSlot;
	}

	show(): void
	{
		this.#returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		const content = Tag.render`<div></div>`;
		try
		{
			this.#app = BitrixVue.createApp(DiskCompactChatCreationApp, {
				view: this.#view,
				currentUserId: Number(Loc.getMessage('USER_ID')),
				onSubmit: (draft: ChatDraft) => this.#submit(draft),
				onDismiss: () => this.#dismiss(),
			});
			this.#app.component('TitleInput', this.#elements.TitleInput);
			this.#app.component('ChatMembersSelector', this.#elements.ChatMembersSelector);
			this.#form = this.#app.mount(content) as unknown as FormInstance;
			// The dialog draws and handles its own cross and Esc: main.popup cannot refuse to close while the
			// chat is being created.
			this.#popup = new Popup({
				className: 'disk-compact-chat-creation-popup',
				content,
				width: 580,
				padding: 0,
				borderRadius: '16px',
				overlay: true,
				focusTrap: { looped: true },
				closeIcon: false,
				closeByEsc: false,
				autoHide: false,
				cacheable: false,
				ariaLabel: Loc.getMessage('DISK_COMPACT_CHAT_CREATION_TITLE') ?? '',
			});
			// Esc is caught at the window wherever the focus is, and before main.popup closes the popups under the
			// dialog on its keyup
			const keyTarget = this.#popup.getPopupContainer().ownerDocument.defaultView ?? window;
			Event.bind(keyTarget, 'keydown', this.#handleKeyDown, true);
			Event.bind(keyTarget, 'keyup', this.#handleKeyUp, true);
			this.#keyTarget = keyTarget;
			this.#popup.show();
			this.#form.focusTitle();
		}
		catch (error)
		{
			this.#destroy();
			throw error;
		}
	}

	close(): Promise<void>
	{
		if (this.#closing === null)
		{
			this.#closing = new Promise((resolve) => {
				this.#resolveClosing = resolve;
			});

			if (this.#state === 'idle')
			{
				this.#finish(null);
			}
			else if (this.#state === 'submitting')
			{
				this.#closeRequested = true;
			}
			else
			{
				this.#resolveClosing();
			}
		}

		return this.#closing;
	}

	async #submit(draft: ChatDraft): Promise<void>
	{
		if (this.#state !== 'idle' || this.#view.creationBlocked)
		{
			return;
		}

		// the waiting «Создать» gets disabled and would drop the focus out of the dialog
		this.#form?.focusTitle();
		this.#state = 'submitting';
		this.#view.submitting = true;
		this.#view.error = null;
		try
		{
			this.#finish(await createChat(draft, this.#options.createChat ?? null));
		}
		catch (error)
		{
			if (this.#closeRequested)
			{
				this.#finish(null);

				return;
			}

			this.#state = 'idle';
			this.#view.submitting = false;
			this.#view.creationBlocked = error instanceof Error
				&& (error as Error & { reason?: string }).reason === 'partial'
			;
			this.#view.error = this.#view.creationBlocked
				? 'partial'
				: (isAccessDenied(error) ? 'accessDenied' : 'common')
			;
			if (!this.#popup?.getPopupContainer().contains(document.activeElement))
			{
				this.#form?.focusTitle();
			}
		}
	}

	#dismiss(): void
	{
		if (this.#state === 'idle')
		{
			this.#finish(null);
		}
	}

	#handleKeyDown = (event: KeyboardEvent): void => {
		if (this.#state === 'closed')
		{
			// another key is pressed after the dialog closed on Esc: the keyup of that Esc is not coming
			if (!event.repeat)
			{
				this.#unbindKeys();
			}

			return;
		}

		if (!this.#isOwnEscape(event))
		{
			return;
		}

		event.stopPropagation();
		this.#isEscKeyUpAwaited = this.#state === 'idle';
		this.#dismiss();
	};

	#handleKeyUp = (event: KeyboardEvent): void => {
		if (!this.#isOwnEscape(event))
		{
			return;
		}

		event.stopPropagation();
		if (this.#state === 'closed')
		{
			this.#unbindKeys();
		}
	};

	#isOwnEscape(event: KeyboardEvent): boolean
	{
		// Esc in the open user selector closes only the selector
		return event.key === 'Escape' && !this.#form?.isInOpenSelector(event.target);
	}

	#unbindKeys(): void
	{
		if (this.#keyTarget)
		{
			Event.unbind(this.#keyTarget, 'keydown', this.#handleKeyDown, true);
			Event.unbind(this.#keyTarget, 'keyup', this.#handleKeyUp, true);
			this.#keyTarget = null;
		}
	}

	#finish(chat: CreatedChat | null): void
	{
		if (this.#state === 'closed')
		{
			return;
		}

		this.#state = 'closed';
		this.#destroy();
		if (this.#returnFocusTo?.isConnected)
		{
			this.#returnFocusTo.focus();
		}
		this.#releaseSlot();

		try
		{
			if (chat === null)
			{
				this.#options.onCancel();
			}
			else
			{
				this.#options.onCreate(chat);
			}
		}
		catch (error)
		{
			// a failing callback of the caller must not keep the dialog half-closed, but is not swallowed either
			setTimeout(() => {
				throw error;
			});
		}

		this.#resolveClosing();
	}

	#destroy(): void
	{
		// the keyup of the Esc that closed the dialog is still to be kept from the popups under it
		if (!this.#isEscKeyUpAwaited)
		{
			this.#unbindKeys();
		}
		this.#app?.unmount();
		this.#popup?.destroy();
		this.#app = null;
		this.#form = null;
		this.#popup = null;
	}
}
