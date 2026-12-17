/* eslint-disable */
type CloudRecordInfoPopupCallbacks = {
	turnOn: () => void;
	onClose: () => void;
	onDestroy: () => void;
};

type CloudRecordInfoPopupConfig = {
	isCloudRecordFeaturesEnabled: boolean;
	tariffAvailable?: boolean;
	callId: string;
	bindElement?: HTMLElement;
	targetContainer?: HTMLElement;
	source?: BX.Call.Lib.ViewContract.CloudRecordInfoPopupSource;
	turnOn?: () => void;
	onClose?: () => void;
	onDestroy?: () => void;
};

type CommonRecordMenuPopupCallbacks = {
	onStart: (kind: CommonRecordKind) => void;
	onStop: () => void;
	onPause: () => void;
	onDestroy: () => void;
	onClose: () => void;
	onOpenStateChange: (isOpen: boolean) => void;
};

type CommonRecordKind = 'audio' | 'video';

type CommonRecordMenuPopupConfig = {
	bindElement?: HTMLElement;
	targetContainer?: HTMLElement;
	popupType?: CommonRecordMenuPopupType;
	state?: string;
	isDesktopRecord?: boolean;
	isServiceEnabled?: boolean;
	onStart?: (kind: CommonRecordKind) => void;
	onStop?: () => void;
	onPause?: () => void;
	onDestroy?: () => void;
	onClose?: () => void;
	onOpenStateChange?: (isOpen: boolean) => void;
};

type CommonRecordMenuPopupType = 'kind' | 'control';

type CommonRecordState = {
	state: string;
	type: string;
	userId: number;
	date: {
		start: string | null;
		pause: unknown[];
	};
};

declare namespace BX.Call.ViewInternal {
	class CloudRecordInfoPopup {
		popup: BX.Main.Popup | null;
		popupTemplate: HTMLElement | null;
		isCloudRecordFeaturesEnabled: boolean;
		tariffAvailable: boolean;
		callId: string;
		bindElement: HTMLElement | undefined;
		targetContainer: HTMLElement;
		callbacks: CloudRecordInfoPopupCallbacks;
		constructor(config: CloudRecordInfoPopupConfig);
		getPopupContainer(): HTMLElement | null;
		isShown(): boolean;
		onAfterPopupShow(): void;
		show(): void;
		close(): void;
		toggle(): void;
		sendAnalytics(popupType: string): void;
	}

	const CloudRecordInfoPopupSource: {
		User: "user";
		Promo: "promo";
	};

	class CommonRecordMenuPopup {
		bindElement: HTMLElement | undefined;
		targetContainer: HTMLElement;
		callbacks: CommonRecordMenuPopupCallbacks;
		constructor(config: CommonRecordMenuPopupConfig);
		getPopupContainer(): HTMLElement | null;
		isShown(): boolean;
		show(): void;
		close(): void;
		destroy(): void;
		toggle(): void;
	}

	function createDefaultCommonRecordState(): CommonRecordState;
}
