import { Dom, Loc, Tag, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { Popup } from 'main.popup';
import { BitrixVue, defineComponent, type App, type PropType } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize, ButtonState } from 'ui.vue3.components.button';
import { DeadlineSetting, DeadlineType, isCustomDeadlineValid } from 'vote.component.deadline-setting';

import './resume-dialog.css';

export type ResumeChoice = {
	type: string,
	customDate: Date | null,
};

export const ResumeSubmitStatus = Object.freeze({
	done: 'done',
	deadlineInvalid: 'deadlineInvalid',
	failed: 'failed',
});

export type ResumeSubmitStatusValue = typeof ResumeSubmitStatus[keyof typeof ResumeSubmitStatus];

export const ResumeFailureReason = Object.freeze({
	unknownOutcome: 'unknownOutcome',
	refused: 'refused',
});

export type ResumeFailureReasonValue = typeof ResumeFailureReason[keyof typeof ResumeFailureReason];

// A locked choice belongs to an operation whose outcome is unresolved: only the same request may be sent again.
export type ResumeSubmitResult = {
	status: ResumeSubmitStatusValue,
	reason?: ResumeFailureReasonValue,
	message?: string,
	isChoiceLocked?: boolean,
	choice?: ResumeChoice | null,
};

export type ResumeDialogOptions = {
	choice?: ResumeChoice | null,
	isChoiceLocked?: boolean,
	failureReason?: ResumeFailureReasonValue | null,
	onSubmit: (choice: ResumeChoice) => Promise<ResumeSubmitResult>,
	onClose?: () => void,
};

type ResumeFormData = {
	type: string,
	customDate: Date | null,
	isChoiceLocked: boolean,
	isFieldErrorShown: boolean,
	failureReason: ResumeFailureReasonValue | null,
	failureMessage: string,
	isBusy: boolean,
};

const ID_PREFIX = 'vote-resume-dialog';
const POPUP_WIDTH = 400;

let instanceCount = 0;

const copyChoice = (choice: ResumeChoice): ResumeChoice => ({
	type: choice.type,
	customDate: Type.isDate(choice.customDate) ? new Date(choice.customDate.getTime()) : null,
});

const formatCustomDate = (date: Date): string => {
	const format = `${DateTimeFormat.getFormat('LONG_DATE_FORMAT')}, ${DateTimeFormat.getFormat('SHORT_TIME_FORMAT')}`;

	return DateTimeFormat.format(format, date);
};

// @vue/component
const ResumeForm = defineComponent({
	name: 'VoteResumeForm',
	components: { DeadlineSetting, UiButton },
	props: {
		idPrefix: {
			type: String,
			required: true,
		},
		initialChoice: {
			type: Object as PropType<ResumeChoice | null>,
			default: null,
		},
		initialLocked: {
			type: Boolean,
			default: false,
		},
		initialFailureReason: {
			type: String as PropType<ResumeFailureReasonValue | null>,
			default: null,
		},
		submit: {
			type: Function as PropType<(choice: ResumeChoice) => Promise<ResumeSubmitResult>>,
			required: true,
		},
		cancel: {
			type: Function as PropType<() => void>,
			required: true,
		},
	},
	data(): ResumeFormData
	{
		const choice = this.initialChoice ? copyChoice(this.initialChoice) : null;

		return {
			type: choice?.type ?? DeadlineType.none,
			customDate: choice?.customDate ?? null,
			isChoiceLocked: this.initialLocked && choice !== null,
			isFieldErrorShown: false,
			failureReason: this.initialFailureReason,
			failureMessage: '',
			isBusy: false,
		};
	},
	computed:
	{
		AirButtonStyle: () => AirButtonStyle,
		ButtonSize: () => ButtonSize,
		ButtonState: () => ButtonState,
		titleId(): string
		{
			return `${this.idPrefix}-title`;
		},
		descriptionId(): string
		{
			return `${this.idPrefix}-description`;
		},
		lockedDateId(): string
		{
			return `${this.idPrefix}-locked-date`;
		},
		failureId(): string
		{
			return `${this.idPrefix}-failure`;
		},
		// The button is read with the reason why only the same request may be sent again.
		submitDescribedBy(): string | null
		{
			const ids = [
				this.failureText === '' ? null : this.failureId,
				this.lockedCustomDateText === '' ? null : this.lockedDateId,
			].filter((id) => id !== null);

			return ids.length > 0 ? ids.join(' ') : null;
		},
		isChoiceDisabled(): boolean
		{
			return this.isChoiceLocked || this.isBusy;
		},
		failureText(): string
		{
			if (this.failureReason === ResumeFailureReason.unknownOutcome)
			{
				return this.loc('VOTE_RESUME_DIALOG_ERROR_UNKNOWN');
			}

			if (this.failureReason === ResumeFailureReason.refused)
			{
				return this.failureMessage === '' ? this.loc('VOTE_RESUME_DIALOG_ERROR') : this.failureMessage;
			}

			return '';
		},
		lockedCustomDateText(): string
		{
			if (!this.isChoiceLocked || this.type !== DeadlineType.custom || !Type.isDate(this.customDate))
			{
				return '';
			}

			return this.loc('VOTE_RESUME_DIALOG_CUSTOM_DATE', { '#DATE#': formatCustomDate(this.customDate) });
		},
	},
	watch:
	{
		isBusy(): void
		{
			this.syncSubmitButton();
		},
		submitDescribedBy(): void
		{
			this.syncSubmitButton();
		},
	},
	mounted(): void
	{
		this.syncSubmitButton();
	},
	methods:
	{
		loc(phraseCode: string, replacements?: Record<string, string>): string
		{
			return Loc.getMessage(phraseCode, replacements) ?? '';
		},
		onTypeUpdate(type: string): void
		{
			if (this.isChoiceLocked || this.isBusy)
			{
				return;
			}

			this.type = type;
			this.isFieldErrorShown = false;
		},
		onCustomDateUpdate(customDate: Date): void
		{
			if (this.isChoiceLocked || this.isBusy)
			{
				return;
			}

			this.customDate = customDate;
			this.isFieldErrorShown = false;
		},
		async onSubmit(): Promise<void>
		{
			if (this.isBusy)
			{
				return;
			}

			const choice: ResumeChoice = { type: this.type, customDate: this.customDate };
			if (!this.isChoiceLocked && choice.type === DeadlineType.custom
				&& !isCustomDeadlineValid(choice.customDate, new Date()))
			{
				this.showFieldError();

				return;
			}

			this.isBusy = true;
			this.keepFocusOnSubmit();
			this.failureReason = null;
			this.failureMessage = '';
			let result: ResumeSubmitResult | null = null;
			try
			{
				result = await this.submit(copyChoice(choice));
			}
			catch (error)
			{
				console.error('Vote: resume dialog submit error', error);
				result = { status: ResumeSubmitStatus.failed, reason: ResumeFailureReason.refused };
			}
			finally
			{
				this.isBusy = false;
			}

			this.applyResult(result);
		},
		applyResult(result: ResumeSubmitResult): void
		{
			if (result.status === ResumeSubmitStatus.deadlineInvalid)
			{
				this.isChoiceLocked = false;
				this.showFieldError();

				return;
			}

			if (result.status !== ResumeSubmitStatus.failed)
			{
				return;
			}

			this.isChoiceLocked = result.isChoiceLocked === true;
			if (this.isChoiceLocked && result.choice)
			{
				this.type = result.choice.type;
				this.customDate = result.choice.customDate;
			}
			this.failureReason = result.reason ?? ResumeFailureReason.refused;
			this.failureMessage = Type.isStringFilled(result.message) ? result.message : '';
			void this.focusSubmit();
		},
		// The failure is read next to the button: it gets the focus for the next attempt.
		async focusSubmit(): Promise<void>
		{
			await this.$nextTick();
			this.getSubmitButton()?.focus();
		},
		// The choice is disabled while the request is sent: the focus waits at the busy button, not on the page.
		keepFocusOnSubmit(): void
		{
			const button = this.getSubmitButton();
			if (button && document.activeElement !== button)
			{
				button.focus();
			}
		},
		getSubmitButton(): HTMLButtonElement | null
		{
			const buttons = this.$refs.buttons as HTMLElement | undefined;

			return buttons?.querySelector('button[type="submit"]') ?? null;
		},
		// A busy button stays focusable: it is marked busy instead of disabled, and the form ignores a new submit.
		syncSubmitButton(): void
		{
			const button = this.getSubmitButton();
			if (!button)
			{
				return;
			}

			Dom.attr(button, {
				'aria-busy': this.isBusy ? 'true' : null,
				'aria-disabled': this.isBusy ? 'true' : null,
				'aria-describedby': this.submitDescribedBy,
			});
		},
		async showFieldError(): Promise<void>
		{
			this.isFieldErrorShown = true;
			await this.$nextTick();
			this.focusDeadline();
		},
		focusDeadline(): void
		{
			(this.$refs.deadline as { focus: () => void } | undefined)?.focus();
		},
	},
	template: `
		<form class="vote-resume-dialog" novalidate @submit.prevent="onSubmit">
			<h2 :id="titleId" class="vote-resume-dialog__title">{{ loc('VOTE_RESUME_DIALOG_TITLE') }}</h2>
			<p :id="descriptionId" class="vote-resume-dialog__description">
				{{ loc('VOTE_RESUME_DIALOG_DESCRIPTION') }}
			</p>
			<div class="vote-resume-dialog__choice">
				<DeadlineSetting
					ref="deadline"
					:type="type"
					:isErrorShown="isFieldErrorShown"
					:isDisabled="isChoiceDisabled"
					:customDescriptionId="lockedCustomDateText === '' ? null : lockedDateId"
					:idPrefix="idPrefix + '-deadline'"
					@update:type="onTypeUpdate"
					@update:customDate="onCustomDateUpdate"
				/>
				<p
					v-if="lockedCustomDateText !== ''"
					:id="lockedDateId"
					class="vote-resume-dialog__locked-date"
				>{{ lockedCustomDateText }}</p>
			</div>
			<p
				:id="failureId"
				class="vote-resume-dialog__failure"
				role="alert"
				data-testid="vote_resume_dialog_failure"
			>{{ failureText }}</p>
			<div class="vote-resume-dialog__buttons" ref="buttons">
				<UiButton
					type="submit"
					:text="loc('VOTE_RESUME_DIALOG_BUTTON_RESUME')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.FILLED"
					:state="isBusy ? ButtonState.WAITING : null"
					:dataset="{ testid: 'vote_resume_dialog_submit' }"
				/>
				<UiButton
					:text="loc('VOTE_RESUME_DIALOG_BUTTON_CANCEL')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.PLAIN"
					:dataset="{ testid: 'vote_resume_dialog_cancel' }"
					@click="cancel"
				/>
			</div>
		</form>
	`,
});

// The form only offers the choice: the provider fixes the operation and its deadline once, on the first confirmation.
export class ResumeDialog
{
	#options: ResumeDialogOptions;
	#instanceId: number;
	#popup: Popup | null = null;
	#app: App | null = null;
	#isDestroyed: boolean = false;

	constructor(options: ResumeDialogOptions)
	{
		instanceCount += 1;
		this.#instanceId = instanceCount;
		this.#options = options;
	}

	show(): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		this.#getPopup().show();
	}

	isShown(): boolean
	{
		return this.#popup?.isShown() === true;
	}

	close(): void
	{
		this.#popup?.close();
	}

	// Closing does not cancel a request already sent: its outcome stays with the provider.
	destroy(): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		this.#isDestroyed = true;
		this.#app?.unmount();
		this.#app = null;
		const popup = this.#popup;
		this.#popup = null;
		popup?.destroy();
	}

	getPopup(): Popup | null
	{
		return this.#popup;
	}

	#getPopup(): Popup
	{
		if (this.#popup !== null)
		{
			return this.#popup;
		}

		const popupId = `${ID_PREFIX}-${this.#instanceId}`;
		const container = Tag.render`<div></div>`;
		this.#popup = new Popup({
			id: popupId,
			content: container,
			width: POPUP_WIDTH,
			className: 'vote-resume-dialog__popup',
			overlay: true,
			closeIcon: true,
			closeByEsc: true,
			autoHide: false,
			cacheable: false,
			ariaLabelledBy: `${popupId}-title`,
			ariaDescribedBy: `${popupId}-description`,
			focusTrap: {
				// A locked choice starts at the button that is read with the reason of the lock.
				initialFocus: ['select:enabled', 'button[type="submit"]', 'first-tabbable'],
			},
			events: {
				onClose: () => {
					this.#options.onClose?.();
				},
				onDestroy: () => {
					if (!this.#isDestroyed)
					{
						this.destroy();
					}
				},
			},
		});

		this.#app = BitrixVue.createApp(ResumeForm, {
			idPrefix: popupId,
			initialChoice: this.#options.choice ?? null,
			initialLocked: this.#options.isChoiceLocked === true,
			initialFailureReason: this.#options.failureReason ?? null,
			submit: (choice: ResumeChoice) => this.#submit(choice),
			cancel: () => this.close(),
		});
		this.#app.mount(container);

		return this.#popup;
	}

	async #submit(choice: ResumeChoice): Promise<ResumeSubmitResult>
	{
		const result = await this.#options.onSubmit(choice);
		if (result.status === ResumeSubmitStatus.done && !this.#isDestroyed)
		{
			this.close();
		}

		return result;
	}
}
