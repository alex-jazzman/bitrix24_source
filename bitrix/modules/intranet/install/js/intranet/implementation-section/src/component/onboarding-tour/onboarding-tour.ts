import { Loc, Reflection, Type } from 'main.core';
import { Popup } from 'main.popup';
import { markRaw } from 'ui.vue3';
import { AirButtonStyle, Button, ButtonSize } from 'ui.vue3.components.button';

import { HeadlineSm, TextSm } from '../typography';

import './onboarding-tour.css';

type TourStep = {
	titleCode: string,
	descriptionCode: string,
	side: 'top' | 'bottom' | 'left' | 'right',
	align: 'center' | 'end',
};

type PositionEvent = {
	left: number,
	top: number,
};

type PopupPosition = {
	left: number,
	right: number,
	top: number,
	height: number,
	width: number,
};

type OnboardingPopup = {
	bindElementPos: PopupPosition | null,
	destroy: () => void,
	show: () => void,
	setAngle: (options: Object) => void,
	setBindElement: (element: HTMLElement) => void,
	adjustPosition: (options: Object) => void,
	getPopupContainer: () => HTMLElement,
};

type PopupConstructor = new (options: Object) => OnboardingPopup;

const OnboardingPopupWindow = Popup as unknown as PopupConstructor;

const userOptions = Reflection.getClass('BX.userOptions') as unknown as {
	save: (category: string, name: string, valueName: null, value: string) => void,
	send: (callback: null) => void,
};

export const OnboardingTour = {
	name: 'IntranetImplementationSectionOnboardingTour',
	props: {
		currentUserName: {
			type: String,
			default: '',
		},
		isReadOnly: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['completed'],
	components: {
		HeadlineSm,
		TextSm,
		Button,
	},
	data(): {
		currentStep: number,
		isCompleting: boolean,
		popup: OnboardingPopup | null,
		rootElement: HTMLElement | null,
		sliderContainer: HTMLElement | null,
		steps: TourStep[],
		}
	{
		return {
			currentStep: 0,
			isCompleting: false,
			popup: null,
			rootElement: null,
			sliderContainer: null,
			steps: [
				{
					titleCode: 'INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_1_TITLE',
					descriptionCode: 'INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_1_DESCRIPTION',
					side: 'top',
					align: 'center',
				},
				{
					titleCode: 'INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_2_TITLE',
					descriptionCode: 'INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_2_DESCRIPTION',
					side: 'top',
					align: 'end',
				},
				{
					titleCode: 'INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_3_TITLE',
					descriptionCode: 'INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_3_DESCRIPTION',
					side: 'bottom',
					align: 'center',
				},
				{
					titleCode: 'INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_4_TITLE',
					descriptionCode: 'INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_4_DESCRIPTION',
					side: 'left',
					align: 'center',
				},
			],
		};
	},
	setup(): Object
	{
		return {
			AirButtonStyle,
			ButtonSize,
		};
	},
	computed: {
		activeStep(): TourStep
		{
			return this.steps[this.currentStep];
		},
		isFirstStep(): boolean
		{
			return this.currentStep === 0;
		},
		isLastStep(): boolean
		{
			return this.currentStep === this.steps.length - 1;
		},
	} as Record<string, (this: any, ...args: Array<any>) => unknown>,
	mounted(this: any): void
	{
		this.rootElement = (this.$refs.content as HTMLElement)
			.closest('.intranet-implementation-section');
		this.sliderContainer = this.rootElement?.closest('.side-panel-content-container') ?? null;
		void this.createPopup();
	},
	beforeUnmount(this: any): void
	{
		this.popup?.destroy();
		this.popup = null;
	},
	methods: {
		getStepTitle(step?: number): string
		{
			if ((step ?? this.currentStep) !== 0)
			{
				return this.getMessage(this.steps[step ?? this.currentStep].titleCode);
			}

			const name = this.currentUserName.trim();

			return name
				? this.getMessage('INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_1_TITLE', { '#NAME#': name })
				: this.getMessage('INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_STEP_1_TITLE_FALLBACK');
		},
		getNavigationSteps(): Array<number | null>
		{
			const slots: Array<number | null> = [null, null, null];
			const activeSlot = this.currentStep === 0 ? 0 : (this.isLastStep ? 2 : 1);

			slots[activeSlot] = this.currentStep + 1;

			return slots;
		},
		getStepPosition(step?: number): Pick<TourStep, 'side' | 'align'>
		{
			const { side, align } = this.steps[step ?? this.currentStep];

			return { side, align };
		},
		getPopupBindOptions(): { forceBindPosition: boolean, position: 'top' | 'bottom' }
		{
			return {
				forceBindPosition: true,
				position: this.getStepPosition().side === 'top' ? 'top' : 'bottom',
			};
		},
		getPopupAnglePosition(): 'top' | 'bottom' | 'left' | 'right'
		{
			const side = this.getStepPosition().side;

			if (side === 'top')
			{
				return 'bottom';
			}

			if (side === 'bottom')
			{
				return 'top';
			}

			return side === 'left' ? 'right' : 'left';
		},
		setPopupPosition(event: PositionEvent): void
		{
			const position = event;
			const target = this.getTargetElement();
			if (!target || !this.popup)
			{
				return;
			}

			const targetPosition = this.popup.bindElementPos;
			if (!targetPosition)
			{
				return;
			}
			const popupContainer = this.popup.getPopupContainer();
			const { side, align } = this.getStepPosition();
			const popupWidth = popupContainer.offsetWidth;
			const popupHeight = popupContainer.offsetHeight;

			if (side === 'right')
			{
				position.left = targetPosition.right;
				position.top = targetPosition.top + (targetPosition.height - popupHeight) / 2;

				return;
			}

			if (side === 'left')
			{
				position.left = targetPosition.left - popupWidth;
				position.top = targetPosition.top + (targetPosition.height - popupHeight) / 2;

				return;
			}

			position.left = align === 'center'
				? targetPosition.left + (targetPosition.width - popupWidth) / 2
				: targetPosition.right - popupWidth;
		},
		getTargetSelector(step?: number): string
		{
			const targetStep = step ?? this.currentStep;

			return [
				'.intranet-implementation-section-hero__path',
				'.intranet-implementation-section-hero__track',
				'.intranet-implementation-section-section-card',
				'.intranet-implementation-section-responsible__selector, .intranet-implementation-section-responsible__details',
			][targetStep];
		},
		getTargetElement(step?: number): HTMLElement | null
		{
			return this.rootElement?.querySelector(this.getTargetSelector(step))
				?? this.rootElement?.querySelector('.intranet-implementation-section-section-card')
				?? null;
		},
		getTargetContainer(): HTMLElement | null
		{
			return this.sliderContainer;
		},
		async createPopup(): Promise<void>
		{
			await this.$nextTick();

			const target = this.getTargetElement();
			const targetContainer = this.getTargetContainer();
			const content = this.$refs.content as HTMLElement;
			if (!target || !targetContainer || !content)
			{
				return;
			}

			this.popup = markRaw(new OnboardingPopupWindow({
				bindElement: target,
				bindOptions: this.getPopupBindOptions(),
				angle: true,
				targetContainer,
				content,
				className: 'intranet-implementation-section-onboarding-popup',
				width: 368,
				padding: 0,
				contentPadding: 0,
				borderRadius: '16px',
				background: '#0056bf',
				contentBackground: '#0056bf',
				closeIcon: false,
				closeByEsc: true,
				autoHide: false,
				focusTrap: {
					initialFocus: 'first-tabbable',
					looped: true,
					restoreFocus: true,
				},
				ariaLabel: this.getMessage('INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_TITLE'),
				role: 'dialog',
				events: {
					onBeforeAdjustPosition: (event: PositionEvent) => this.setPopupPosition(event),
					onClose: () => {
						if (!this.isCompleting)
						{
							void this.complete();
						}
					},
				},
			}));
			this.popup.setAngle({ offset: 0, position: this.getPopupAnglePosition() });
			this.popup.show();
		},
		async showStep(step: number): Promise<void>
		{
			if (step < 0 || step >= this.steps.length)
			{
				return;
			}

			const target = this.getTargetElement(step);
			if (!target)
			{
				return;
			}

			this.currentStep = step;
			await this.$nextTick();

			if (!this.popup)
			{
				await this.createPopup();

				return;
			}

			this.popup.setBindElement(target);
			this.popup.setAngle({ offset: 0, position: this.getPopupAnglePosition() });
			this.popup.adjustPosition(this.getPopupBindOptions());
		},
		getMessage(code: string, replacements: Record<string, string> = {}): string
		{
			return Loc.getMessage(code, replacements) ?? '';
		},
		previous(): void
		{
			if (!this.isFirstStep)
			{
				void this.showStep(this.currentStep - 1);
			}
		},
		next(): void
		{
			if (this.isLastStep)
			{
				void this.complete();

				return;
			}

			void this.showStep(this.currentStep + 1);
		},
		complete(): void
		{
			if (this.isCompleting)
			{
				return;
			}

			this.isCompleting = true;
			if (this.isReadOnly)
			{
				this.popup?.close();
				this.isCompleting = false;

				return;
			}

			userOptions.save(
				'spotlight',
				'view_date_intranet-implementation-section-onboarding',
				null,
				String(Math.floor(Date.now() / 1000)),
			);
			userOptions.send(null);
			this.popup?.close();
			this.$emit('completed');
			this.isCompleting = false;
		},
	} as Record<string, (this: any, ...args: Array<any>) => unknown>,
	template: `
		<section
			ref="content"
			class="intranet-implementation-section-onboarding --ui-context-content-light"
			data-testid="razdel-vnedreniya-onboarding"
		>
			<button
				class="intranet-implementation-section-onboarding__close"
				type="button"
				:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_CLOSE')"
				data-testid="razdel-vnedreniya-onboarding-close"
				@click="complete"
			></button>
			<HeadlineSm class="intranet-implementation-section-onboarding__title" tag="h2" wrap="break-words">
				{{ getStepTitle() }}
			</HeadlineSm>
			<TextSm
				class="intranet-implementation-section-onboarding__description"
				tag="div"
				wrap="break-words"
			>
				{{ getMessage(activeStep.descriptionCode) }}
			</TextSm>
			<div class="intranet-implementation-section-onboarding__footer">
				<div class="intranet-implementation-section-onboarding__navigation">
					<button
						class="intranet-implementation-section-onboarding__previous"
						type="button"
						:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_PREVIOUS')"
						:disabled="isFirstStep"
						data-testid="razdel-vnedreniya-onboarding-previous-btn"
						@click="previous"
					></button>
					<span
						v-for="(step, index) in getNavigationSteps()"
						:key="index"
						:class="step ? 'intranet-implementation-section-onboarding__step-number' : 'intranet-implementation-section-onboarding__step-dot'"
						aria-hidden="true"
					>{{ step }}</span>
					<button
						class="intranet-implementation-section-onboarding__next"
						type="button"
						:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_FORWARD')"
						:disabled="isLastStep"
						data-testid="razdel-vnedreniya-onboarding-forward-btn"
						@click="next"
					></button>
				</div>
				<Button
					:text="isLastStep ? getMessage('INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_DONE') : getMessage('INTRANET_IMPLEMENTATION_SECTION_ONBOARDING_NEXT')"
					:size="ButtonSize.MEDIUM"
					:style="isLastStep ? AirButtonStyle.FILLED_SUCCESS : AirButtonStyle.OUTLINE"
					:dataset="{ testid: 'razdel-vnedreniya-onboarding-next' }"
					@click="next"
				/>
			</div>
		</section>
	`,
};
