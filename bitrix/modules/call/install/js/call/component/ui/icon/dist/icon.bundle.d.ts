/* eslint-disable */
type CallIconName = typeof BX.Call.Component.Ui.CallIconList extends Set<infer T> ? T : never;

type CallIconColor = typeof BX.Call.Component.Ui.CallIconColors extends Set<infer T> ? T : never;

type CallIconSize = typeof BX.Call.Component.Ui.CallIconSizes extends Set<infer T> ? T : never;

declare namespace BX.Call.Component.Ui {
	const CallIcon: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		icon: {
			type: StringConstructor;
			required: true;
			validator: (value: string) => boolean;
		};
		color: {
			type: StringConstructor;
			default: string;
			validator: (value: string) => boolean;
		};
		size: {
			type: NumberConstructor;
			default: number;
			validator: (value: number) => boolean;
		};
	}>, {}, {}, {
		additionalClasses(): string[];
		additionalStyles(): Record<string, string>;
	}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		icon: {
			type: StringConstructor;
			required: true;
			validator: (value: string) => boolean;
		};
		color: {
			type: StringConstructor;
			default: string;
			validator: (value: string) => boolean;
		};
		size: {
			type: NumberConstructor;
			default: number;
			validator: (value: number) => boolean;
		};
	}>> & Readonly<{}>, {
		color: string;
		size: number;
	}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	const CallIconLevel: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		icon: {
			type: StringConstructor;
			required: true;
			validator: (value: string) => boolean;
		};
		color: {
			type: StringConstructor;
			default: string;
			validator: (value: string) => boolean;
		};
		size: {
			type: NumberConstructor;
			default: number;
			validator: (value: number) => boolean;
		};
		animated: {
			type: BooleanConstructor;
			default: boolean;
		};
		fillColor: {
			type: StringConstructor;
			default: string;
			validator: (value: string) => boolean;
		};
		level: {
			type: NumberConstructor;
			default: number;
		};
	}>, {}, {}, {
		clampedLevel(): number;
		fillStyle(): Record<string, string>;
	}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		icon: {
			type: StringConstructor;
			required: true;
			validator: (value: string) => boolean;
		};
		color: {
			type: StringConstructor;
			default: string;
			validator: (value: string) => boolean;
		};
		size: {
			type: NumberConstructor;
			default: number;
			validator: (value: number) => boolean;
		};
		animated: {
			type: BooleanConstructor;
			default: boolean;
		};
		fillColor: {
			type: StringConstructor;
			default: string;
			validator: (value: string) => boolean;
		};
		level: {
			type: NumberConstructor;
			default: number;
		};
	}>> & Readonly<{}>, {
		color: string;
		size: number;
		animated: boolean;
		fillColor: string;
		level: number;
	}, {}, {
		CallIcon: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			icon: {
				type: StringConstructor;
				required: true;
				validator: (value: string) => boolean;
			};
			color: {
				type: StringConstructor;
				default: string;
				validator: (value: string) => boolean;
			};
			size: {
				type: NumberConstructor;
				default: number;
				validator: (value: number) => boolean;
			};
		}>, {}, {}, {
			additionalClasses(): string[];
			additionalStyles(): Record<string, string>;
		}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			icon: {
				type: StringConstructor;
				required: true;
				validator: (value: string) => boolean;
			};
			color: {
				type: StringConstructor;
				default: string;
				validator: (value: string) => boolean;
			};
			size: {
				type: NumberConstructor;
				default: number;
				validator: (value: number) => boolean;
			};
		}>> & Readonly<{}>, {
			color: string;
			size: number;
		}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	function ensureCallIconSprite(): void;

	const CallIconList: Set<"alert-accent" | "apps" | "bulleted-list" | "chats" | "check" | "chevron-down" | "chevron-left" | "chevron-right" | "chevron-up" | "clock" | "cloud" | "collapse" | "copilot" | "copilot-solid" | "create-chat" | "cross" | "crown-solid" | "document" | "earth-with-stop" | "expand" | "feedback" | "flag" | "group" | "hangup" | "image" | "like" | "lock" | "magic-wand" | "microphone" | "microphone-off" | "minus" | "more" | "none" | "pause" | "person" | "person-delegate" | "person-speak" | "persons" | "pin" | "play" | "plus" | "record" | "record-solid" | "rocket" | "screen-phone" | "screen-share" | "screen-share-off" | "screen-share-pause" | "setting" | "shield-checked" | "sound-off" | "sound-on" | "stop" | "stop-hand" | "stop-hand-solid" | "text" | "trashcan" | "unpin" | "video" | "video-off">;

	const CallIconColors: Set<"black" | "gray" | "green" | "purple" | "red" | "white" | "yellow">;

	const CallIconSizes: Set<12 | 14 | 16 | 18 | 20 | 22 | 24 | 26 | 28 | 30 | 32 | 40 | 48>;
}
