/* eslint-disable */
type AhaMomentNotifyPosition = 'top' | 'bottom';

type SpotLight = {
	show(): void;
	close(): void;
	getTargetContainer(): HTMLElement;
};

type AhaMomentNotifyCallbacks = {
	onClose: () => void;
};

type AhaMomentNotifyOptions = {
	id?: string;
	notifyText?: string;
	notifyTitle?: string;
	promoId?: string;
	bindElement?: HTMLElement;
	position?: string;
	centerOnBindElement?: boolean;
	className?: string;
	targetContainer?: HTMLElement;
	testId?: string;
	claim?: () => Promise<boolean> | boolean;
	canShow?: () => boolean;
	onClose?: () => void;
	closeAriaLabel: string;
};

declare namespace BX.Call.ViewInternal {
	class AhaMomentNotify {
		popup: BX.Main.Popup | null;
		id: string;
		notifyText: string;
		notifyTitle: string;
		promoId: string;
		popupTemplate: HTMLElement | null;
		bindElement: HTMLElement | undefined;
		notifyColor: string;
		position: AhaMomentNotifyPosition;
		spotlight: SpotLight | null;
		closed: boolean;
		closedByUser: boolean;
		centerOnBindElement: boolean;
		extraClassName: string;
		targetContainer: HTMLElement;
		testId: string;
		claim: (() => Promise<boolean> | boolean) | null;
		canShow: () => boolean;
		callbacks: AhaMomentNotifyCallbacks;
		constructor(config: AhaMomentNotifyOptions);
		getPopupTemplate(): void;
		getSpotlight(): SpotLight | null;
		create(): void;
		/**
		 * Puts the popup over the middle of the element it explains and lands the angle on that same
		 * middle. Both are measured from the real rectangles, so an element near the edge of the window
		 * keeps its angle while the popup itself is held inside the viewport.
		 */
		alignToBindElement(): void;
		show(): void;
		close(): void;
	}
}
