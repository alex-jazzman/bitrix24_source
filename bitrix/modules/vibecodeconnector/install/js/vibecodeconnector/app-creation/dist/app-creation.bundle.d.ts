/* eslint-disable */
type AppCreationOptions = {
	analytics?: AppCreationAnalytics;
	getInitialPrompt?: () => string | undefined;
	onOpen?: (mode: AppCreationMode) => void;
	onClose?: () => void;
};

type AppCreationAnalytics = {
	tool: string;
	category: string;
	[key: string]: string;
};

type AppCreationMode = 'create' | 'fallback';

declare namespace BX.Vibecodeconnector {
	function isAppCreationAvailable(): boolean;

	function openAppCreation(options?: AppCreationOptions): Promise<void>;

	function openVibecodeCabinet(): boolean;

	function bindAppCreation(node: Element, options?: AppCreationOptions): (() => void) | null;
}
