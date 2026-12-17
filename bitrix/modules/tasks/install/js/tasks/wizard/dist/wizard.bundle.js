/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, ui_buttons, ui_system_tooltip) {
	'use strict';

	class Wizard {
		#params;
		#layout;
		#steps;
		#container;
		#destroyed = false;
		#isContinuing = false;
		#bindings = [];
		#popupHandlers = [];
		#observers = [];
		#hintMarker = `tasks-wizard-${main_core.Text.getRandom()}`;
		#hints = new Map();
		#hintObserver;
		constructor(params) {
			this.#params = params;
			this.#steps = params.steps;
			this.#layout = {};
		}
		render() {
			if (this.#container || this.#destroyed) {
				return this.#container;
			}
			const wrap = main_core.Tag.render`
			<div class="tasks-wizard__container tasks-wizard__scope">
				${this.#renderStepHeader(this.#steps)}
				${this.#renderStepContainer(this.#steps)}
			</div>
		`;
			this.#container = wrap;
			this.#openStep(this.#steps[0], false);
			return wrap;
		}
		getCurrentStep() {
			return this.#steps[this.getCurrentStepIndex()];
		}
		update() {
			if (!this.#destroyed && this.#container) {
				this.#updateStepsAvailability();
			}
		}
		openStep(stepId, focusTarget) {
			this.#openStep(this.#steps.find(step => step.id === stepId), true, focusTarget);
		}
		getStepHeading(stepId) {
			return this.#destroyed ? null : this.#steps.find(step => step.id === stepId)?.headingNode ?? null;
		}
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			this.#popupHandlers.forEach(handler => main_core_events.EventEmitter.unsubscribe('BX.Main.Popup:onInit', handler));
			this.#popupHandlers = [];
			this.#observers.forEach(observer => observer.disconnect());
			this.#observers = [];
			this.#bindings.forEach(({
				node,
				event,
				handler
			}) => main_core.Event.unbind(node, event, handler));
			this.#bindings = [];
			this.#hintObserver?.disconnect();
			this.#hintObserver = null;
			this.#hints.forEach(({
				tooltip,
				hadMarker,
				marker
			}, node) => {
				tooltip.destroy();
				if (node.getAttribute('data-hint-init') === this.#hintMarker) {
					main_core.Dom.attr(node, 'data-hint-init', hadMarker ? marker : null);
				}
			});
			this.#hints.clear();
			[this.#layout.backButton, this.#layout.cancelButton, this.#layout.continueButton].forEach(button => button?.unbindEvent('click'));
		}
		#bind(node, event, handler) {
			main_core.Event.bind(node, event, handler);
			this.#bindings.push({
				node,
				event,
				handler
			});
		}
		initHints() {
			if (this.#destroyed || !this.#container) {
				return;
			}
			for (const node of this.#container.querySelectorAll('[data-hint]')) {
				if (this.#hints.has(node) || node.getAttribute('data-hint-init')) {
					continue;
				}
				const content = node.getAttribute('data-hint').trim();
				if (content === '') {
					continue;
				}
				const hadMarker = node.hasAttribute('data-hint-init');
				const marker = node.getAttribute('data-hint-init');
				const html = node.hasAttribute('data-hint-html');
				main_core.Dom.attr(node, 'data-hint-init', this.#hintMarker);
				const tooltip = new ui_system_tooltip.Tooltip({
					target: node,
					content: html ? content.replaceAll(/\r?\n/g, '<br>') : content,
					html,
					position: ui_system_tooltip.TooltipPosition.Bottom,
					trigger: [ui_system_tooltip.TooltipTrigger.Hover, ui_system_tooltip.TooltipTrigger.Focus],
					events: {
						onShow: event => {
							if (this.#destroyed || !node.getAttribute('data-hint')?.trim() || node.getAttribute('data-hint-init') !== this.#hintMarker) {
								event.getTarget().hide();
							}
						}
					}
				});
				this.#hints.set(node, {
					tooltip,
					hadMarker,
					marker
				});
			}
			if (!this.#hintObserver) {
				this.#hintObserver = new MutationObserver(mutations => {
					if (this.#destroyed) {
						return;
					}
					mutations.forEach(({
						target
					}) => {
						if (!target.getAttribute('data-hint')?.trim()) {
							this.#hints.get(target)?.tooltip.hide();
						}
					});
				});
				this.#hintObserver.observe(this.#container, {
					subtree: true,
					attributes: true,
					attributeFilter: ['data-hint']
				});
			}
		}
		hideHints() {
			this.#hints.forEach(({
				tooltip
			}) => tooltip.hide());
		}
		#getPreviousStep() {
			return this.#steps[this.getCurrentStepIndex() - 1];
		}
		#updateStepsAvailability() {
			let isAvailable = true;
			for (const step of this.#steps) {
				main_core.Dom.attr(step.titleNode, 'aria-disabled', String(!isAvailable));
				if (isAvailable) {
					main_core.Dom.removeClass(step.titleNode, '--unavailable');
				} else {
					main_core.Dom.addClass(step.titleNode, '--unavailable');
				}
				const isStepUnavailable = main_core.Type.isFunction(step.isFilled) && !step.isFilled();
				isAvailable = isAvailable && !isStepUnavailable;
				if (step.selected) {
					this.#layout.continueButton.setState(isAvailable ? null : ui_buttons.ButtonState.DISABLED);
				}
			}
			this.#layout.finishButton.setState(isAvailable ? null : ui_buttons.ButtonState.DISABLED);
			if (this.#layout.saveChangesButton) {
				this.#layout.saveChangesButton.setState(isAvailable ? null : ui_buttons.ButtonState.DISABLED);
			}
		}
		getCurrentStepIndex() {
			for (const [index, step] of this.#steps.entries()) {
				if (step.selected) {
					return index;
				}
			}
			return 0;
		}
		#renderStepHeader(steps) {
			const firstSteps = steps.slice(0, -1);
			const lastStep = steps.slice(-1)[0];
			return main_core.Tag.render`
			<div class="tasks-wizard__step_header">
				${firstSteps.map(step => this.#renderStepTitle(step, false))}
				${this.#renderStepTitle(lastStep, true)}
			</div>
		`;
		}
		#renderStepTitle(step, isLast) {
			const arrow = isLast ? null : main_core.Tag.render`
			<div class="ui-icon-set --chevron-right" style="--ui-icon-set__icon-size: 15px;"></div>
		`;
			step.titleNode = main_core.Tag.render`
			<button
				type="button"
				class="tasks-wizard__step_name ${step.selected ? '--selected' : ''}"
				data-id="tasks-wizard-step-${step.id}"
			>${main_core.Text.encode(step.title)}</button>
		`;
			this.#bind(step.titleNode, 'click', () => this.#requestStep(step));
			return main_core.Tag.render`
			<span class="tasks-wizard__step_name-container">
				${step.titleNode}
				${arrow}
			</span>
		`;
		}
		#renderStepContainer(steps) {
			return main_core.Tag.render`
			<div class="tasks-wizard__step_container">
				${steps.map(step => this.#renderStep(step))}
				${this.#renderButtonsContainer()}
			</div>
		`;
		}
		#renderButtonsContainer() {
			return main_core.Tag.render`
			<div class="tasks-wizard__step_buttons-container">
				${this.#renderBackButton()}
				${this.#renderCancelButton()}
				${this.#renderContinueButton()}
				${this.#renderFinishButton()}
				${this.#renderSaveChangesButton()}
				${this.#renderArticle()}
			</div>
		`;
		}
		#renderArticle() {
			if (!main_core.Type.isNumber(this.#params.article)) {
				return '';
			}
			const article = main_core.Tag.render`
			<button type="button" class="tasks-wizard__article">
				<span class="ui-icon-set --help"></span>
				${main_core.Loc.getMessage('TASKS_WIZARD_HELP')}
			</button>
		`;
			this.#bind(article, 'click', this.#openHelpDesk.bind(this));
			return article;
		}
		#openHelpDesk() {
			if (this.#destroyed) {
				return;
			}
			top.BX.Helper.show(`redirect=detail&code=${this.#params.article}`);
		}
		#renderStep(stepOptions) {
			const step = stepOptions;
			const fadeTop = main_core.Tag.render`
			<div class="tasks-wizard__step_fade --top"></div>
		`;
			const fadeBottom = main_core.Tag.render`
			<div class="tasks-wizard__step_fade"></div>
		`;
			step.headingNode = main_core.Tag.render`
			<h2 class="tasks-wizard__step_heading" tabindex="-1">${main_core.Text.encode(step.title)}</h2>
		`;
			step.node = main_core.Tag.render`
			<div class="tasks-wizard__step ${step.selected ? '--selected' : ''}">
				${fadeTop}
				${step.headingNode}
				${step.content}
				${fadeBottom}
			</div>
		`;
			const observer = new IntersectionObserver(() => {
				if (!this.#destroyed && step.node.offsetWidth > 0) {
					this.#updateFade(step.node, fadeTop, fadeBottom);
					observer.disconnect();
				}
			});
			this.#observers.push(observer);
			observer.observe(step.node);
			this.#bind(step.node, 'scroll', () => this.#updateFade(step.node, fadeTop, fadeBottom));
			this.#subscribeToPopupInit(step.node);
			return step.node;
		}
		#subscribeToPopupInit(stepContainer) {
			const handler = event => {
				const data = event.getCompatData();
				const bindElement = data[1];
				const params = data[2];
				if (!this.#destroyed && main_core.Type.isDomNode(bindElement) && stepContainer.contains(bindElement)) {
					params.targetContainer = stepContainer;
				}
			};
			this.#popupHandlers.push(handler);
			main_core_events.EventEmitter.subscribe('BX.Main.Popup:onInit', handler);
		}
		#updateFade(container, fadeTop, fadeBottom) {
			if (this.#destroyed) {
				return;
			}
			const scrollTop = container.scrollTop;
			const maxScroll = container.scrollHeight - container.offsetHeight;
			const scrolledToBottom = Math.abs(scrollTop - maxScroll) < 1;
			if (scrollTop === 0) {
				main_core.Dom.removeClass(fadeTop, '--show');
			} else {
				main_core.Dom.addClass(fadeTop, '--show');
			}
			if (scrolledToBottom) {
				main_core.Dom.removeClass(fadeBottom, '--show');
			} else {
				main_core.Dom.addClass(fadeBottom, '--show');
			}
		}
		#renderBackButton() {
			this.#layout.backButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('TASKS_FLOW_EDIT_FORM_BACK'),
				color: ui_buttons.Button.Color.LIGHT_BORDER,
				round: true,
				size: BX.UI.Button.Size.LARGE,
				onclick: () => {
					this.#openStep(this.#getPreviousStep());
				}
			});
			this.#layout.backButton.setDataSet({
				id: 'tasks-wizard-flow-back'
			});
			return this.#layout.backButton.render();
		}
		#renderCancelButton() {
			this.#layout.cancelButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('TASKS_FLOW_EDIT_FORM_CANCEL'),
				color: ui_buttons.Button.Color.LIGHT_BORDER,
				round: true,
				size: BX.UI.Button.Size.LARGE,
				onclick: () => this.#params.onCancel()
			});
			this.#layout.cancelButton.setDataSet({
				id: 'tasks-wizard-flow-cancel'
			});
			return this.#layout.cancelButton.render();
		}
		#renderContinueButton() {
			this.#layout.continueButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('TASKS_FLOW_EDIT_FORM_CONTINUE'),
				color: ui_buttons.Button.Color.LIGHT_BORDER,
				round: true,
				size: BX.UI.Button.Size.LARGE,
				onclick: this.#onContinueButtonClickHandler.bind(this)
			});
			this.#layout.continueButton.setDataSet({
				id: 'tasks-wizard-flow-continue'
			});
			return this.#layout.continueButton.render();
		}
		async #onContinueButtonClickHandler() {
			if (this.#destroyed || this.#isContinuing) {
				return;
			}
			this.#updateStepsAvailability();
			if (this.#layout.continueButton.getState() === ui_buttons.ButtonState.DISABLED) {
				this.#params.onDisabledContinueButtonClick?.();
				return;
			}
			await this.#requestStep(this.#steps[this.getCurrentStepIndex() + 1], {
				byContinueButton: true
			});
		}
		async #requestStep(step, {
			byContinueButton = false
		} = {}) {
			if (this.#destroyed || !step || !this.#isStepAvailable(step)) {
				return;
			}
			const current = this.getCurrentStep();
			const isForward = this.#steps.indexOf(step) > this.getCurrentStepIndex();
			// A step left while the veto is pending discards its result, so only moving forward waits for it.
			if (isForward && this.#isContinuing) {
				return;
			}
			if (isForward && main_core.Type.isFunction(this.#params.onContinueHandler)) {
				this.#isContinuing = true;
				try {
					const canContinue = await this.#params.onContinueHandler({
						byContinueButton
					});
					if (!canContinue || this.#destroyed || this.getCurrentStep() !== current) {
						return;
					}
				} finally {
					this.#isContinuing = false;
				}
			}
			this.#openStep(step);
		}
		#isStepAvailable(target) {
			for (const step of this.#steps) {
				if (step === target) {
					return true;
				}
				if (main_core.Type.isFunction(step.isFilled) && !step.isFilled()) {
					return false;
				}
			}
			return false;
		}
		#renderFinishButton() {
			this.#layout.finishButton = this.#params.finishButton;
			this.#layout.finishButton?.setDataSet({
				id: 'tasks-wizard-flow-finish'
			});
			return this.#layout.finishButton.render();
		}
		#renderSaveChangesButton() {
			this.#layout.saveChangesButton = this.#params.saveChangesButton;
			this.#layout.saveChangesButton?.setDataSet({
				id: 'tasks-wizard-flow-save'
			});
			return this.#layout.saveChangesButton?.render();
		}
		#openStep(currentStep, moveFocus = true, focusTarget = null) {
			if (this.#destroyed || !currentStep || !currentStep.node || !this.#isStepAvailable(currentStep)) {
				return;
			}
			const index = this.#steps.findIndex(step => step.id === currentStep.id);
			this.hideHints();
			this.#steps.forEach(step => {
				step.selected = false;
				main_core.Dom.attr(step.titleNode, 'aria-current', null);
				main_core.Dom.removeClass(step.titleNode, '--selected');
				main_core.Dom.removeClass(step.node, '--selected');
			});
			currentStep.selected = true;
			main_core.Dom.attr(currentStep.titleNode, 'aria-current', 'step');
			main_core.Dom.addClass(currentStep.titleNode, '--selected');
			main_core.Dom.addClass(currentStep.node, '--selected');
			main_core.Dom.style(this.#layout.finishButton.getContainer(), 'display', 'none');
			main_core.Dom.style(this.#layout.continueButton.getContainer(), 'display', '');
			if (this.#layout.saveChangesButton) {
				main_core.Dom.style(this.#layout.saveChangesButton.getContainer(), 'display', '');
			}
			if (index === this.#steps.length - 1) {
				main_core.Dom.style(this.#layout.finishButton.getContainer(), 'display', '');
				main_core.Dom.style(this.#layout.continueButton.getContainer(), 'display', 'none');
				if (this.#layout.saveChangesButton) {
					main_core.Dom.style(this.#layout.saveChangesButton.getContainer(), 'display', 'none');
				}
			}
			if (index > 0) {
				main_core.Dom.style(this.#layout.backButton.getContainer(), 'display', '');
				main_core.Dom.style(this.#layout.cancelButton.getContainer(), 'display', 'none');
			} else {
				main_core.Dom.style(this.#layout.backButton.getContainer(), 'display', 'none');
				main_core.Dom.style(this.#layout.cancelButton.getContainer(), 'display', '');
			}
			this.#updateStepsAvailability();
			if (moveFocus) {
				const target = this.#isFocusTarget(currentStep, focusTarget) ? focusTarget : currentStep.headingNode;
				target.focus({
					preventScroll: true
				});
				// The step scrolls on its own and keeps its offset: the focused target has to be brought into view.
				target.scrollIntoView({
					block: 'nearest',
					inline: 'nearest'
				});
			}
		}

		// The same availability EditForm requires from a target of the current step; keep both identical.
		#isFocusTarget(step, target) {
			return main_core.Type.isDomNode(target) && target.isConnected && step.node.contains(target) && !target.closest('[inert], [hidden]') && !target.matches(':disabled, [aria-disabled="true"]') && (target.tabIndex >= 0 || target.hasAttribute('tabindex')) && target.getClientRects().length > 0;
		}
	}

	exports.Wizard = Wizard;

})(this.BX.Tasks = this.BX.Tasks || {}, BX, BX.Event, BX.UI, BX.UI.System.Tooltip);
//# sourceMappingURL=wizard.bundle.js.map
