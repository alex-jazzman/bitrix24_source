export type TypographyAlign = 'left' | 'center' | 'right' | 'justify';
export type TypographyTransform = 'uppercase' | 'lowercase' | 'capitalize';
export type TypographyWrap = 'truncate' | 'break-words' | 'break-all';
export type TypographyClassName = string | string[] | Record<string, boolean>;

export type HeadlineSize = 'xl' | 'lg' | 'md' | 'sm' | 'xs';
export type DisplayTitleSize = HeadlineSize;
export type TextSize = '2xl' | 'xl' | 'lg' | 'md' | 'sm' | 'xs' | '2xs' | '3xs' | '4xs';

type TypographyOptions = {
	accent?: boolean | null,
	align?: TypographyAlign | null,
	transform?: TypographyTransform | null,
	wrap?: TypographyWrap | null,
	tag?: string | null,
	className?: TypographyClassName | null,
};

export type DisplayTitleOptions = TypographyOptions & {
	size?: HeadlineSize | null,
};

export type TextOptions = TypographyOptions & {
	size?: TextSize | null,
};
