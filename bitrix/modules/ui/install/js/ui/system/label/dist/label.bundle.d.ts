/* eslint-disable */
declare global {
	namespace BX.UI.System.Label {
		type LabelOptions = {
			size?: string;
			value?: string;
			style?: string;
			border?: boolean;
			icon?: string | null;
		};

		const LabelStyle: Readonly<{
			FILLED_EXTRA: "filledExtra";
			FILLED: "filled";
			FILLED_ALERT: "filledAlert";
			FILLED_WARNING: "filledWarning";
			FILLED_SUCCESS: "filledSuccess";
			FILLED_NO_ACCENT: "filledNoAccent";
			FILLED_INVERTED: "filledInverted";
			FILLED_ALERT_INVERTED: "filledAlertInverted";
			FILLED_WARNING_INVERTED: "filledWarningInverted";
			FILLED_SUCCESS_INVERTED: "filledSuccessInverted";
			FILLED_NO_ACCENT_INVERTED: "filledNoAccentInverted";
			TINTED: "tinted";
			TINTED_SUCCESS: "tintedSuccess";
			TINTED_WARNING: "tintedWarning";
			TINTED_ALERT: "tintedAlert";
			TINTED_VIOLET: "tintedViolet";
			TINTED_NO_ACCENT: "tintedNoAccent";
			COLLAB: "collab";
			OUTLINE_NO_ACCENT: "outlineNoAccent";
			FILLED_BITRIX_GPT: "filledBitrixGpt";
			TINTED_BITRIX_GPT: "tintedBitrixGpt";
			OUTLINE_BITRIX_GPT: "outlineBitrixGpt";
		}>;

		const LabelSize: Readonly<{
			MD: "md";
			SM: "sm";
			XS: "xs";
		}>;

		const LabelIcon: Readonly<{
			NONE: "";
			CHECK: "check";
			ATTENTION: "attention";
			CROSS: "cross";
			QUESTION: "question";
			CHECK_STROKE: "checkStroke";
			CROSS_STROKE: "crossStroke";
			PROCESS_STROKE: "processStroke";
		}>;

		class Label {
			constructor(options?: LabelOptions);
			render(): HTMLElement;
			renderOnNode(node: HTMLElement): void;
			getStyle(): string;
			setStyle(style: string): void;
			setSize(size: string): void;
			getSize(): string;
			getValue(): string;
			setValue(value: string): void;
			setIcon(icon: string | null): void;
			setBordered(flag?: boolean): void;
			destroy(): void;
		}
	}
}

export {};
