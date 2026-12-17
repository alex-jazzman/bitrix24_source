import { Dom, Loc, Text, Type } from 'main.core';
import { Guide, type StepOptions } from 'ui.tour';

export type TourStep = {
	target: HTMLElement | (() => HTMLElement | null),
	title: string,
	text: string,
	events?: StepOptions['events'],
};

export type TourOptions = {
	id: string,
	steps: TourStep[],
	canShow: () => boolean,
	canResume?: () => boolean,
	onFirstShow?: () => void,
	onFinish?: () => void,
	action?: { text: string, run: () => void },
	overlay?: boolean,
	onEvents?: boolean,
};

export class Tour
{
	#id: string;
	#guide: Guide;
	#options: TourOptions;
	#hasContent: boolean;
	#started: boolean = false;
	#shown: boolean = false;
	#finished: boolean = false;
	#pausing: boolean = false;

	constructor(options: TourOptions)
	{
		this.#id = options.id;
		this.#options = options;
		this.#hasContent = options.steps.every((step) => (
			Type.isStringFilled(step.title) && Type.isStringFilled(step.text)
		)) && (!options.action || Type.isStringFilled(options.action.text));
		this.#guide = new Guide({
			id: options.id,
			steps: options.steps.map((step) => ({
				...step,
				title: Text.encode(step.title),
				text: Text.encode(step.text),
				buttons: options.action
					? [{ text: Text.encode(options.action.text), event: this.#handleAction }]
					: options.onEvents
						? [{ text: Loc.getMessage('JS_UI_TOUR_BUTTON') ?? '', event: this.#handleNext }]
						: [],
			})),
			canShowWithoutTarget: false,
			autoSave: false,
			overlay: options.overlay ?? true,
			onEvents: options.onEvents ?? false,
		});
		this.#guide.steps.forEach((step) => step.subscribe('Step:onShow', this.#handleShow));
		this.#guide.subscribe('UI.Tour.Guide:onFinish', this.#handleFinish);
	}

	getId(): string
	{
		return this.#id;
	}

	getGuide(): Guide
	{
		return this.#guide;
	}

	canShow(): boolean
	{
		if (this.#finished || !this.#hasContent)
		{
			return false;
		}

		const gate = this.#started && this.#options.canResume ? this.#options.canResume : this.#options.canShow;

		return gate() && this.#guide.steps.every((step) => step.isTargetVisible());
	}

	show(): void
	{
		if (!this.#shown && this.canShow())
		{
			this.#guide.start();
		}
	}

	isShown(): boolean
	{
		return this.#shown;
	}

	closeWithoutSave(): void
	{
		if (!this.#shown || this.#finished)
		{
			return;
		}

		this.#pausing = true;
		const currentStepIndex = this.#guide.currentStepIndex;
		try
		{
			this.#guide.close();
		}
		finally
		{
			this.#guide.currentStepIndex = currentStepIndex;
			this.#pausing = false;
			this.#shown = false;
		}
	}

	dismiss(): boolean
	{
		if (!this.#shown || this.#finished)
		{
			return false;
		}

		this.#guide.close();

		return true;
	}

	close(): void
	{
		if (this.#finished)
		{
			return;
		}

		this.#finished = true;
		if (this.#shown)
		{
			this.#guide.close();
		}
		this.#shown = false;
		this.#unsubscribe();
	}

	#handleShow = (): void => {
		if (this.#finished)
		{
			return;
		}

		const popup = this.#guide.getPopup()?.getPopupContainer();
		if (popup)
		{
			Dom.addClass(popup, 'crm-whats-new-slide-air');
			if (this.#options.onEvents && !this.#options.action)
			{
				const button = this.#guide.getPopup()?.getButtons()?.[0];
				const buttonNode = button?.getContainer();
				const isLastStep = this.#guide.currentStepIndex === this.#guide.steps.length - 1;
				if (buttonNode)
				{
					buttonNode.textContent = Loc.getMessage(
						isLastStep ? 'JS_UI_TOUR_BUTTON_CLOSE' : 'JS_UI_TOUR_BUTTON',
					) ?? '';
				}
			}
		}

		this.#shown = true;
		if (!this.#started)
		{
			this.#started = true;
			this.#options.onFirstShow?.();
		}
	};

	#handleFinish = (): void => {
		const wasShown = this.#shown;
		this.#shown = false;
		if (this.#pausing || this.#finished)
		{
			return;
		}

		this.#finished = true;
		if (wasShown)
		{
			this.#options.onFinish?.();
		}
		this.#unsubscribe();
	};

	#handleAction = (): void => {
		if (this.dismiss())
		{
			this.#options.action?.run();
		}
	};

	#handleNext = (): void => {
		if (!this.#shown || this.#finished)
		{
			return;
		}

		if (this.#guide.currentStepIndex === this.#guide.steps.length - 1)
		{
			this.dismiss();

			return;
		}

		this.#guide.handleClickOnNextBtn();
	};

	#unsubscribe(): void
	{
		this.#guide.steps.forEach((step) => step.unsubscribe('Step:onShow', this.#handleShow));
		this.#guide.unsubscribe('UI.Tour.Guide:onFinish', this.#handleFinish);
	}
}
