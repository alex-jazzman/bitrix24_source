import { Dom, Loc, Tag } from 'main.core';
import { PopupManager } from 'main.popup';
import { AirButtonStyle, Button, type ButtonOptions, ButtonSize } from 'ui.buttons';
import { Hint } from 'ui.hint';
import { Position as NotificationPosition } from 'ui.notification';
import { Dialog, type DialogEvents } from 'ui.system.dialog';
import { type App as VueApp, BitrixVue } from 'ui.vue3';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';
import { createPinia, disposePinia, getActivePinia, setActivePinia, type Pinia } from 'ui.vue3.pinia';
import { notify as notifyMessage, notifyError as notifyFailure } from 'note.ui.notify';
import { NoteThemeContext } from 'note.ui.theme-context';

import {
	PermissionsKind,
	PermissionsMode,
	type PermissionsKindValue,
	type PermissionsModeValue,
} from '../const';
import { AutosavePermissions } from '../feature/autosave-permissions/autosave-permissions';
import {
	CreateCollection,
	type CreateCollectionOptions,
	type RollbackAwareError,
} from '../feature/create-collection/create-collection';
import { LoadPermissions } from '../feature/load-permissions/load-permissions';
import { useNotePermissionsStore } from '../model/permissions';

import { App, type PublicTabHandle } from './app';

import '../styles/dialog.css';

const NOTIFICATION_HIDE_DELAY = 3000;

// `ui.buttons` types `onclick` as returning an object; none of the handlers here return anything.
function onClick(handler: () => void): () => Object
{
	return () => {
		handler();

		return {};
	};
}

// `ButtonOptions` declares icon options as required; a plain text button sets none of them.
function createButton(options: Partial<ButtonOptions>): Button
{
	return new Button(options as ButtonOptions);
}

export type WindowOptions = {
	kind: PermissionsKindValue,
	mode: PermissionsModeValue,
	targetId: number | null,
	name?: string,
	theme?: string,
	externalAccessEnabled?: boolean,
	onCreated?: CreateCollectionOptions['onCreated'],
};

/** What `App` exposes to the window it lives in. */
type AppRoot = {
	getPublicTab: () => PublicTabHandle | null,
};

function getMessage(code: string): string
{
	return Loc.getMessage(code) || '';
}

type Notifier = (params: { content: string, position: string, autoHideDelay: number }) => void;

// The toast is seen and never heard, so every message of the window goes through `note.ui.notify`:
// the balloon is drawn as before and the same words reach the live region of `ui.a11y`.
function notify(content: string): void
{
	show(content, notifyMessage);
}

// A refusal interrupts: the reader is waiting for the result of what they just did.
function notifyError(content: string): void
{
	show(content, notifyFailure);
}

function show(content: string, notifier: Notifier): void
{
	if (content === '')
	{
		return;
	}

	notifier({
		content,
		position: NotificationPosition.TOP_RIGHT,
		autoHideDelay: NOTIFICATION_HIDE_DELAY,
	});
}

/**
 * The window itself stays vanilla `ui.system.dialog`: only its contents are Vue, and the Vue
 * application lives exactly as long as the window does — its state is created on open and dropped
 * on close.
 *
 * A window that settles an existing knowledge base has no footer at all: every gesture in it writes
 * itself, so there is nothing to press and nothing to hold back. The one exception is the creation
 * of a knowledge base, which has no record to write to yet and keeps its "Create" and "Cancel"
 * (ADR Р13).
 */
export class NotePermissionsWindow
{
	#options: WindowOptions;
	#pinia: Pinia | null = null;
	#app: VueApp | null = null;
	#root: AppRoot | null = null;
	#dialog: Dialog | null = null;
	#createButton: Button | null = null;
	#unsubscribeStore: (() => void) | null = null;
	#isCreating: boolean = false;
	// Tells the answer of a load whether the window that asked for it is still the one on screen.
	#loadToken: number = 0;

	constructor(options: WindowOptions)
	{
		this.#options = options;
	}

	async open(): Promise<void>
	{
		this.#pinia = createPinia();
		setActivePinia(this.#pinia);

		const store = this.#store();
		store.kind = this.#options.kind;
		store.mode = this.#options.mode;
		store.targetId = this.#options.targetId;
		store.setName(this.#options.name ?? '');
		// A section builds its selector once, out of the grants the store holds at mount time, so
		// the window stays on the loader until they have arrived.
		store.isLoading = true;

		this.#render();

		const token = ++this.#loadToken;
		const [error] = await LoadPermissions.execute(
			this.#options.kind,
			this.#options.targetId,
			() => token !== this.#loadToken,
		);
		// Closing the window invalidates the load while the answer is in flight; everything below
		// would speak to a window that is no longer there.
		if (token !== this.#loadToken)
		{
			return;
		}

		store.isLoading = false;
		if (error)
		{
			console.error('note.permissions: failed to load permissions', error);
			notifyError(this.#store().error ?? '');
		}
	}

	close(): void
	{
		// `onHide` is what flushes and disposes; a window that never made it to a popup has neither,
		// and #dispose is idempotent either way.
		if (this.#dialog)
		{
			this.#dialog.hide();

			return;
		}

		this.#dispose();
	}

	#store(): ReturnType<typeof useNotePermissionsStore>
	{
		return useNotePermissionsStore(this.#pinia);
	}

	#render(): void
	{
		const container = Tag.render`<div></div>`;
		const title = getMessage('NOTE_PERMISSIONS_POPUP_TITLE');
		const footerButtons = this.#createFooterButtons();

		// Only `onHide` is of interest, and `DialogEvents` declares every handler as required.
		const events: Partial<DialogEvents> = {
			onHide: () => {
				Hint.hide();
				// The window is off the screen already: the answer to the load it asked for has
				// nowhere left to land.
				this.#loadToken += 1;
				void this.#flushAndDispose();
			},
		};

		this.#dialog = new Dialog({
			// A knowledge base is named in the heading row of the window, and the field for it goes
			// there from the application: `ui.system.dialog` takes only a string. An article is not
			// named here and keeps the text heading.
			title: this.#hasNameInHeading() ? '' : title,
			content: container,
			hasOverlay: true,
			hasCloseButton: true,
			hasVerticalPadding: false,
			hasHorizontalPadding: false,
			leftButtons: [],
			rightButtons: footerButtons,
			events: events as DialogEvents,
		});

		this.#dialog.show();
		const popupEl = container.closest('.popup-window') as HTMLElement | null;
		this.#mountApp(container, popupEl?.querySelector<HTMLElement>('.ui-system-dialog__header-left') ?? null);

		if (popupEl)
		{
			Dom.addClass(popupEl, 'note-permissions-dialog');
			if (footerButtons.length === 0)
			{
				// `ui.system.dialog` draws its footer whether or not anything was put into it.
				Dom.addClass(popupEl, '--no-footer');
			}

			Dom.addClass(popupEl, NoteThemeContext.resolveDesignSystemContext(this.#options.theme ?? ''));
			// The heading of a named window is a field of its own and names nothing but itself, and
			// a text heading is drawn as a plain headline with no id that `ui.system.dialog` ties to
			// the popup: either way the window is announced as an unnamed one without this.
			Dom.attr(popupEl, 'aria-label', title);
			// The window is as tall as its contents, and the contents are mounted after the first
			// adjust ran on an empty popup; recenter.
			PopupManager.getPopupById(popupEl.id)?.adjustPosition({ forceBindPosition: true });
		}

		if (this.#createButton)
		{
			this.#unsubscribeStore = this.#store().$subscribe(() => this.#syncCreateButton(), { flush: 'sync' });
			this.#syncCreateButton();
		}
	}

	// "Create" is pressable once the base has a name and a moderator, and not while the grants load.
	#syncCreateButton(): void
	{
		const button = this.#createButton;
		if (!button || this.#isCreating)
		{
			return;
		}

		const store = this.#store();
		button.setDisabled(!store.isValid || store.isLoading);
	}

	/**
	 * Creating a knowledge base is the one gesture of this window with nowhere to write itself: the
	 * record does not exist yet, and a base made in advance would stand half-settled in the sidebar
	 * of everyone who can see it. Every other mode of the window has no footer at all.
	 */
	#createFooterButtons(): Button[]
	{
		if (this.#options.mode !== PermissionsMode.Create)
		{
			return [];
		}

		const cancel = createButton({
			size: ButtonSize.LARGE,
			style: AirButtonStyle.PLAIN,
			useAirDesign: true,
			text: getMessage('NOTE_PERMISSIONS_POPUP_CANCEL'),
			dataset: { testid: 'note-permissions-cancel' },
			onclick: onClick(() => this.#dialog?.hide()),
		});

		const create = createButton({
			size: ButtonSize.LARGE,
			style: AirButtonStyle.FILLED,
			useAirDesign: true,
			text: getMessage('NOTE_PERMISSIONS_POPUP_CREATE_BUTTON'),
			// Identity for tests: the footer buttons are otherwise reachable only through
			// ui.system.dialog internals (`.ui-system-dialog__footer button.--style-filled`).
			dataset: { testid: 'note-permissions-save' },
			onclick: onClick(() => {
				void this.#handleCreate();
			}),
		});
		this.#createButton = create;

		return [cancel, create];
	}

	// The name of a knowledge base stands over both tabs, so it belongs to the window, not to a tab.
	#hasNameInHeading(): boolean
	{
		return this.#options.kind === PermissionsKind.Collection;
	}

	#isPublicTabAvailable(): boolean
	{
		return this.#options.externalAccessEnabled === true
			&& this.#options.kind === PermissionsKind.Collection
			&& this.#options.mode === PermissionsMode.Edit
			&& Number(this.#options.targetId) > 0;
	}

	#mountApp(container: HTMLElement, headerSlot: HTMLElement | null): void
	{
		const pinia = this.#pinia;
		if (!pinia)
		{
			return;
		}

		const app = BitrixVue.createApp(App, {
			publicTabAvailable: this.#isPublicTabAvailable(),
			collectionId: Number(this.#options.targetId ?? 0),
			headerSlot,
			// The right to manage the link is gone: the public tab has nothing left to offer.
			onClose: () => this.close(),
		});
		app.use(pinia);
		app.mixin(locMixin);
		this.#root = app.mount(container) as unknown as AppRoot;
		this.#app = app;
	}

	async #handleCreate(): Promise<void>
	{
		if (this.#isCreating)
		{
			return;
		}

		if (this.#pinia)
		{
			setActivePinia(this.#pinia);
		}

		const store = this.#store();
		if (!store.isValid || store.isLoading)
		{
			return;
		}

		this.#isCreating = true;
		this.#createButton?.setWaiting(true);
		try
		{
			const [error] = await CreateCollection.execute({ onCreated: this.#options.onCreated });
			if (error)
			{
				console.error('note.permissions: failed to create the knowledge base', error);
				notifyError((error as RollbackAwareError).noteRollbackFailed
					? getMessage('NOTE_PERMISSIONS_POPUP_ROLLBACK_FAILED')
					: getMessage('NOTE_PERMISSIONS_POPUP_CREATE_ERROR'));

				return;
			}
		}
		finally
		{
			this.#isCreating = false;
			// setWaiting(false) drops the `disabled` attribute, so the disabled state is applied after it.
			this.#createButton?.setWaiting(false);
			this.#syncCreateButton();
		}

		notify(getMessage('NOTE_PERMISSIONS_POPUP_CREATE_SUCCESS'));
		this.#dialog?.hide();
	}

	/**
	 * A gesture the moderator has already made must not die with the window: both pauses are cut
	 * short before the application that holds them goes away. The window is off the screen by then —
	 * the request simply outlives it, and a refusal arrives as a notification (ADR Р12).
	 */
	async #flushAndDispose(): Promise<void>
	{
		try
		{
			await Promise.all([
				AutosavePermissions.flush(),
				this.#root?.getPublicTab()?.flush() ?? Promise.resolve(),
			]);
		}
		catch (error)
		{
			console.error('note.permissions: failed to flush a pending write', error);
		}
		finally
		{
			this.#dispose();
		}
	}

	#dispose(): void
	{
		this.#loadToken += 1;
		AutosavePermissions.cancel();
		this.#unsubscribeStore?.();
		this.#unsubscribeStore = null;
		this.#app?.unmount();
		this.#app = null;
		this.#root = null;
		this.#createButton = null;
		this.#dialog = null;

		if (this.#pinia)
		{
			const pinia = this.#pinia;
			this.#pinia = null;
			disposePinia(pinia);
			if (getActivePinia() === pinia)
			{
				setActivePinia(undefined);
			}
		}
	}
}
