/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
(function (exports, main_core, ui_system_checkbox, ui_system_input, sign_v2_b2e_representativeSelector, sign_type) {
	'use strict';

	const errorClass = '--error';
	const requiredClass = '--required';
	class ResponsibleParty {
		#selector;
		#taskCheckbox;
		#deadlineInput;
		#taskEnabled = false;
		#container;
		#title;
		#selectorContainer;
		#deadline;
		#error = null;
		constructor(options = {}) {
			this.#selector = new sign_v2_b2e_representativeSelector.RepresentativeSelector({
				roleEnabled: true,
				isDescriptionVisible: false,
				isMenuButtonVisible: false,
				excludedEntityList: [],
				context: options.context ?? 'sign_b2e_responsible_party_selector',
				onSelect: () => this.#hideError(),
				onDelete: () => {},
				onHide: () => {}
			});
			this.#taskCheckbox = new ui_system_checkbox.Checkbox({
				size: ui_system_checkbox.CheckboxSize.Md,
				attributes: {
					id: `sign-b2e-responsible-party-task-${main_core.Text.getRandom()}`
				},
				onChange: ({
					checked
				}) => this.#setTaskEnabled(checked)
			});
			this.#deadlineInput = new ui_system_input.Input({
				type: 'number',
				size: ui_system_input.InputSize.Md,
				label: main_core.Loc.getMessage('SIGN_B2E_RESPONSIBLE_PARTY_DEADLINE_LABEL') ?? '',
				dataTestId: 'sign-b2e-responsible-party-deadline-input'
			});
			this.#title = main_core.Tag.render`
			<p class="sign-b2e-settings__item_title sign-b2e-responsible-party__title">
				${main_core.Loc.getMessage('SIGN_B2E_RESPONSIBLE_PARTY_TITLE')}
			</p>
		`;
			this.#selectorContainer = main_core.Tag.render`
			<div class="sign-b2e-responsible-party__selector">
				${this.#selector.getLayout()}
			</div>
		`;
			this.#deadline = this.#renderDeadline();
			this.#container = this.#render();
			this.#refreshTaskState();
		}
		getLayout() {
			return this.#container;
		}
		#render() {
			return main_core.Tag.render`
			<div class="sign-b2e-settings__item --responsible" data-testid="sign-b2e-responsible-party">
				${this.#title}
				${this.#selectorContainer}
				<p class="sign-b2e-responsible-party__description">
					${main_core.Loc.getMessage('SIGN_B2E_RESPONSIBLE_PARTY_DESCRIPTION')}
				</p>
				${this.#renderTask()}
				${this.#deadline}
			</div>
		`;
		}
		load(value) {
			if (main_core.Type.isInteger(value.entityId) && value.entityId > 0) {
				this.#selector.load(value.entityId, value.entityType ?? sign_type.EntityType.USER);
			}
			const taskDeadlineDays = this.#normalizeDeadline(value.taskDeadlineDays);
			this.#deadlineInput.setValue(main_core.Type.isNull(taskDeadlineDays) ? '' : String(taskDeadlineDays));
			this.#taskCheckbox.setChecked(value.taskEnabled === true);
			this.#setTaskEnabled(value.taskEnabled === true);
		}
		reset() {
			this.#selector.onSelectorItemDeselectedHandler();
			this.#deadlineInput.setValue('');
			this.#taskCheckbox.setChecked(false);
			this.#setTaskEnabled(false);
		}
		getValue() {
			const entityId = this.#selector.getRepresentativeId();
			const isSelected = main_core.Type.isInteger(entityId) && entityId > 0;
			return {
				entityType: isSelected ? this.#selector.getRepresentativeItemType() : null,
				entityId: isSelected ? entityId : null,
				taskEnabled: this.#taskEnabled,
				taskDeadlineDays: this.#normalizeDeadline(this.#deadlineInput.getValue())
			};
		}
		validate() {
			const isValid = !this.#taskEnabled || main_core.Type.isInteger(this.getValue().entityId);
			if (isValid) {
				this.#hideError();
			} else {
				this.#showError();
			}
			return isValid;
		}
		#renderTask() {
			const checkboxLayout = this.#taskCheckbox.render();
			const checkboxId = checkboxLayout.querySelector('input')?.id ?? '';
			return main_core.Tag.render`
			<div class="sign-b2e-responsible-party__task" data-testid="sign-b2e-responsible-party-task">
				<div class="sign-b2e-responsible-party__task-control">
					${checkboxLayout}
					<label class="sign-b2e-responsible-party__task-label" for="${checkboxId}">
						${main_core.Loc.getMessage('SIGN_B2E_RESPONSIBLE_PARTY_TASK_LABEL')}
					</label>
				</div>
				<p class="sign-b2e-responsible-party__description">
					${main_core.Loc.getMessage('SIGN_B2E_RESPONSIBLE_PARTY_TASK_DESCRIPTION')}
				</p>
			</div>
		`;
		}
		#renderDeadline() {
			return main_core.Tag.render`
			<div class="sign-b2e-responsible-party__deadline" data-testid="sign-b2e-responsible-party-deadline">
				<div class="sign-b2e-responsible-party__deadline-field">
					${this.#deadlineInput.render()}
				</div>
				<p class="sign-b2e-responsible-party__description">
					${main_core.Loc.getMessage('SIGN_B2E_RESPONSIBLE_PARTY_DEADLINE_HINT')}
				</p>
			</div>
		`;
		}
		#setTaskEnabled(taskEnabled) {
			this.#taskEnabled = taskEnabled;
			if (!taskEnabled) {
				this.#hideError();
			}
			this.#refreshTaskState();
		}
		#refreshTaskState() {
			this.#deadline.hidden = !this.#taskEnabled;
			if (this.#taskEnabled) {
				main_core.Dom.addClass(this.#title, requiredClass);
			} else {
				main_core.Dom.removeClass(this.#title, requiredClass);
			}
		}
		#showError() {
			if (this.#error) {
				return;
			}
			this.#error = main_core.Tag.render`
			<p class="sign-b2e-responsible-party__error" data-testid="sign-b2e-responsible-party-error">
				${main_core.Loc.getMessage('SIGN_B2E_RESPONSIBLE_PARTY_ERROR_EMPTY')}
			</p>
		`;
			main_core.Dom.addClass(this.#selectorContainer, errorClass);
			main_core.Dom.insertAfter(this.#error, this.#selectorContainer);
		}
		#hideError() {
			if (!this.#error) {
				return;
			}
			main_core.Dom.removeClass(this.#selectorContainer, errorClass);
			main_core.Dom.remove(this.#error);
			this.#error = null;
		}
		#normalizeDeadline(value) {
			const days = Number.parseInt(String(value ?? ''), 10);
			return Number.isInteger(days) && days > 0 ? days : null;
		}
	}

	exports.ResponsibleParty = ResponsibleParty;

})(this.BX.Sign.V2.B2e = this.BX.Sign.V2.B2e || {}, BX, BX.UI.System.Checkbox, BX.UI.System.Input, BX.Sign.V2.B2e, BX.Sign);
//# sourceMappingURL=responsible-party.bundle.js.map
