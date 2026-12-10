/* eslint-disable */
declare global {
	namespace BX.UI {
		type LabelIconHandlers = Record<string, (event: globalThis.Event) => void>;

		type LabelOptions = {
			text?: string | number | null;
			color?: string | null;
			size?: string | null;
			link?: string | null;
			fill?: boolean;
			customClass?: string | null;
			icon?: LabelIconHandlers | null;
			status?: string | null;
			loader?: BX.Loader;
		};

		class Label {
			static Color: typeof LabelColor;
			static Size: typeof LabelSize;
			text: string | number | null | undefined;
			color: string | null | undefined;
			size: string | null | undefined;
			link: string | null | undefined;
			fill: boolean;
			customClass: string | null | undefined;
			icon: LabelIconHandlers | null | undefined;
			status: string | null | undefined;
			loader: BX.Loader | null;
			classList: string;
			textContainer: HTMLElement | null;
			iconNode: HTMLElement | null;
			node: LabelNodes;
			constructor(options: LabelOptions);
			setColor(color: string | null | undefined): void;
			getColor(): string | null | undefined;
			setFill(fill: boolean | undefined): void;
			getFill(): boolean;
			setSize(size: string | null | undefined): void;
			getSize(): string | null | undefined;
			/**
			 * Switching between a link and a div replaces the container of a mounted label:
			 * listeners bound to the old container are not moved.
			 * A rendered label outside the DOM keeps its tag, so the node returned by render() stays valid.
			 */
			setLink(link: string | null | undefined): void;
			getLink(): string | null | undefined;
			setText(text: string | number | null | undefined): this;
			getText(): string | number | null | undefined;
			getTextContainer(): HTMLElement;
			setCustomClass(customClass: string | null | undefined): void;
			getCustomClass(): string | null | undefined;
			setClassList(): void;
			getClassList(): string;
			updateClassList(): void;
			getIconAction(): HTMLElement;
			getLoader(): BX.Loader;
			setStatus(status?: string | null): void;
			getContainerStatus(): HTMLElement;
			getContainer(): HTMLElement;
			render(): HTMLElement;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class LabelColor {
			static DEFAULT: string;
			static DANGER: string;
			static SUCCESS: string;
			static WARNING: string;
			static PRIMARY: string;
			static SECONDARY: string;
			static LIGHT: string;
			static TAG_SECONDARY: string;
			static TAG_LIGHT: string;
			static LIGHT_BLUE: string;
			static LIGHT_GREEN: string;
			static ORANGE: string;
			static LIGHT_ORANGE: string;
			static YELLOW: string;
			static LIGHT_YELLOW: string;
			static LIGHT_RED: string;
			static LAVENDER: string;
			static COPILOT_LIGHT: string;
			static COPILOT_LIGHT_REVERSE: string;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class LabelSize {
			static MD: string;
			static SM: string;
			static LG: string;
		}
	}
}

type LabelNodes = {
	container: HTMLElement | null;
	status: HTMLElement | null;
};

export {};
