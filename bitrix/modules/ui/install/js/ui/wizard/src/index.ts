import { Dom, Loc, Tag, Text, Type } from 'main.core';
import 'ui.hint';
import './style.css';

export type Metadata = {
	[key: string]: {
		get content(): HTMLElement | HTMLElement[];
		title: string;
		beforeCompletion?: () => boolean | null | undefined | Promise<boolean | null | undefined>;
		events?: {
			onBeforeRenderStep?: () => void;
		};
	};
};

export type WizardOptions = {
	back?: {
		className?: string;
		titles?: {
			[K in keyof Metadata]: string;
		};
	};
	next?: {
		className?: string;
		titles?: {
			[K in keyof Metadata]: string;
		};
	};
	complete?: {
		className?: string;
		title?: string;
		onComplete?: () => void;
	};
	cancel?: {
		title?: string;
		className?: string;
		onCancel?: () => void;
	};
	swapButtons?: boolean;
};

type NavigationButton = {
	id: string;
	title: string | null | undefined;
	method: () => void | Promise<void>;
	buttonClassList: string[];
};

export class Wizard
{
	#metadata: Metadata;
	#order: string[];
	#options: WizardOptions | null;
	#stepIndex: number;
	#stepNode: HTMLElement;
	#stages: Map<string, HTMLElement>;
	#navigationButtons: { [key: string]: HTMLElement };
	#isCompletingStep: boolean = false;

	constructor(metadata: Metadata = {}, options: WizardOptions | null | undefined = {})
	{
		this.#metadata = metadata;
		this.#options = options;
		this.#order = Object.keys(metadata);
		this.#stepIndex = 0;
		this.#stepNode = Tag.render`<div class="sign-wizard__step"></div>`;
		this.#stages = new Map();
		this.#navigationButtons = this.#createNavigationButtons();
	}

	#createNavigationButtons(): { [key: string]: HTMLElement }
	{
		const classList = [
			'ui-btn',
			'ui-btn-lg',
			'ui-btn-round',
			'sign-wizard__footer_button',
		];

		const {
			back = {},
			next = {},
			complete = {},
			cancel = {},
			swapButtons = false,
		} = this.#options ?? {};

		const { title: completeTitle, onComplete, className: completeClassName } = complete;
		const { title: cancelTitle, onCancel, className: cancelClassName } = cancel;

		const backClassList = (back.className ?? '').split(' ');
		const nextClassList = (next.className ?? '').split(' ');
		const completeClassList = (completeClassName ?? '').split(' ');
		const cancelClassList = (cancelClassName ?? '').split(' ');

		const backButton = {
			id: 'back',
			title: Loc.getMessage('SIGN_WIZARD_FOOTER_BUTTON_BACK'),
			method: () => this.#onPrevStep(),
			buttonClassList: [...classList, ...backClassList],
		};
		const cancelButton = {
			id: 'cancel',
			title: cancelTitle ?? Loc.getMessage('SIGN_WIZARD_FOOTER_BUTTON_CANCEL'),
			method: () => onCancel?.(),
			buttonClassList: [...classList, ...cancelClassList],
		};

		const buttons: NavigationButton[] = [
			{
				id: 'next',
				title: Loc.getMessage('SIGN_WIZARD_FOOTER_BUTTON_NEXT'),
				method: () => this.#onNextStep(),
				buttonClassList: [...classList, ...nextClassList],
			},
			{
				id: 'complete',
				title: completeTitle ?? Loc.getMessage('SIGN_WIZARD_FOOTER_BUTTON_COMPLETE'),
				method: async () => {
					const completed = await this.#tryCompleteStep('complete');
					if (completed && onComplete)
					{
						onComplete();
					}
				},
				buttonClassList: [...classList, ...completeClassList],
			},
		];

		if (Object.keys(cancel).length > 0)
		{
			buttons.push(cancelButton);
		}

		if (swapButtons)
		{
			buttons.push(backButton);
		}
		else
		{
			buttons.unshift(backButton);
		}

		return buttons.reduce<Record<string, HTMLElement>>((acc, button) => {
			const {
				title,
				method,
				buttonClassList,
				id,
			} = button;
			const encodedTitle = Text.encode(title ?? '');

			const node = Tag.render`
				<button
					type="button"
					class="${buttonClassList.join(' ')}"
					title="${encodedTitle}"
					onclick="${method}"
				>
					${encodedTitle}
				</button>
			`;
			acc[id] = node;

			return acc;
		}, {});
	}

	#createStages(): Map<string, HTMLElement>
	{
		const entries = Object.entries(this.#metadata);
		const stages = new Map<string, HTMLElement>();
		entries.forEach(([stepName, step]) => {
			const stage = Tag.render`
				<span class="sign-wizard__stages_item">
					${Text.encode(step.title)}
				</span>
			`;
			stages.set(stepName, stage);
		});

		return stages;
	}

	#onPrevStep(): void
	{
		if (this.#isCompletingStep)
		{
			return;
		}

		this.#stepIndex -= 1;
		this.moveOnStep(this.#stepIndex);
	}

	async #tryCompleteStep(buttonId: string = 'next'): Promise<boolean>
	{
		const stepName = this.#order[this.#stepIndex];
		const { beforeCompletion } = this.#metadata[stepName] ?? {};
		if (this.#isCompletingStep)
		{
			return false;
		}

		const stepIndex = this.#stepIndex;
		this.#isCompletingStep = true;
		this.toggleBtnLoadingState(buttonId, true);
		try
		{
			const completed = (await beforeCompletion?.()) ?? true;

			// The step may have been changed by moveOnStep() while the check was running.
			return completed && stepIndex === this.#stepIndex;
		}
		finally
		{
			this.#isCompletingStep = false;
			this.toggleBtnLoadingState(buttonId, false);
		}
	}

	async #onNextStep(): Promise<void>
	{
		const completed = await this.#tryCompleteStep();
		if (completed)
		{
			this.#stepIndex += 1;
			this.moveOnStep(this.#stepIndex);
		}
	}

	#getButtonsTitle(): { backTitle: string | null | undefined; nextTitle: string | null | undefined }
	{
		const { back = {}, next = {} } = this.#options ?? {};
		const stepName = this.#order[this.#stepIndex];
		const backTitle = back.titles?.[stepName] ?? Loc.getMessage('SIGN_WIZARD_FOOTER_BUTTON_BACK');
		const nextTitle = next.titles?.[stepName] ?? Loc.getMessage('SIGN_WIZARD_FOOTER_BUTTON_NEXT');

		return {
			backTitle,
			nextTitle,
		};
	}

	#renderNavigationButtons(): void
	{
		const {
			back: backButton,
			next: nextButton,
			complete: completeButton,
			cancel: cancelButton,
		} = this.#navigationButtons;
		const isFirstStep = this.#stepIndex === 0;
		const isLastStep = this.#stepIndex + 1 === this.#order.length;
		Dom.removeClass(backButton, '--hide');
		Dom.removeClass(nextButton, '--hide');
		Dom.addClass(completeButton, '--hide');
		const { nextTitle, backTitle } = this.#getButtonsTitle();
		backButton.textContent = backTitle ?? '';
		backButton.title = backTitle ?? '';
		nextButton.textContent = nextTitle ?? '';
		nextButton.title = nextTitle ?? '';
		if (isFirstStep)
		{
			Dom.addClass(backButton, '--hide');
		}

		if (isLastStep)
		{
			Dom.addClass(nextButton, '--hide');
			Dom.removeClass(completeButton, '--hide');
		}

		if (cancelButton)
		{
			if (isFirstStep)
			{
				Dom.removeClass(cancelButton, '--hide');
			}
			else
			{
				Dom.addClass(cancelButton, '--hide');
			}
		}
	}

	#renderActiveStage(): void
	{
		this.#stages.forEach((stageNode) => {
			Dom.removeClass(stageNode, '--active');
		});
		const stepName = this.#order[this.#stepIndex];
		const stageNode = this.#stages.get(stepName);
		Dom.addClass(stageNode, '--active');
	}

	#renderStep(): void
	{
		const stepName = this.#order[this.#stepIndex];
		const stepMetaData = this.#metadata[stepName];
		const { content, events: stepEvents } = stepMetaData ?? {};
		if (!content)
		{
			Dom.clean(this.#stepNode);

			return;
		}

		if (Type.isFunction(stepEvents?.onBeforeRenderStep))
		{
			try
			{
				stepEvents.onBeforeRenderStep();
			}
			catch (e)
			{
				console.error('Error onBeforeRenderStep', e);
			}
		}

		Dom.clean(this.#stepNode);
		if (Type.isArray(content))
		{
			content.forEach((node) => Dom.append(node, this.#stepNode));
		}
		else
		{
			Dom.append(content, this.#stepNode);
		}
	}

	getLayout(): HTMLElement
	{
		this.#stages = this.#createStages();
		const content = Tag.render`
			<div class="sign-wizard__content">
				<div class="sign-wizard__stages">
					${[...this.#stages.values()]}
				</div>
				${this.#stepNode}
			</div>
		`;
		const footer = Tag.render`
			<div class="sign-wizard__footer">
				${Object.values(this.#navigationButtons)}
			</div>
		`;

		return Tag.render`
			<div class="sign-wizard__scope sign-wizard">
				${content}
				${footer}
			</div>
		`;
	}

	moveOnStep(step: number): void
	{
		this.#stepIndex = step;
		this.#renderActiveStage();
		this.#renderNavigationButtons();
		this.#renderStep();
	}

	toggleBtnLoadingState(buttonId: string, loading: boolean): void
	{
		const button = this.#navigationButtons[buttonId];
		if (loading)
		{
			Dom.addClass(button, 'ui-btn-wait');
		}
		else
		{
			Dom.removeClass(button, 'ui-btn-wait');
		}
	}

	toggleBtnActiveState(buttonId: string, shouldDisable: boolean): void
	{
		const button = this.#navigationButtons[buttonId];
		if (shouldDisable)
		{
			Dom.addClass(button, 'ui-btn-disabled');
			Dom.attr(button, 'aria-disabled', 'true');
		}
		else
		{
			Dom.removeClass(button, 'ui-btn-disabled');
			Dom.attr(button, 'aria-disabled', null);
		}
	}
}
