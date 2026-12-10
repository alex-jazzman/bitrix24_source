/* eslint-disable */
declare global {
	namespace BX.UI {
		type CounterItemOptions = {
			id?: string | null;
			panel?: CounterPanel | null;
			title?: string | number | OrderedOption<string | number> | null;
			parentId?: string | null;
			parent?: boolean | null;
			collapsedIcon?: string | null;
			collapsed?: boolean;
			locked?: boolean;
			dataAttributes?: Record<string, string>;
			color?: string | null;
			value?: number | OrderedOption<number> | null;
			isActive?: boolean;
			separator?: boolean;
			items?: (string | null)[];
			type?: string | null;
			eventsForActive?: ItemEvents;
			eventsForUnActive?: ItemEvents;
			hideValue?: boolean;
			isRestricted?: boolean;
			useAirDesign?: boolean;
		};

		type CounterPanelOptions = {
			target?: HTMLElement | null;
			items?: (CounterItem | CounterItemOptions)[];
			multiselect?: boolean;
			title?: string | null;
		};

		class CounterPanel {
			target: HTMLElement | null;
			items: (CounterItem | CounterItemOptions)[];
			multiselect: boolean | null;
			title: string | null;
			container: HTMLElement | null;
			keys: (string | null | undefined)[];
			hasParent: string[];
			collapsedState: boolean;
			moreButton: HTMLElement | null;
			moreCounter: BX.UI.Counter | null;
			boundParents: WeakSet<CounterItem>;
			activeMenu: BX.UI.System.Menu | null;
			activeClickElement: HTMLElement | null;
			static getInstanceByNode(node: HTMLElement): CounterPanel | null;
			constructor(options: CounterPanelOptions);
			isMultiselect(): boolean | null;
			getItems(): (CounterItem | CounterItemOptions)[];
			getItemById(param: string | null | undefined): CounterItem | undefined;
			init(): void;
			setItems(items: (CounterItem | CounterItemOptions)[]): void;
			isCollapsed(): boolean;
			collapse(): void;
			expand(): void;
			hasAirDesign(): boolean;
		}

		class CounterItem {
			id: string | null;
			separator: boolean;
			items: (string | null)[];
			popupMenu: null;
			isActive: boolean;
			isRestricted: boolean;
			panel: CounterPanel | null;
			title: string | number | null;
			value: number | null;
			titleOrder: number | null;
			valueOrder: number | null;
			color: string | null;
			parent: boolean | null;
			parentId: string | null;
			locked: boolean;
			type: string | null;
			eventsForActive: ItemEvents;
			eventsForUnActive: ItemEvents;
			hideValue: boolean;
			layout: ItemLayout;
			counter: BX.UI.Counter | null;
			constructor(args: CounterItemOptions & {
				panel: CounterPanel;
			});
			getItems(): (string | null)[];
			getId(): string | null;
			hasParentId(): string | null;
			hasCollapsedIcon(): boolean;
			getCollapsedIcon(): string | null;
			updateValue(param: number): void;
			updateValueAnimate(param: number): void;
			updateColor(param: string): void;
			activate(isEmitEvent?: boolean): void;
			deactivate(isEmitEvent?: boolean): void;
			collapse(): void;
			expand(): void;
			getSeparator(): boolean;
			getCounterOptions(): ItemCounterOptions;
			getCounterContainer(): HTMLElement | null;
			setEvents(container?: HTMLElement): void;
			isLocked(): boolean;
			lock(): void;
			unLock(): void;
			isInteractive(): boolean;
			getArrowDropdown(): HTMLElement;
			getContainer(): HTMLElement;
			setDataAttributes(attributes: Record<string, string>): void;
		}

		const CounterItemCollapsedIcon: Readonly<{
			CHAT_CHECK: "chat-check";
		}>;
	}
}

type ItemEvents = Record<string, () => void>;

type ItemLayout = {
	container: HTMLElement | null;
	value: HTMLElement | null;
	title: HTMLElement | null;
	cross: HTMLElement | null;
	dropdownArrow: HTMLElement | null;
};

type OrderedOption<T> = {
	value?: T;
	order?: number;
};

type ItemCounterOptions = Omit<BX.UI.CounterOptions, 'value'> & {
	value: number | null;
};

export {};
