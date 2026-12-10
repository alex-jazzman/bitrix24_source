import { Dom, Tag } from 'main.core';
import { type Popup, PopupManager } from 'main.popup';
import { Dialog, DialogBackground } from 'ui.system.dialog';
import { type App as VueApp, BitrixVue } from 'ui.vue3';
import { createPinia, disposePinia, getActivePinia, type Pinia, setActivePinia } from 'ui.vue3.pinia';

import { RightsPopupMode } from '../const/rights-popup';
import {
	loadRights,
	type RightsPopupClosedResult,
	type RightsPopupParams,
} from '../feature/load-rights/load-rights';
import { isExtendedRightsChanged, whenSaved } from '../feature/save-rights/save-rights';
import { notifyError } from '../lib/notify/notify';
import { type RightsStore, useRightsStore } from '../model/rights/rights';
import { type RightsTarget } from '../model/rights/types';

import { App } from './app';

import '../style.css';

const ScopeClass = 'disk-rights-popup';

/**
 * A disposed instance keeps no public mark of its own, so every popup puts the one it disposes
 * here: the instances popups dispose are the ones another popup may hold as the previous context.
 */
const disposedPinias: WeakSet<Pinia> = new WeakSet();

/**
 * The context each popup has taken over. A popup opened above another one remembers that one, so
 * the chain leads from the topmost popup down to the context of the page itself.
 */
const previousPinias: WeakMap<Pinia, Pinia> = new WeakMap();

// the nearest living context below the popup: the disposed ones in between are stepped over
function findLivingPrevious(pinia: Pinia): Pinia | undefined
{
	let previous = previousPinias.get(pinia);

	while (previous !== undefined && disposedPinias.has(previous))
	{
		previous = previousPinias.get(previous);
	}

	return previous;
}

function toTarget(params: RightsPopupParams): RightsTarget
{
	return {
		storageId: params.storageId,
		objectId: params.mode === RightsPopupMode.Object ? params.objectId : null,
		isBitrix24: params.isBitrix24,
	};
}

/**
 * The single entry point of the rights popup: the storage and the object are modes of one window.
 * The dialog appears only after the rights are read, so an unsuccessful response leaves nothing
 * on screen but the error notification.
 */
export class RightsPopup
{
	#dialog: Dialog | null = null;
	#app: VueApp | null = null;
	#pinia: Pinia | null = null;
	#container: HTMLElement | null = null;
	#title: string = '';
	#openGeneration: number = 0;
	#stopSelectorTracking: (() => void) | null = null;
	#store: RightsStore | null = null;
	#onClosed: ((result: RightsPopupClosedResult) => void) | null = null;
	// the saves of the windows already gone: they outlive their window and go on to the server
	#savesOfClosed: Set<Promise<void>> = new Set();

	async open(params: RightsPopupParams): Promise<void>
	{
		const openGeneration = ++this.#openGeneration;

		// the rights are read once the saves of the previous window are answered, so they show its changes
		const previousSaves = this.#getPreviousSaves();
		if (previousSaves.length > 0)
		{
			await Promise.all(previousSaves);

			if (!this.#isCurrentOpen(openGeneration))
			{
				return;
			}
		}

		const result = await loadRights(params);

		if (!this.#isCurrentOpen(openGeneration))
		{
			return;
		}

		if (!result.isLoaded)
		{
			notifyError(result.errorMessage);

			return;
		}

		// a popup still on screen is dropped first: the title of the dialog is fixed when it is built
		const previousDialog = this.#dialog;
		this.#reset();
		previousDialog?.hide();

		const pinia = this.#ensurePinia();
		const store = useRightsStore(pinia);
		store.fill(result.snapshot, toTarget(params));
		this.#store = store;
		this.#onClosed = params.mode === RightsPopupMode.Storage ? params.onClosed ?? null : null;
		this.#title = result.snapshot.title;
		this.#trackSelector(store);

		const container = this.#createDialog();
		this.#mount(container, pinia);

		this.#dialog?.show();
	}

	close(): void
	{
		this.#openGeneration += 1;

		if (this.#dialog !== null)
		{
			this.#dialog.hide();

			return;
		}

		this.#reset();
	}

	#createDialog(): HTMLElement
	{
		const container: HTMLElement = Tag.render`<div class="${ScopeClass}__content"></div>`;
		const dialog: Dialog = new Dialog({
			title: this.#title,
			content: container,
			hasOverlay: true,
			// the grey ground of the window sets off the white card, as in disk.sharing-access-popup
			background: DialogBackground.vibrant,
			// a click outside closes the window the way the cancel button does: the popups opened from it
			// lie above the overlay, so a click inside them never reaches it
			closeByClickOutside: true,
			closeByEsc: true,
			// every event of the dialog is declared as required, so the unused ones are stubbed here
			events: {
				onShow: () => {},
				onHide: () => {},
				onAfterShow: () => this.#markPopup(),
				// a dialog replaced by a newer opening hides on its own and leaves the newer one alone
				onAfterHide: () => {
					if (this.#dialog === dialog)
					{
						this.#reset();
					}
				},
			},
		});
		this.#dialog = dialog;
		this.#container = container;

		return container;
	}

	/**
	 * The dialog builds its own popup window, so the scope class is put on it after showing. The
	 * title of the dialog is drawn but never bound to the window, and the dialog has no option for
	 * an accessible name, so the title goes straight onto the node. The window takes the focus
	 * unless a focus trap of the platform has already put it inside.
	 */
	#markPopup(): void
	{
		const popup = this.#container?.closest<HTMLElement>('.popup-window');
		if (!popup)
		{
			return;
		}

		Dom.addClass(popup, ScopeClass);
		Dom.attr(popup, 'aria-label', this.#title);

		if (!popup.contains(document.activeElement))
		{
			popup.focus();
		}
	}

	#getPopupWindow(): Popup | null
	{
		const popupNode = this.#container?.closest<HTMLElement>('.popup-window');

		return popupNode ? PopupManager.getPopupById(popupNode.id) : null;
	}

	/**
	 * The selector and the menu of the levels close on a click outside them as well. A click on the
	 * overlay is outside both them and the window, so while one of them is up the window stops closing
	 * that way and the click puts away the one on top alone, the way Escape does.
	 */
	#trackSelector(store: RightsStore): void
	{
		this.#stopSelectorTracking?.();
		this.#stopSelectorTracking = store.$subscribe(
			() => this.#getPopupWindow()?.setAutoHide(!store.isSelectorOpen && !store.isLevelMenuOpen),
			{ flush: 'sync' },
		);
	}

	// A dedicated Pinia keeps the popup state out of the host page.
	#ensurePinia(): Pinia
	{
		if (this.#pinia === null)
		{
			// mounting the app makes our instance the active one, so the page context is kept to be put back
			const previous = getActivePinia();
			this.#pinia = createPinia();

			if (previous !== undefined)
			{
				previousPinias.set(this.#pinia, previous);
			}
		}

		return this.#pinia;
	}

	#mount(container: HTMLElement, pinia: Pinia): void
	{
		const app = BitrixVue.createApp(App);
		app.use(pinia);
		app.mount(container);
		this.#app = app;
	}

	// unmounting the app destroys the entity selector together with the adding button that owns it
	#unmount(): void
	{
		if (this.#app !== null)
		{
			this.#app.unmount();
			this.#app = null;
		}

		if (this.#pinia !== null)
		{
			const pinia = this.#pinia;
			this.#pinia = null;
			disposePinia(pinia);
			disposedPinias.add(pinia);

			// a disposed instance must not stay the global context of the page, so the context goes
			// back down the chain: another popup may have disposed the one taken over directly
			if (getActivePinia() === pinia)
			{
				setActivePinia(findLivingPrevious(pinia));
			}
		}
	}

	#getPreviousSaves(): Promise<void>[]
	{
		const saving = this.#store === null ? null : whenSaved(this.#store);

		return saving === null ? [...this.#savesOfClosed] : [...this.#savesOfClosed, saving];
	}

	/**
	 * A save still on the way when the window goes keeps running: the next opening waits for it, and the
	 * caller hears of the closing only once it is answered.
	 */
	#releaseStore(): void
	{
		const store = this.#store;
		const onClosed = this.#onClosed;
		this.#store = null;
		this.#onClosed = null;

		if (store === null)
		{
			return;
		}

		const notify = (): void => onClosed?.({ isExtendedRightsChanged: isExtendedRightsChanged(store) });
		const saving = whenSaved(store);

		if (saving === null)
		{
			notify();

			return;
		}

		this.#savesOfClosed.add(saving);
		void saving.then(() => {
			this.#savesOfClosed.delete(saving);
			notify();
		});
	}

	#reset(): void
	{
		this.#releaseStore();
		this.#stopSelectorTracking?.();
		this.#stopSelectorTracking = null;
		this.#dialog = null;
		this.#unmount();
		this.#container = null;
		this.#title = '';
	}

	#isCurrentOpen(openGeneration: number): boolean
	{
		return this.#openGeneration === openGeneration;
	}
}
