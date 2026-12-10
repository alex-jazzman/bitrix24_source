/* eslint-disable */
this.BX = this.BX || {};
this.BX.Vote = this.BX.Vote || {};
(function (exports, main_core, main_date, main_popup, ui_vue3, ui_vue3_components_button, vote_component_deadlineSetting) {
	'use strict';

	const ResumeSubmitStatus = Object.freeze({
		done: 'done',
		deadlineInvalid: 'deadlineInvalid',
		failed: 'failed'
	});
	const ResumeFailureReason = Object.freeze({
		unknownOutcome: 'unknownOutcome',
		refused: 'refused'
	});
	const ID_PREFIX = 'vote-resume-dialog';
	const POPUP_WIDTH = 400;
	let instanceCount = 0;
	const copyChoice = choice => ({
		type: choice.type,
		customDate: main_core.Type.isDate(choice.customDate) ? new Date(choice.customDate.getTime()) : null
	});
	const formatCustomDate = date => {
		const format = `${main_date.DateTimeFormat.getFormat('LONG_DATE_FORMAT')}, ${main_date.DateTimeFormat.getFormat('SHORT_TIME_FORMAT')}`;
		return main_date.DateTimeFormat.format(format, date);
	};
	const ResumeForm = ui_vue3.defineComponent({
		name: 'VoteResumeForm',
		components: {
			DeadlineSetting: vote_component_deadlineSetting.DeadlineSetting,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			idPrefix: {
				type: String,
				required: true
			},
			initialChoice: {
				type: Object,
				default: null
			},
			initialLocked: {
				type: Boolean,
				default: false
			},
			initialFailureReason: {
				type: String,
				default: null
			},
			submit: {
				type: Function,
				required: true
			},
			cancel: {
				type: Function,
				required: true
			}
		},
		data() {
			const choice = this.initialChoice ? copyChoice(this.initialChoice) : null;
			return {
				type: choice?.type ?? vote_component_deadlineSetting.DeadlineType.none,
				customDate: choice?.customDate ?? null,
				isChoiceLocked: this.initialLocked && choice !== null,
				isFieldErrorShown: false,
				failureReason: this.initialFailureReason,
				failureMessage: '',
				isBusy: false
			};
		},
		computed: {
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			ButtonState: () => ui_vue3_components_button.ButtonState,
			titleId() {
				return `${this.idPrefix}-title`;
			},
			descriptionId() {
				return `${this.idPrefix}-description`;
			},
			lockedDateId() {
				return `${this.idPrefix}-locked-date`;
			},
			failureId() {
				return `${this.idPrefix}-failure`;
			},
			submitDescribedBy() {
				const ids = [this.failureText === '' ? null : this.failureId, this.lockedCustomDateText === '' ? null : this.lockedDateId].filter(id => id !== null);
				return ids.length > 0 ? ids.join(' ') : null;
			},
			isChoiceDisabled() {
				return this.isChoiceLocked || this.isBusy;
			},
			failureText() {
				if (this.failureReason === ResumeFailureReason.unknownOutcome) {
					return this.loc('VOTE_RESUME_DIALOG_ERROR_UNKNOWN');
				}
				if (this.failureReason === ResumeFailureReason.refused) {
					return this.failureMessage === '' ? this.loc('VOTE_RESUME_DIALOG_ERROR') : this.failureMessage;
				}
				return '';
			},
			lockedCustomDateText() {
				if (!this.isChoiceLocked || this.type !== vote_component_deadlineSetting.DeadlineType.custom || !main_core.Type.isDate(this.customDate)) {
					return '';
				}
				return this.loc('VOTE_RESUME_DIALOG_CUSTOM_DATE', {
					'#DATE#': formatCustomDate(this.customDate)
				});
			}
		},
		watch: {
			isBusy() {
				this.syncSubmitButton();
			},
			submitDescribedBy() {
				this.syncSubmitButton();
			}
		},
		mounted() {
			this.syncSubmitButton();
		},
		methods: {
			loc(phraseCode, replacements) {
				return main_core.Loc.getMessage(phraseCode, replacements) ?? '';
			},
			onTypeUpdate(type) {
				if (this.isChoiceLocked || this.isBusy) {
					return;
				}
				this.type = type;
				this.isFieldErrorShown = false;
			},
			onCustomDateUpdate(customDate) {
				if (this.isChoiceLocked || this.isBusy) {
					return;
				}
				this.customDate = customDate;
				this.isFieldErrorShown = false;
			},
			async onSubmit() {
				if (this.isBusy) {
					return;
				}
				const choice = {
					type: this.type,
					customDate: this.customDate
				};
				if (!this.isChoiceLocked && choice.type === vote_component_deadlineSetting.DeadlineType.custom && !vote_component_deadlineSetting.isCustomDeadlineValid(choice.customDate, new Date())) {
					this.showFieldError();
					return;
				}
				this.isBusy = true;
				this.keepFocusOnSubmit();
				this.failureReason = null;
				this.failureMessage = '';
				let result = null;
				try {
					result = await this.submit(copyChoice(choice));
				} catch (error) {
					console.error('Vote: resume dialog submit error', error);
					result = {
						status: ResumeSubmitStatus.failed,
						reason: ResumeFailureReason.refused
					};
				} finally {
					this.isBusy = false;
				}
				this.applyResult(result);
			},
			applyResult(result) {
				if (result.status === ResumeSubmitStatus.deadlineInvalid) {
					this.isChoiceLocked = false;
					this.showFieldError();
					return;
				}
				if (result.status !== ResumeSubmitStatus.failed) {
					return;
				}
				this.isChoiceLocked = result.isChoiceLocked === true;
				if (this.isChoiceLocked && result.choice) {
					this.type = result.choice.type;
					this.customDate = result.choice.customDate;
				}
				this.failureReason = result.reason ?? ResumeFailureReason.refused;
				this.failureMessage = main_core.Type.isStringFilled(result.message) ? result.message : '';
				void this.focusSubmit();
			},
			async focusSubmit() {
				await this.$nextTick();
				this.getSubmitButton()?.focus();
			},
			keepFocusOnSubmit() {
				const button = this.getSubmitButton();
				if (button && document.activeElement !== button) {
					button.focus();
				}
			},
			getSubmitButton() {
				const buttons = this.$refs.buttons;
				return buttons?.querySelector('button[type="submit"]') ?? null;
			},
			syncSubmitButton() {
				const button = this.getSubmitButton();
				if (!button) {
					return;
				}
				main_core.Dom.attr(button, {
					'aria-busy': this.isBusy ? 'true' : null,
					'aria-disabled': this.isBusy ? 'true' : null,
					'aria-describedby': this.submitDescribedBy
				});
			},
			async showFieldError() {
				this.isFieldErrorShown = true;
				await this.$nextTick();
				this.focusDeadline();
			},
			focusDeadline() {
				this.$refs.deadline?.focus();
			}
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
	`
	});
	class ResumeDialog {
		#options;
		#instanceId;
		#popup = null;
		#app = null;
		#isDestroyed = false;
		constructor(options) {
			instanceCount += 1;
			this.#instanceId = instanceCount;
			this.#options = options;
		}
		show() {
			if (this.#isDestroyed) {
				return;
			}
			this.#getPopup().show();
		}
		isShown() {
			return this.#popup?.isShown() === true;
		}
		close() {
			this.#popup?.close();
		}
		destroy() {
			if (this.#isDestroyed) {
				return;
			}
			this.#isDestroyed = true;
			this.#app?.unmount();
			this.#app = null;
			const popup = this.#popup;
			this.#popup = null;
			popup?.destroy();
		}
		getPopup() {
			return this.#popup;
		}
		#getPopup() {
			if (this.#popup !== null) {
				return this.#popup;
			}
			const popupId = `${ID_PREFIX}-${this.#instanceId}`;
			const container = main_core.Tag.render`<div></div>`;
			this.#popup = new main_popup.Popup({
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
					initialFocus: ['select:enabled', 'button[type="submit"]', 'first-tabbable']
				},
				events: {
					onClose: () => {
						this.#options.onClose?.();
					},
					onDestroy: () => {
						if (!this.#isDestroyed) {
							this.destroy();
						}
					}
				}
			});
			this.#app = ui_vue3.BitrixVue.createApp(ResumeForm, {
				idPrefix: popupId,
				initialChoice: this.#options.choice ?? null,
				initialLocked: this.#options.isChoiceLocked === true,
				initialFailureReason: this.#options.failureReason ?? null,
				submit: choice => this.#submit(choice),
				cancel: () => this.close()
			});
			this.#app.mount(container);
			return this.#popup;
		}
		async #submit(choice) {
			const result = await this.#options.onSubmit(choice);
			if (result.status === ResumeSubmitStatus.done && !this.#isDestroyed) {
				this.close();
			}
			return result;
		}
	}

	exports.ResumeDialog = ResumeDialog;
	exports.ResumeFailureReason = ResumeFailureReason;
	exports.ResumeSubmitStatus = ResumeSubmitStatus;

})(this.BX.Vote.Component = this.BX.Vote.Component || {}, BX, BX.Main, BX.Main, BX.Vue3, BX.Vue3.Components, BX.Vote.Component.Deadline);
//# sourceMappingURL=resume-dialog.bundle.js.map
