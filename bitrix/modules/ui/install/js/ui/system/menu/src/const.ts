export const MenuItemDesign = Object.freeze({
	Default: 'default',
	Accent1: 'accent-1',
	Accent2: 'accent-2',
	Alert: 'alert',
	Copilot: 'copilot',
	Disabled: 'disabled',
	BitrixGPT: 'bitrix-gpt',
});

export type MenuItemDesign = typeof MenuItemDesign[keyof typeof MenuItemDesign];

export const MenuSectionDesign = Object.freeze({
	Default: 'default',
	Accent: 'accent',
});

export type MenuSectionDesign = typeof MenuSectionDesign[keyof typeof MenuSectionDesign];

export const MenuRichHeaderDesign = Object.freeze({
	Default: 'default',
	Copilot: 'copilot',
});

export type MenuRichHeaderDesign = typeof MenuRichHeaderDesign[keyof typeof MenuRichHeaderDesign];
