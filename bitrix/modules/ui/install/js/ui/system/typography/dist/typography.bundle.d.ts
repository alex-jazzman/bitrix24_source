/* eslint-disable */
declare global {
	namespace BX.UI.System.Typography {
		type DisplayTitleOptions = TypographyOptions & {
			size?: HeadlineSize | null;
		};

		type TypographyAlign = 'left' | 'center' | 'right' | 'justify';

		type TypographyTransform = 'uppercase' | 'lowercase' | 'capitalize';

		type TypographyWrap = 'truncate' | 'break-words' | 'break-all';

		type TypographyClassName = string | string[] | Record<string, boolean>;

		type HeadlineSize = 'xl' | 'lg' | 'md' | 'sm' | 'xs';

		type TextOptions = TypographyOptions & {
			size?: TextSize | null;
		};

		type TextSize = '2xl' | 'xl' | 'lg' | 'md' | 'sm' | 'xs' | '2xs' | '3xs' | '4xs';

		type DisplayTitleSize = HeadlineSize;

		class Headline {
			static render(text: string, options?: DisplayTitleOptions): HTMLElement;
		}

		class Text {
			static render(text: string, options?: TextOptions): HTMLElement;
		}
	}
}

type TypographyOptions = {
	accent?: boolean | null;
	align?: BX.UI.System.Typography.TypographyAlign | null;
	transform?: BX.UI.System.Typography.TypographyTransform | null;
	wrap?: BX.UI.System.Typography.TypographyWrap | null;
	tag?: string | null;
	className?: BX.UI.System.Typography.TypographyClassName | null;
};

export {};
