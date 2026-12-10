/* eslint-disable */
declare global {
	namespace BX.UI.Vue3.Components {
		type AvatarType = 'round' | 'round-guest' | 'round-extranet' | 'round-accent' | 'hexagon' | 'hexagon-guest' | 'hexagon-extranet' | 'hexagon-accent' | 'square' | 'square-guest' | 'square-extranet' | 'square-accent';

		const Avatar: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			options: {
				type: BX.Vue3.PropType<BX.UI.AvatarOptions>;
				required: false;
				default: () => BX.UI.AvatarOptions;
			};
			type: {
				type: BX.Vue3.PropType<AvatarType>;
				required: false;
				default: string;
				validator(val: string): boolean;
			};
		}>, AvatarState, {}, {
			containerStyle(): Record<string, string>;
		}, {
			updateAvatar(): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			options: {
				type: BX.Vue3.PropType<BX.UI.AvatarOptions>;
				required: false;
				default: () => BX.UI.AvatarOptions;
			};
			type: {
				type: BX.Vue3.PropType<AvatarType>;
				required: false;
				default: string;
				validator(val: string): boolean;
			};
		}>> & Readonly<{}>, {
			options: BX.UI.AvatarOptions;
			type: AvatarType;
		}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}
}

type AvatarState = {
	instance: BX.UI.AvatarBase;
	rendered: RenderedAvatar;
};

type RenderedAvatar = {
	type: BX.UI.Vue3.Components.AvatarType;
	options: BX.UI.AvatarOptions;
};

export {};
