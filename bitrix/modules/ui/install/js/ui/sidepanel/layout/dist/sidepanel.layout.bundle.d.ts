/* eslint-disable */
declare global {
	namespace BX.UI.SidePanel {
		type LayoutDesignOptions = {
			margin?: boolean | string | null;
			section?: boolean | null;
			alignButtonsLeft?: boolean | null;
			airButtons?: boolean | null;
			header?: boolean | null;
		};

		type LayoutMenuOptions = BX.UI.SidePanel.MenuOptions & {
			contentAttribute?: string | null;
		};

		type LayoutContent = string | Element;

		type LayoutButtonsContext = UiContext & {
			cancelButton: BX.UI.CancelButton;
			closeButton: BX.UI.CloseButton;
		};

		type LayoutOptions = {
			extensions?: Array<string> | null;
			title?: string | null;
			hint?: string | null;
			toolbar?: ((ui: UiContext) => Array<ButtonItem | object>) | null;
			content?: (() => LayoutContent | Thenable<LayoutContent>) | null;
			buttons?: ((defaults: LayoutButtonsContext) => Array<ButtonItem | object>) | null;
			design?: LayoutDesignOptions | null;
			menu?: LayoutMenuOptions | null;
			fallback?: ((error: unknown) => LayoutOptions | null | undefined) | null;
		};

		class Layout {
			static createContent(options?: LayoutOptions): Promise<HTMLElement>;
			static createLayout(options?: LayoutOptions): Promise<Layout>;
			constructor(options?: LayoutOptions);
			getContainer(): HTMLElement;
			getMenu(): BX.UI.SidePanel.Menu | undefined;
			getFooterContainer(): HTMLElement;
			isFooterVisible(): boolean;
			setFooterVisible(visible: boolean): void;
			setButtons(buttons: LayoutOptions['buttons']): void;
			render(content?: LayoutContent, promised?: boolean): HTMLElement | PromiseLike<HTMLElement>;
			afterRender(): void;
		}
	}
}

type UiContext = Record<string, unknown> & ButtonPresets & {
	AirButtonStyle: typeof BX.UI.AirButtonStyle;
	ButtonColor: typeof BX.UI.ButtonColor;
	ButtonIcon: typeof BX.UI.ButtonIcon;
	ButtonSize: typeof BX.UI.ButtonSize;
	ButtonState: typeof BX.UI.ButtonState;
};

type ButtonPresets = {
	Button: typeof BX.UI.Button;
	AddButton: typeof BX.UI.AddButton;
	ApplyButton: typeof BX.UI.ApplyButton;
	CreateButton: typeof BX.UI.CreateButton;
	SaveButton: typeof BX.UI.SaveButton;
	SendButton: typeof BX.UI.SendButton;
	SettingsButton: typeof BX.UI.SettingsButton;
	CancelButton: typeof BX.UI.CancelButton;
	CloseButton: typeof BX.UI.CloseButton;
};

type ButtonItem = BX.UI.BaseButton | HTMLElement;

type Thenable<T> = {
	then(onFulfilled: (value: T) => unknown, onRejected?: (reason: unknown) => unknown): unknown;
};

export {};
