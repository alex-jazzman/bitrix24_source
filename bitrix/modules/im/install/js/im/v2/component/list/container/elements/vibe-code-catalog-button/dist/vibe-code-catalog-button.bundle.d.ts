/* eslint-disable */
type State = {
	isActive: boolean;
	isListActive: boolean;
	counter: number;
	catalogWindow: BX.Messenger.v2.Lib.VibecodeCatalogWindow | null;
};

declare namespace BX.Messenger.v2.Component.List {
	/**
	 * The class and the events attribute of the button are the catalog icon markers of the contract
	 * with vibecodeconnector.im-button-binder and must match CatalogIconMarker.
	 *
	 * @see im/install/js/im/v2/lib/vibecode-catalog/src/vibecode-catalog.ts
	 */
	const VibeCodeCatalogButton: BX.Vue3.DefineComponent<{}, {}, State, {
		ICON_NAME: () => "o-vibecode-catalog";
		layoutName(): BX.Messenger.v2.Const.LayoutType;
		shouldShow(): boolean;
		isAvailable(): boolean;
		shouldShowCounter(): boolean;
		isCounterValueOverflowed(): boolean;
		formattedCounterValue(): string;
	}, {
		onClick(): void;
		loc(phraseCode: string): string;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {
		BIcon: typeof BX.UI.IconSet.BIcon;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
}
