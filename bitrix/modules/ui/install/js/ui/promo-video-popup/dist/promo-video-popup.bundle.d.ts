/* eslint-disable */
declare global {
	namespace BX.UI {
		type PromoVideoPopupOptions = {
			videoSrc: string;
			videoContainerMinHeight?: number;
			width?: number;
			title?: string | null;
			text?: string | null;
			icon?: string;
			colors?: PromoVideoPopupOptionsColors;
			targetOptions: PromoVideoPopupTargetOptions;
			angleOptions?: PromoVideoPopupAngleOptions | null | false;
			offset?: PromoVideoPopupOffset;
			button?: PromoVideoPopupButtonOptions;
			useOverlay?: boolean;
		};

		type PromoVideoPopupOptionsColors = {
			iconBackground?: string;
			title?: string;
			/**
			 * @deprecated Use button option from PromoVideoPopupOptions instead
			 */
			button?: BX.UI.ButtonColorValue;
		};

		/**
		 * `null` opens the window in the center of the screen. A string does the same and is kept only for
		 * compatibility with the consumers that passed a placeholder to get through the required option.
		 */
		type PromoVideoPopupTargetOptions = HTMLElement | {
			top: number;
			left: number;
		} | null | string;

		type PromoVideoPopupAngleOptions = {
			position: (typeof AnglePosition)[keyof typeof AnglePosition];
			offset?: number;
		};

		type PromoVideoPopupOffset = {
			top?: number;
			left?: number;
		};

		type PromoVideoPopupButtonOptions = {
			color?: BX.UI.ButtonColorValue;
			text?: string | null;
			size?: BX.UI.ButtonSizeValue;
			position?: (typeof PromoVideoPopupButtonPosition)[keyof typeof PromoVideoPopupButtonPosition];
		};

		const AnglePosition: Readonly<{
			TOP: "top";
			LEFT: "left";
			BOTTOM: "bottom";
			RIGHT: "right";
		}>;

		const PromoVideoPopupEvents: Readonly<{
			ACCEPT: "accept";
			HIDE: "hide";
		}>;

		const PromoVideoPopupButtonPosition: Readonly<{
			LEFT: "left";
			RIGHT: "right";
			CENTER: "center";
		}>;

		class PromoVideoPopup extends BX.Event.EventEmitter {
			constructor(options: PromoVideoPopupOptions);
			/**
			 * @deprecated
			 */
			static getWidth(): number;
			show(): void;
			hide(): void;
			isShown(): boolean;
			adjustPosition(): void;
			getWidth(): number;
			setTargetOptions(targetOptions: PromoVideoPopupTargetOptions): this;
		}
	}
}

export {};
