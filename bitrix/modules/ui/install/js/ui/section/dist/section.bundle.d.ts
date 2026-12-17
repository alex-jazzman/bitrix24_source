/* eslint-disable */
declare global {
	namespace BX.UI {
		type RowParams = {
			content?: HTMLElement;
			separator?: 'top' | 'bottom';
			className?: string;
			isHidden?: boolean;
		};

		type SectionParams = {
			title?: string;
			titleIconClasses?: string;
			iconArrowDown?: string;
			iconArrowTop?: string;
			iconArrowRight?: string;
			bodyActive?: string;
			isOpen?: boolean;
			canCollapse?: boolean;
			id?: string;
			isEnable?: boolean;
			bannerCode?: string;
			singleLink?: {
				href?: string;
				isSidePanel?: boolean;
			} | null;
		};

		type SeparatorRowParams = {
			className?: string;
			isHidden?: boolean;
		};

		class Row {
			constructor(params: RowParams);
			render(): HTMLElement;
			append(content: HTMLElement): void;
			renderTo(targetNode: HTMLElement): HTMLElement;
			hide(): void;
			show(): void;
			isHidden(): boolean;
			toggle(): void;
		}

		class Section {
			title: string;
			id: string;
			content?: HTMLElement;
			isOpen: boolean;
			canCollapse: boolean;
			className: {
				titleIcon: string;
				arrowTop: string;
				arrowDown: string;
				arrowRight: string;
				bodyActive: string;
			};
			rowsWrapper?: HTMLElement | null;
			sectionWrapper?: HTMLElement;
			isEnable: boolean;
			bannerCode: string | null;
			singleLink: {
				href: string;
				isSidePanel: boolean;
			};
			constructor(params: SectionParams);
			render(): HTMLElement;
			getId(): string;
			toggle(open?: boolean | null, withAnimation?: boolean): void;
			getContent(): HTMLElement;
			addRows(rows: Array<Row | SeparatorRow>): void;
			addRow(row: Row | SeparatorRow): void;
			append(content: HTMLElement): void;
			prepend(content: HTMLElement): void;
			renderTo(targetNode: HTMLElement): HTMLElement;
			getBannerCode(): string | null;
			showBanner(): void;
			renderLockElement(): HTMLElement;
		}

		class SeparatorRow {
			constructor(params?: SeparatorRowParams | null);
			render(): HTMLElement;
			append(content: HTMLElement): void;
			renderTo(targetNode: HTMLElement): HTMLElement;
			hide(): void;
			show(): void;
			isHidden(): boolean;
			toggle(): void;
		}

		class HelpMessage {
			/**
			 * @param message A string is inserted as HTML: the caller escapes user text.
			 */
			constructor(id: string, node: HTMLElement, message: string | HTMLElement);
			getPopup(): BX.Main.Popup;
			show(): void;
		}
	}
}

export {};
