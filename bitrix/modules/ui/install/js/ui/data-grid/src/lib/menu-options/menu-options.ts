export type GridMenuItem = {
	id: string,
	title: string,
	icon?: string,
	design?: string,
	isSelected?: boolean,
	sectionCode?: string,
	/** A count at the end of the item, as ui.cnt draws it. */
	counter?: { value: number, useAirDesign?: boolean, style?: string, maxValue?: number },
	/** A picture at the end of the item, after its count. */
	svg?: SVGElement,
	onClick: () => void,
};

/** A section without a title is a rule between groups of items. */
export type GridMenuSection = {
	code: string,
	title?: string,
};

export type GridMenuOptions = {
	bindElement: HTMLElement,
	items: GridMenuItem[],
	sections?: GridMenuSection[],
	closeOnItemClick?: boolean,
	maxHeight?: number,
};

export type ButtonRef = {
	button: {
		getContainer(): HTMLElement,
	},
};

export function getButtonNode(ref: unknown): HTMLElement
{
	return (ref as ButtonRef).button.getContainer();
}
