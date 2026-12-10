/* eslint-disable */
type AiAgentsSectionParams = {
	containerId: string;
	cardIds: string[];
	availability: AvailabilityParams;
};

type AvailabilityParams = {
	state: string;
	limitCode?: string;
};

type RightPanelSurface = {
	isExpanded: () => boolean;
	preload: () => Promise<unknown>;
	expand: (params: {
		chatId: number;
	}) => void;
	subscribeOnce: (eventName: string, listener: () => void) => unknown;
	unsubscribe: (eventName: string, listener: () => void) => unknown;
};

type AiAgentsHeroParams = {
	containerId: string;
};

type AiAgentsSliderFrameParams = {
	width: number;
};

declare namespace BX.BIConnector {
	class AiAgentsSection {
		constructor(container: HTMLElement, params: AiAgentsSectionParams, rightPanel: RightPanel);
		static init(params: AiAgentsSectionParams, rightPanel?: RightPanel): AiAgentsSection | null;
		destroy(): void;
	}

	class RightPanel {
		constructor(surface?: RightPanelSurface | null);
		hasSurface(): boolean;
		/** Returns the release of the listener. */
		onCollapse(listener: () => void): () => void;
		preload(): void;
		show(chatId: number): Promise<string>;
	}

	/**
	 * The header art follows the pointer: every layer shifts by its depth, and while the pointer is over the header
	 * the layers drift. When the pointer leaves, each layer finishes its current drift cycle and stops.
	 */
	class AiAgentsHero {
		static init(params: AiAgentsHeroParams): AiAgentsHero | null;
		constructor(art: SVGSVGElement, hero: HTMLElement);
		destroy(): void;
	}

	/**
	 * The dark window of the section is the drawer itself: the slider frame loses its background and shadow,
	 * so the dimmed page shows above the window and at its rounded corners, and the labels go down along the window.
	 * The drawer keeps the width of the layout however the slider was opened.
	 */
	class AiAgentsSliderFrame {
		static adapt(params: AiAgentsSliderFrameParams, frameWindow?: Window): boolean;
	}

	const PanelOutcome: Readonly<{
		NoSurface: "no_surface";
		Shown: "shown";
		PanelFailed: "panel_failed";
	}>;

	/**
	 * The section opens in a slider frame, where the site template is absent:
	 * the chat column belongs to the portal page around it.
	 */
	const resolveSurface: (host?: Window) => RightPanelSurface | null;

	const Availability: Readonly<{
		Ready: "ready";
		Tariff: "tariff";
		Unavailable: "unavailable";
		Preparing: "preparing";
	}>;

	/** Values also identify rendered states in tests. */
	const LaunchState: Readonly<{
		CardPending: "ai-agents-card-pending";
		RefusalTariff: "ai-agents-refusal-tariff";
		RefusalUnavailable: "ai-agents-refusal-unavailable";
		RefusalPreparing: "ai-agents-refusal-preparing";
		LaunchStarting: "ai-agents-launch-starting";
		LaunchStarted: "ai-agents-launch-started";
		LaunchNoSurface: "ai-agents-launch-no-surface";
		LaunchFailed: "ai-agents-launch-failed";
		LaunchTimeout: "ai-agents-launch-timeout";
		LaunchPanelFailed: "ai-agents-launch-panel-failed";
	}>;

	const StatusAction: Readonly<{
		None: "none";
		Retry: "ai-agents-launch-retry";
		ChatLink: "ai-agents-launch-chat-link";
	}>;

	/**
	 * Keys match the server scenario catalog, values name the card art the component template renders
	 * (the 3D plate images/cards/<name>.webp).
	 */
	const CardIcon: {
		readonly [cardId: string]: string;
	};
}
