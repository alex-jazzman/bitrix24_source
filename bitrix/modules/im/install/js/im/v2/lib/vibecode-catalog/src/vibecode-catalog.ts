import { EventEmitter, type BaseEvent } from 'main.core.events';

export { AppCreationAbsenceReason, loadAppCreationFunctions } from './app-creation-loader';
export type { AppCreationFunction, AppCreationFunctionsResult } from './app-creation-loader';

/**
 * Cross-module contract with the vibecodeconnector.im-button-binder extension (feature vibecodeconnector.catalog).
 * The event names and the catalog icon markers are mirrored on the vibecodeconnector side --
 * rename them in lockstep or the integration breaks silently.
 *
 * @emits 'im:vibe-code-catalog:request' {open: boolean, node: ?HTMLElement}
 *   -- handled by the binder to open/close the catalog
 * @listens 'im:vibe-code-catalog:state-changed' {active: boolean}
 *   -- emitted by the binder to sync the pressed state
 * @see vibecodeconnector/install/js/vibecodeconnector/im-button-binder/src/binder.js
 */
export const CatalogEvent = {
	request: 'im:vibe-code-catalog:request',
	stateChanged: 'im:vibe-code-catalog:state-changed',
} as const;

// The binder treats the node with the class as the catalog icon and binds its own click handler to it
// unless the events attribute is present, so only the icon may carry either of them.
export const CatalogIconMarker = {
	className: 'bx-im-list-container-vibe-code-catalog-button__container',
	eventsAttribute: 'data-bx-vibe-code-catalog-events',
} as const;

type VibecodeCatalogWindowOptions = {
	onStateChange: (isOpen: boolean) => void,
};

type StateChangedData = {
	active?: boolean,
};

// The binder reports the state only when it changes, so the flag is kept once for the module:
// an element created while the catalog is already open has to start from it.
let isCatalogOpen = false;

EventEmitter.subscribe(CatalogEvent.stateChanged, (event: BaseEvent<StateChangedData>): void => {
	isCatalogOpen = event.getData()?.active === true;
});

export class VibecodeCatalogWindow
{
	#onStateChange: (isOpen: boolean) => void;
	#isDestroyed: boolean = false;

	constructor({ onStateChange }: VibecodeCatalogWindowOptions)
	{
		this.#onStateChange = onStateChange;

		EventEmitter.subscribe(CatalogEvent.stateChanged, this.#handleStateChanged);
	}

	isOpen(): boolean
	{
		return isCatalogOpen;
	}

	toggle(anchor: HTMLElement): void
	{
		this.#emitRequest(!this.isOpen(), anchor);
	}

	close(): void
	{
		if (this.isOpen())
		{
			this.#emitRequest(false, null);
		}
	}

	destroy(): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		this.#isDestroyed = true;
		this.close();
		EventEmitter.unsubscribe(CatalogEvent.stateChanged, this.#handleStateChanged);
	}

	// The module-level listener is subscribed earlier, so the shared flag is already up to date here.
	#handleStateChanged = (): void => {
		this.#onStateChange(isCatalogOpen);
	};

	#emitRequest(open: boolean, node: HTMLElement | null): void
	{
		EventEmitter.emit(CatalogEvent.request, { open, node });
	}
}
