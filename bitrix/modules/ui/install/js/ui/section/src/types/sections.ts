export type SectionParams = {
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

export type RowParams = {
	content?: HTMLElement;
	separator?: 'top' | 'bottom';
	className?: string;
	isHidden?: boolean;
};

export type SeparatorRowParams = {
	className?: string;
	isHidden?: boolean;
};
