/* eslint-disable */
type ReadAllButtonData = {
	isMenuOpened: boolean;
	readAllMenu: BX.Messenger.v2.Lib.ReadAllMenu | null;
};

declare namespace BX.Messenger.v2.Component.List {
	const ReadAllButton: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		folderId: {
			type: BX.Vue3.PropType<number | null>;
			default: null;
		};
	}>, {}, ReadAllButtonData, {
		folder(): BX.Messenger.v2.Model.ImModelFolder | null;
		iconName: () => string;
		isAvailable(): boolean;
	}, {
		handleClick(event: MouseEvent): void;
		handleMenuClose(): void;
		loc(phraseCode: string): string;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		folderId: {
			type: BX.Vue3.PropType<number | null>;
			default: null;
		};
	}>> & Readonly<{}>, {
		folderId: number | null;
	}, {}, {
		BIcon: typeof BX.UI.IconSet.BIcon;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
}
