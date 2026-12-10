/* eslint-disable */
declare global {
	namespace BX.UI.System.Chip {
		type ChipClickHandler = (event: MouseEvent | KeyboardEvent) => void;

		type ChipClearHandler = (event: MouseEvent) => void;

		type ChipOptions = {
			size?: string;
			design?: string;
			icon?: string;
			iconColor?: string;
			iconBackground?: string;
			image?: ChipImage;
			images?: ChipImage[];
			text?: string | number | null;
			rounded?: boolean;
			collapsed?: boolean;
			withClear?: boolean;
			dropdown?: boolean;
			dropdownActive?: boolean;
			lock?: boolean;
			compact?: boolean;
			trimmable?: boolean;
			onClick?: ChipClickHandler | null;
			onClear?: ChipClearHandler | null;
		};

		type ChipImage = {
			src: string;
			alt?: string;
		};

		type ChipProps = {
			size?: string;
			design?: string;
			icon?: string | null;
			iconColor?: string | null;
			iconBackground?: string | null;
			image?: ChipImage | null;
			images?: ChipImage[];
			text?: string | null;
			rounded?: boolean;
			collapsed?: boolean;
			withClear?: boolean;
			dropdown?: boolean;
			lock?: boolean;
			compact?: boolean;
			trimmable?: boolean;
		};

		class Chip {
			constructor(options?: ChipOptions);
			static getByNode(node: HTMLElement): Chip | null;
			render(): HTMLElement;
			getWrapper(): HTMLElement | null;
			setSize(size: string): void;
			getSize(): string;
			setDesign(design: string): void;
			getDesign(): string;
			setIcon(icon: string | null): void;
			getIcon(): string | null;
			setIconColor(color: string | null): void;
			getIconColor(): string | null;
			setIconBackground(background: string | null): void;
			getIconBackground(): string | null;
			setImage(image: ChipImage | null): void;
			getImage(): ChipImage | null;
			setImages(images: ChipImage[]): void;
			getImages(): ChipImage[];
			setText(text: string | number | null | undefined): void;
			getText(): string;
			setRounded(rounded: boolean): void;
			isRounded(): boolean;
			setCollapsed(collapsed: boolean): void;
			isCollapsed(): boolean;
			setWithClear(withClear: boolean): void;
			isWithClear(): boolean;
			setDropdown(dropdown: boolean): void;
			isDropdown(): boolean;
			setDropdownActive(active: boolean): void;
			isDropdownActive(): boolean;
			setLock(lock: boolean): void;
			isLock(): boolean;
			setCompact(compact?: boolean): void;
			isCompact(): boolean;
			setTrimmable(trimmable: boolean): void;
			isTrimmable(): boolean;
			setOnClick(callback: ChipClickHandler | null): void;
			setOnClear(callback: ChipClearHandler | null): void;
			destroy(): void;
		}

		const ChipDesign: Readonly<{
			Filled: "filled";
			FilledSuccess: "filled-success";
			FilledAlert: "filled-alert";
			FilledWarning: "filled-warning";
			FilledNoAccent: "filled-no-accent";
			FilledInverted: "filled-inverted";
			FilledSuccessInverted: "filled-success-inverted";
			FilledAlertInverted: "filled-alert-inverted";
			FilledWarningInverted: "filled-warning-inverted";
			FilledNoAccentInverted: "filled-no-accent-inverted";
			FilledBitrixGpt: "filled-bitrix-gpt";
			Tinted: "tinted";
			TintedSuccess: "tinted-success";
			TintedAlert: "tinted-alert";
			TintedWarning: "tinted-warning";
			TintedNoAccent: "tinted-no-accent";
			TintedBitrixGpt: "tinted-bitrix-gpt";
			OutlineAccent: "outline-accent";
			OutlineAccent2: "outline-accent-2";
			OutlineSuccess: "outline-success";
			OutlineAlert: "outline-alert";
			OutlineWarning: "outline-warning";
			Outline: "outline";
			OutlineNoAccent: "outline-no-accent";
			OutlineCopilot: "outline-copilot";
			OutlineBitrixGpt: "outline-bitrix-gpt";
			ShadowNoAccent: "shadow-no-accent";
			Shadow: "shadow";
			ShadowAccent: "shadow-accent";
			ShadowDisabled: "shadow-disabled";
			ShadowOutlineAccent2: "shadow-outline-accent-2";
			ShadowOutline: "shadow-outline";
			Disabled: "disabled";
		}>;

		const ChipSize: Readonly<{
			Lg: "l";
			Md: "m";
			Sm: "s";
			Xs: "xs";
		}>;
	}
}

export {};
