/* eslint-disable */
declare global {
	namespace BX.UI.SidePanel {
		type ItemOptions = {
			label?: string;
			active?: boolean | null;
			notice?: boolean | null;
			onclick?: ((this: Item) => void) | null;
			id?: string | null;
			items?: Array<ItemOptions> | null;
			actions?: Array<ItemActionOptions>;
			moduleId?: string | null;
		};

		type ItemActionOptions = {
			id: number | string;
			label: string;
			onclick: (item: Item) => void;
		};

		type MenuOptions = {
			items?: Array<ItemOptions>;
		};

		class Item extends BX.Event.EventEmitter {
			actionsMenu: BX.Main.Menu | null;
			constructor(options: ItemOptions);
			setLabel(label?: string): Item;
			setId(id: string | null | undefined): Item;
			setActive(mode?: boolean | null): Item;
			setNotice(mode?: boolean | null): Item;
			setClickHandler(handler: ItemOptions['onclick']): Item;
			setModuleId(moduleId: string | null | undefined): Item;
			setActions(actions?: Array<ItemActionOptions>): Item;
			setItems(items?: Array<ItemOptions> | null): Item;
			getCollection(): Collection;
			getLabel(): string;
			getId(): string | null | undefined;
			getModuleId(): string | null | undefined;
			getClickHandler(): ItemOptions['onclick'];
			isActive(): boolean;
			hasNotice(): boolean;
			hasActions(): boolean;
			change(options: ItemOptions): void;
			remove(): void;
			render(): HTMLElement;
		}

		class Menu extends Collection {
			constructor(options?: MenuOptions);
			render(): HTMLElement;
			renderTo(target: HTMLElement): HTMLElement;
		}
	}
}

type CollectionOptions = {
	items?: Array<BX.UI.SidePanel.ItemOptions>;
};

declare class Collection extends BX.Event.EventEmitter {
	constructor(options?: CollectionOptions);
	setActiveFirstItem(): void;
	getActiveItem(): BX.UI.SidePanel.Item | undefined;
	syncActive(excludeItem?: BX.UI.SidePanel.Item): Collection;
	add(itemOptions: BX.UI.SidePanel.ItemOptions): BX.UI.SidePanel.Item;
	get(id: number | string): BX.UI.SidePanel.Item | undefined;
	change(id: number | string, options: BX.UI.SidePanel.ItemOptions): BX.UI.SidePanel.Item | null;
	remove(id: number | string): void;
	setItems(items?: Array<BX.UI.SidePanel.ItemOptions>): Collection;
	list(): Array<BX.UI.SidePanel.Item>;
	isEmpty(): boolean;
	hasActive(recursively?: boolean): boolean;
	render(): HTMLElement;
}

export {};
