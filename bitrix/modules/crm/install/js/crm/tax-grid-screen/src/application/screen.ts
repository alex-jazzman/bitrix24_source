import { Dom, Event, Loc, Reflection, Tag, Text } from 'main.core';
import 'ui.design-tokens';
import 'ui.design-tokens.air';
import { AirButtonStyle, Button, ButtonSize, CancelButton, type ButtonOptions } from 'ui.buttons';
import { Checkbox } from 'ui.system.checkbox';
import { Dialog } from 'ui.system.dialog';
import 'ui.notification';
import { Settings } from '../feature/settings/settings';
import './tax-grid-screen.css';

type ScreenOptions = {
	gridId: string,
	isVatMode: boolean,
	productRowTaxUniform: boolean,
};

type FormSlider = {
	getData(): { get(key: string): unknown },
};

type FormSliderEvent = { getSlider(): FormSlider | null };
type TopEventEmitter = {
	subscribe(eventName: string, listener: (event: FormSliderEvent) => void, options: { compatMode: true }): void,
	unsubscribe(eventName: string, listener: (event: FormSliderEvent) => void): void,
};

const SLIDER_SAVE_STATUS_KEY = 'crmTaxGridSaved';
const FORM_CLOSE_EVENT = 'SidePanel.Slider:onCloseComplete';

export class TaxGridScreen
{
	static #instance: TaxGridScreen | null = null;
	#options: ScreenOptions;
	#checkbox: Checkbox | null = null;
	#topEventEmitter: TopEventEmitter | null = null;
	#destroyed: boolean = false;
	#modeChangePending: boolean = false;

	private constructor(options: ScreenOptions)
	{
		this.#options = options;
		this.#renderSettings();
		this.#bindFormClose();
		Event.bind(window, 'unload', this.#destroy);
	}

	static create(options: ScreenOptions): TaxGridScreen
	{
		TaxGridScreen.#instance?.destroy();
		TaxGridScreen.#instance = new TaxGridScreen(options);

		return TaxGridScreen.#instance;
	}

	static setMode(mode: 'vat' | 'document'): void
	{
		const instance = TaxGridScreen.#instance;
		if (instance && (mode === 'vat' || mode === 'document'))
		{
			void instance.#setMode(mode);
		}
	}

	static confirmDocumentDelete(title: string, message: string, path: string): void
	{
		const instance = TaxGridScreen.#instance;
		if (instance)
		{
			instance.#confirmDocumentDelete(title, message, path);
		}
	}

	destroy(): void
	{
		this.#destroyed = true;
		this.#topEventEmitter?.unsubscribe(FORM_CLOSE_EVENT, this.#handleFormClose);
		this.#topEventEmitter = null;
		Event.unbind(window, 'unload', this.#destroy);
		if (TaxGridScreen.#instance === this)
		{
			TaxGridScreen.#instance = null;
		}
	}

	#destroy = (): void => {
		this.destroy();
	};

	#renderSettings(): void
	{
		const settings = document.getElementById('crm-tax-grid-settings');
		if (!settings || !this.#options.isVatMode)
		{
			return;
		}
		this.#renderUniform(settings);
	}

	#renderUniform(settings: HTMLElement): void
	{
		const checkbox = new Checkbox({
			checked: this.#options.productRowTaxUniform,
			onChange: ({ checked }: { checked: boolean }) => this.#saveUniform(checked),
		});
		this.#checkbox = checkbox;
		const wrapper = Tag.render`<div class="crm-tax-grid-uniform"></div>`;
		const label = Tag.render`
			<span class="crm-tax-grid-uniform__label">
				${Text.encode(Loc.getMessage('CRM_TAX_GRID_UNIFORM_TITLE') ?? '')}
			</span>
		`;
		const hint = Tag.render`
			<p class="crm-tax-grid-uniform__hint">
				${Text.encode(Loc.getMessage('CRM_TAX_GRID_UNIFORM_HINT') ?? '')}
			</p>
		`;
		const checkboxLabel = checkbox.render();
		Dom.append(label, checkboxLabel);
		Dom.append(checkboxLabel, wrapper);
		Dom.append(hint, wrapper);
		Dom.append(wrapper, settings);
	}

	async #saveUniform(value: boolean): Promise<void>
	{
		this.#checkbox?.setDisabled(true);
		try
		{
			await Settings.saveUniform(value, () => this.#checkbox?.setChecked(!value));
		}
		catch
		{
			this.#notifyError();
		}
		finally
		{
			this.#checkbox?.setDisabled(false);
		}
	}

	async #setMode(mode: 'vat' | 'document'): Promise<void>
	{
		if (this.#modeChangePending || (mode === 'vat') === this.#options.isVatMode)
		{
			return;
		}
		this.#modeChangePending = true;
		try
		{
			await Settings.saveMode(mode);
			window.location.reload();
		}
		catch
		{
			this.#modeChangePending = false;
			this.#notifyError();
		}
	}

	#confirmDocumentDelete(title: string, message: string, path: string): void
	{
		const dialog = new Dialog({
			title,
			content: Tag.render`<div>${Text.encode(message)}</div>`,
			hasOverlay: true,
			hasCloseButton: true,
			closeByEsc: true,
			closeByClickOutside: true,
			centerButtons: [
				new Button({
					text: Loc.getMessage('CRM_TAX_GRID_DELETE'),
					size: ButtonSize.LARGE,
					style: AirButtonStyle.FILLED,
					useAirDesign: true,
					onclick: () => {
						dialog.hide();
						window.location.href = path;

						return {};
					},
				} as unknown as ButtonOptions),
				new CancelButton({
					text: Loc.getMessage('CRM_TAX_GRID_CANCEL'),
					size: ButtonSize.LARGE,
					style: AirButtonStyle.OUTLINE,
					useAirDesign: true,
					onclick: () => {
						dialog.hide();

						return {};
					},
				} as unknown as ButtonOptions),
			],
		});
		dialog.show();
	}

	#bindFormClose(): void
	{
		this.#topEventEmitter = Reflection.getClass('top.BX.Event.EventEmitter') as unknown as TopEventEmitter | null;
		this.#topEventEmitter?.subscribe(FORM_CLOSE_EVENT, this.#handleFormClose, { compatMode: true });
	}

	#handleFormClose = (event: FormSliderEvent): void => {
		const slider = event.getSlider();
		if (
			this.#destroyed
			|| !slider
			|| slider.getData().get(SLIDER_SAVE_STATUS_KEY) !== true
		)
		{
			return;
		}

		this.#reloadGrid();
	};

	#reloadGrid(): void
	{
		if (this.#options.isVatMode)
		{
			BX.Main.gridManager.getInstanceById(this.#options.gridId)?.reload();

			return;
		}

		const legacyGrid = (window as unknown as Record<string, { Reload(): void } | undefined>)[
			`bxGrid_${this.#options.gridId}`
		];
		legacyGrid?.Reload();
	}

	#notifyError(): void
	{
		BX.UI.Notification.Center.notify({
			content: Loc.getMessage('CRM_TAX_GRID_ERROR'),
			autoHide: true,
			autoHideDelay: 3000,
		});
	}
}
