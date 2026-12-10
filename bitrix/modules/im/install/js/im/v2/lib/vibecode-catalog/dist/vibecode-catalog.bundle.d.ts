/* eslint-disable */
type AppCreationFunctionsResult = {
	isAvailable: true;
	functions: {
		[functionName: string]: AppCreationFunction;
	};
} | {
	isAvailable: false;
	reason: AppCreationAbsenceReasonItem;
};

type AppCreationFunction = (...args: unknown[]) => unknown;

type AppCreationAbsenceReasonItem = typeof BX.Messenger.v2.Lib.AppCreationAbsenceReason[keyof typeof BX.Messenger.v2.Lib.AppCreationAbsenceReason];

type VibecodeCatalogWindowOptions = {
	onStateChange: (isOpen: boolean) => void;
};

declare namespace BX.Messenger.v2.Lib {
	const AppCreationAbsenceReason: {
		readonly extensionMissing: "extensionMissing";
		readonly loadFailed: "loadFailed";
		readonly invalidFunctionName: "invalidFunctionName";
	};

	/**
	 * Presence is judged by the requested functions, not by a rejection: the loader resolves a missing
	 * extension with a copy of window, so a name that window already has would be found in any case.
	 * The loader keeps the outcome for the page lifetime, hence no own cache or retries.
	 */
	function loadAppCreationFunctions(functionNames: string[]): Promise<AppCreationFunctionsResult>;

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
	const CatalogEvent: {
		readonly request: "im:vibe-code-catalog:request";
		readonly stateChanged: "im:vibe-code-catalog:state-changed";
	};

	const CatalogIconMarker: {
		readonly className: "bx-im-list-container-vibe-code-catalog-button__container";
		readonly eventsAttribute: "data-bx-vibe-code-catalog-events";
	};

	class VibecodeCatalogWindow {
		constructor({ onStateChange }: VibecodeCatalogWindowOptions);
		isOpen(): boolean;
		toggle(anchor: HTMLElement): void;
		close(): void;
		destroy(): void;
	}
}
