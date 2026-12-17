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

type AiAgentsPresetsParams = {
	containerId: string;
	presets: {
		[presetId: string]: PresetPrompt;
	};
	cowork: CoworkEntry;
	coworkArt: string;
};

type PresetPrompt = {
	title: string;
	prompt: string;
};

type CoworkEntry = {
	state: string;
	url: string;
};

type AiAgentsSliderFrameParams = {
	width: number;
	keepLabels?: boolean;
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
	 * The presets in Cowork and in the external agent; BitrixGPT launches are AiAgentsSection's.
	 * Cowork takes no starting prompt from other modules, so both Cowork and the external agent get
	 * the preset prompt to copy and paste as the first message; Cowork itself opens in a new tab.
	 */
	class AiAgentsPresets {
		constructor(container: HTMLElement, params: AiAgentsPresetsParams);
		static init(params: AiAgentsPresetsParams): AiAgentsPresets | null;
		destroy(): void;
	}

	const CoworkState: Readonly<{
		Missing: "missing";
		Disconnected: "disconnected";
		Ready: "ready";
	}>;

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
}
