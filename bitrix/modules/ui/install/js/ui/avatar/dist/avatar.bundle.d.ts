/* eslint-disable */
declare global {
	namespace BX.UI {
		type AvatarOptions = {
			title?: string;
			userName?: string;
			initials?: string;
			userpicPath?: string;
			picPath?: string;
			size?: number;
			baseColor?: string;
			borderColor?: string;
			borderInnerColor?: string;
			events?: AvatarEvents;
		};

		type AvatarEvents = {
			[eventName: string]: AvatarEventHandler;
		};

		type AvatarEventHandler = (event: globalThis.Event) => void;

		type SvgAttributes = {
			[name: string]: string | number;
		};

		type AvatarNodes = {
			avatar: HTMLElement | null;
			initials: HTMLElement | null;
			svgUserPic: SVGElement | null;
			svgMask: SVGElement | null;
			svgDefaultUserPic: SVGElement | null;
		};

		class AvatarBase {
			options: AvatarOptions;
			node: AvatarNodes;
			events: AvatarEvents;
			title: string | null;
			userName: string | null;
			initials: string | null;
			picPath: string | null;
			userpicPath: string | null;
			unicId: string | null;
			size: number | null;
			baseColor: string | null;
			borderColor: string | null;
			borderInnerColor: string | null;
			constructor(options?: AvatarOptions);
			setEvents(events?: AvatarEvents): this;
			hexToRgb(hex: string): string;
			setBorderColor(colorCode?: string): this;
			setBorderInnerColor(colorCode?: string): this;
			setBaseColor(colorCode?: string): this;
			getUnicId(): string;
			getDefaultOptions(): AvatarOptions;
			setTitle(text?: string): this;
			getInitialsNode(): HTMLElement;
			/**
			 * Explicit initials win over the ones derived from the title; an empty string drops them,
			 * so the avatar falls back to the title or, without one, to the default picture.
			 */
			setInitials(text?: string | null): this;
			/**
			 * Shows the initials text; `null` removes the text node. A subclass without text overrides it.
			 */
			renderInitialsText(text: string | null): void;
			getSvgElement(tag: string, attr?: SvgAttributes): SVGElement;
			getMaskNode(): SVGElement;
			setMask(): void;
			getDefaultUserPic(): SVGElement;
			getUserPicNode(): SVGElement;
			setDefaultUserPic(): this;
			removeDefaultUserPic(): this;
			/**
			 * A subclass whose default picture is a brand mark (drawn in the container template) keeps it
			 * with any data: initials and pictures only take away the pale "no data" look.
			 */
			hasBrandDefaultUserPic(): boolean;
			setPic(url?: string): this;
			removePic(): this;
			setUserPic(url?: string): this;
			removeUserPic(): this;
			setSize(size?: number): this;
			getContainer(): HTMLElement;
			renderTo(node: Element | null | undefined): HTMLElement | null;
		}

		class AvatarRound extends AvatarBase {
		}

		class AvatarRoundBitrixGpt extends AvatarRoundGuest {
			hasBrandDefaultUserPic(): boolean;
			getDefaultUserPic(): SVGElement;
			getContainer(): HTMLElement;
		}

		class AvatarRoundGuest extends AvatarBase {
			getMaskNode(): SVGElement;
			getDefaultUserPic(): SVGElement;
			getUserPicNode(): SVGElement;
			getContainer(): HTMLElement;
		}

		class AvatarRoundCopilot extends AvatarRoundGuest {
			renderInitialsText(_text: string | null): void;
			hasBrandDefaultUserPic(): boolean;
			getDefaultUserPic(): SVGElement;
			getContainer(): HTMLElement;
		}

		class AvatarRoundMarta extends AvatarRoundGuest {
			hasBrandDefaultUserPic(): boolean;
			getDefaultUserPic(): SVGElement;
			getContainer(): HTMLElement;
		}

		class AvatarRoundExtranet extends AvatarRoundGuest {
			getContainer(): HTMLElement;
		}

		class AvatarRoundAccent extends AvatarRoundGuest {
			getContainer(): HTMLElement;
		}

		class AvatarHexagon extends AvatarBase {
			getMaskNode(): SVGElement;
			getContainer(): HTMLElement;
		}

		class AvatarHexagonGuest extends AvatarBase {
			getUserPicNode(): SVGElement;
			getDefaultUserPic(): SVGElement;
			getMaskNode(): SVGElement;
			getContainer(): HTMLElement;
		}

		class AvatarHexagonExtranet extends AvatarHexagonGuest {
			getContainer(): HTMLElement;
		}

		class AvatarHexagonAccent extends AvatarHexagonGuest {
			getContainer(): HTMLElement;
		}

		class AvatarSquare extends AvatarBase {
			getMaskNode(): SVGElement;
			getContainer(): HTMLElement;
		}

		class AvatarSquareGuest extends AvatarSquare {
			getMaskNode(): SVGElement;
			getDefaultUserPic(): SVGElement;
			getUserPicNode(): SVGElement;
			getContainer(): HTMLElement;
		}

		class AvatarSquareExtranet extends AvatarSquareGuest {
			getContainer(): HTMLElement;
		}

		class AvatarSquareAccent extends AvatarSquareGuest {
			getContainer(): HTMLElement;
		}

		class AvatarHexagonProject extends AvatarBase {
			getDefaultOptions(): AvatarOptions;
			getUserPicNode(): SVGElement;
			getDefaultUserPic(): SVGElement;
			getMaskNode(): SVGElement;
			getContainer(): HTMLElement;
		}
	}
}

export {};
