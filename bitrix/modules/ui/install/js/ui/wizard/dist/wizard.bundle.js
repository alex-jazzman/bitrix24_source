/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core) {
	'use strict';

	class Wizard {
		#metadata;
		#order;
		#options;
		#stepIndex;
		#stepNode;
		#stages;
		#navigationButtons;
		#isCompletingStep = false;
		constructor(metadata = {}, options = {}) {
			this.#metadata = metadata;
			this.#options = options;
			this.#order = Object.keys(metadata);
			this.#stepIndex = 0;
			this.#stepNode = main_core.Tag.render`<div class="sign-wizard__step"></div>`;
			this.#stages = new Map();
			this.#navigationButtons = this.#createNavigationButtons();
		}
		#createNavigationButtons() {
			const classList = ['ui-btn', 'ui-btn-lg', 'ui-btn-round', 'sign-wizard__footer_button'];
			const {
				back = {},
				next = {},
				complete = {},
				cancel = {},
				swapButtons = false
			} = this.#options ?? {};
			const {
				title: completeTitle,
				onComplete,
				className: completeClassName
			} = complete;
			const {
				title: cancelTitle,
				onCancel,
				className: cancelClassName
			} = cancel;
			const backClassList = (back.className ?? '').split(' ');
			const nextClassList = (next.className ?? '').split(' ');
			const completeClassList = (completeClassName ?? '').split(' ');
			const cancelClassList = (cancelClassName ?? '').split(' ');
			const backButton = {
				id: 'back',
				title: main_core.Loc.getMessage('SIGN_WIZARD_FOOTER_BUTTON_BACK'),
				method: () => this.#onPrevStep(),
				buttonClassList: [...classList, ...backClassList]
			};
			const cancelButton = {
				id: 'cancel',
				title: cancelTitle ?? main_core.Loc.getMessage('SIGN_WIZARD_FOOTER_BUTTON_CANCEL'),
				method: () => onCancel?.(),
				buttonClassList: [...classList, ...cancelClassList]
			};
			const buttons = [{
				id: 'next',
				title: main_core.Loc.getMessage('SIGN_WIZARD_FOOTER_BUTTON_NEXT'),
				method: () => this.#onNextStep(),
				buttonClassList: [...classList, ...nextClassList]
			}, {
				id: 'complete',
				title: completeTitle ?? main_core.Loc.getMessage('SIGN_WIZARD_FOOTER_BUTTON_COMPLETE'),
				method: async () => {
					const completed = await this.#tryCompleteStep('complete');
					if (completed && onComplete) {
						onComplete();
					}
				},
				buttonClassList: [...classList, ...completeClassList]
			}];
			if (Object.keys(cancel).length > 0) {
				buttons.push(cancelButton);
			}
			if (swapButtons) {
				buttons.push(backButton);
			} else {
				buttons.unshift(backButton);
			}
			return buttons.reduce((acc, button) => {
				const {
					title,
					method,
					buttonClassList,
					id
				} = button;
				const encodedTitle = main_core.Text.encode(title ?? '');
				const node = main_core.Tag.render`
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
		#createStages() {
			const entries = Object.entries(this.#metadata);
			const stages = new Map();
			entries.forEach(([stepName, step]) => {
				const stage = main_core.Tag.render`
				<span class="sign-wizard__stages_item">
					${main_core.Text.encode(step.title)}
				</span>
			`;
				stages.set(stepName, stage);
			});
			return stages;
		}
		#onPrevStep() {
			if (this.#isCompletingStep) {
				return;
			}
			this.#stepIndex -= 1;
			this.moveOnStep(this.#stepIndex);
		}
		async #tryCompleteStep(buttonId = 'next') {
			const stepName = this.#order[this.#stepIndex];
			const {
				beforeCompletion
			} = this.#metadata[stepName] ?? {};
			if (this.#isCompletingStep) {
				return false;
			}
			const stepIndex = this.#stepIndex;
			this.#isCompletingStep = true;
			this.toggleBtnLoadingState(buttonId, true);
			try {
				const completed = (await beforeCompletion?.()) ?? true;
				return completed && stepIndex === this.#stepIndex;
			} finally {
				this.#isCompletingStep = false;
				this.toggleBtnLoadingState(buttonId, false);
			}
		}
		async #onNextStep() {
			const completed = await this.#tryCompleteStep();
			if (completed) {
				this.#stepIndex += 1;
				this.moveOnStep(this.#stepIndex);
			}
		}
		#getButtonsTitle() {
			const {
				back = {},
				next = {}
			} = this.#options ?? {};
			const stepName = this.#order[this.#stepIndex];
			const backTitle = back.titles?.[stepName] ?? main_core.Loc.getMessage('SIGN_WIZARD_FOOTER_BUTTON_BACK');
			const nextTitle = next.titles?.[stepName] ?? main_core.Loc.getMessage('SIGN_WIZARD_FOOTER_BUTTON_NEXT');
			return {
				backTitle,
				nextTitle
			};
		}
		#renderNavigationButtons() {
			const {
				back: backButton,
				next: nextButton,
				complete: completeButton,
				cancel: cancelButton
			} = this.#navigationButtons;
			const isFirstStep = this.#stepIndex === 0;
			const isLastStep = this.#stepIndex + 1 === this.#order.length;
			main_core.Dom.removeClass(backButton, '--hide');
			main_core.Dom.removeClass(nextButton, '--hide');
			main_core.Dom.addClass(completeButton, '--hide');
			const {
				nextTitle,
				backTitle
			} = this.#getButtonsTitle();
			backButton.textContent = backTitle ?? '';
			backButton.title = backTitle ?? '';
			nextButton.textContent = nextTitle ?? '';
			nextButton.title = nextTitle ?? '';
			if (isFirstStep) {
				main_core.Dom.addClass(backButton, '--hide');
			}
			if (isLastStep) {
				main_core.Dom.addClass(nextButton, '--hide');
				main_core.Dom.removeClass(completeButton, '--hide');
			}
			if (cancelButton) {
				if (isFirstStep) {
					main_core.Dom.removeClass(cancelButton, '--hide');
				} else {
					main_core.Dom.addClass(cancelButton, '--hide');
				}
			}
		}
		#renderActiveStage() {
			this.#stages.forEach(stageNode => {
				main_core.Dom.removeClass(stageNode, '--active');
			});
			const stepName = this.#order[this.#stepIndex];
			const stageNode = this.#stages.get(stepName);
			main_core.Dom.addClass(stageNode, '--active');
		}
		#renderStep() {
			const stepName = this.#order[this.#stepIndex];
			const stepMetaData = this.#metadata[stepName];
			const {
				content,
				events: stepEvents
			} = stepMetaData ?? {};
			if (!content) {
				main_core.Dom.clean(this.#stepNode);
				return;
			}
			if (main_core.Type.isFunction(stepEvents?.onBeforeRenderStep)) {
				try {
					stepEvents.onBeforeRenderStep();
				} catch (e) {
					console.error('Error onBeforeRenderStep', e);
				}
			}
			main_core.Dom.clean(this.#stepNode);
			if (main_core.Type.isArray(content)) {
				content.forEach(node => main_core.Dom.append(node, this.#stepNode));
			} else {
				main_core.Dom.append(content, this.#stepNode);
			}
		}
		getLayout() {
			this.#stages = this.#createStages();
			const content = main_core.Tag.render`
			<div class="sign-wizard__content">
				<div class="sign-wizard__stages">
					${[...this.#stages.values()]}
				</div>
				${this.#stepNode}
			</div>
		`;
			const footer = main_core.Tag.render`
			<div class="sign-wizard__footer">
				${Object.values(this.#navigationButtons)}
			</div>
		`;
			return main_core.Tag.render`
			<div class="sign-wizard__scope sign-wizard">
				${content}
				${footer}
			</div>
		`;
		}
		moveOnStep(step) {
			this.#stepIndex = step;
			this.#renderActiveStage();
			this.#renderNavigationButtons();
			this.#renderStep();
		}
		toggleBtnLoadingState(buttonId, loading) {
			const button = this.#navigationButtons[buttonId];
			if (loading) {
				main_core.Dom.addClass(button, 'ui-btn-wait');
			} else {
				main_core.Dom.removeClass(button, 'ui-btn-wait');
			}
		}
		toggleBtnActiveState(buttonId, shouldDisable) {
			const button = this.#navigationButtons[buttonId];
			if (shouldDisable) {
				main_core.Dom.addClass(button, 'ui-btn-disabled');
				main_core.Dom.attr(button, 'aria-disabled', 'true');
			} else {
				main_core.Dom.removeClass(button, 'ui-btn-disabled');
				main_core.Dom.attr(button, 'aria-disabled', null);
			}
		}
	}

	exports.Wizard = Wizard;

})(this.BX.Ui = this.BX.Ui || {}, BX);
//# sourceMappingURL=wizard.bundle.js.map
