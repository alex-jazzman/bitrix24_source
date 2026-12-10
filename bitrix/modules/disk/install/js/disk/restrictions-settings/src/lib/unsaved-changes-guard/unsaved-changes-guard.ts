import { type BaseEvent, EventEmitter } from 'main.core.events';
import { SidePanel, type Slider, type SliderEvent } from 'main.sidepanel';
import { AirButtonStyle, Button, ButtonIcon } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import { Text } from 'ui.system.typography';

const SLIDER_CLOSE_EVENT = 'SidePanel.Slider:onClose';

export type UnsavedChangesTexts = {
	title: string,
	message: string,
	confirm: string,
	cancel: string,
};

export type UnsavedChangesGuardOptions = {
	hasUnsavedChanges: () => boolean,
	texts: UnsavedChangesTexts,
};

/**
 * Holds the slider of the page while it carries unsaved changes: the first attempt to close it -
 * by the cross, by Esc, by a click outside - is refused and answered with a question, and only
 * the answer of the administrator lets the slider through.
 *
 * The guard knows nothing of what is being edited: it asks the page whether anything is unsaved
 * and shows the texts the page gave it.
 */
export class UnsavedChangesGuard
{
	#hasUnsavedChanges: () => boolean;
	#texts: UnsavedChangesTexts;
	#isConfirmed: boolean = false;
	#dialog: Dialog | null = null;

	constructor(options: UnsavedChangesGuardOptions)
	{
		this.#hasUnsavedChanges = options.hasUnsavedChanges;
		this.#texts = options.texts;

		EventEmitter.subscribe(SLIDER_CLOSE_EVENT, this.#handleSliderClose);
	}

	destroy(): void
	{
		EventEmitter.unsubscribe(SLIDER_CLOSE_EVENT, this.#handleSliderClose);
		this.#dialog?.hide();
		this.#dialog = null;
	}

	/**
	 * A portal holds several sliders at once and the page can be opened by its own address at all,
	 * so the guard answers only for the slider this very page lives in.
	 */
	#handleSliderClose = (event: BaseEvent<SliderEvent[]>): void => {
		const [sliderEvent] = event.getData() ?? [];
		if (this.#getOwnSlider() !== sliderEvent?.getSlider())
		{
			return;
		}

		if (this.#isConfirmed || !this.#hasUnsavedChanges())
		{
			return;
		}

		sliderEvent.denyAction();
		this.#ask();
	};

	#ask(): void
	{
		if (this.#dialog !== null)
		{
			return;
		}

		const dialog = new Dialog({
			title: this.#texts.title,
			content: Text.render(this.#texts.message, { size: 'md' }),
			hasOverlay: true,
			closeByClickOutside: false,
			centerButtons: [
				new Button({
					text: this.#texts.confirm,
					useAirDesign: true,
					style: AirButtonStyle.FILLED,
					collapsedIcon: ButtonIcon.CHECK,
					onclick: (): {} => {
						this.#confirm();

						return {};
					},
				}),
				new Button({
					text: this.#texts.cancel,
					useAirDesign: true,
					style: AirButtonStyle.OUTLINE,
					collapsedIcon: ButtonIcon.CANCEL,
					onclick: (): {} => {
						dialog.hide();

						return {};
					},
				}),
			],
		});

		// The question can also be left by the cross or by Esc, and the slider will ask again.
		dialog.subscribe('onHide', (): void => {
			this.#dialog = null;
		});

		this.#dialog = dialog;
		dialog.show();
	}

	/**
	 * The slider was already refused once, so it has to be asked to close again. That happens
	 * after the current handler: the question is still on the screen inside the very page the
	 * closing slider takes away.
	 */
	#confirm(): void
	{
		this.#isConfirmed = true;
		this.#dialog?.hide();

		setTimeout(() => {
			this.#getOwnSlider()?.close();
		});
	}

	#getOwnSlider(): Slider | null
	{
		return SidePanel.Instance?.getSliderByWindow(window) ?? null;
	}
}
