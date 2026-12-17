/* eslint-disable */
declare namespace BX.Messenger.v2.Component.Elements {
	const BitrixGptAgentPromo: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		/** @type HTMLElement */
		bindElement: {
			type: BX.Vue3.PropType<HTMLElement>;
			required: true;
		};
	}>, {}, {
		isClosing: boolean;
	}, {
		POPUP_ID: () => "im-bitrix-gpt-agent-promo";
		popupConfig(): BX.Main.PopupOptions;
		title(): string;
	}, {
		onMessengerClose(): void;
		onBindElementClick(): void;
		onClose(): void;
		loc(phraseCode: string, replacements?: Record<string, string>): string;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "close"[], "close", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		/** @type HTMLElement */
		bindElement: {
			type: BX.Vue3.PropType<HTMLElement>;
			required: true;
		};
	}>> & Readonly<{
		onClose?: ((...args: any[]) => any) | undefined;
	}>, {}, {}, {
		MessengerPopup: typeof BX.Messenger.v2.Component.Elements.MessengerPopup;
		HeadlineSm: typeof BX.UI.System.Typography.Vue.HeadlineSm;
		TextMd: typeof BX.UI.System.Typography.Vue.TextMd;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
}
