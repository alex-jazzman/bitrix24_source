/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, bizproc_types, ui_buttons, ui_iconSet_api_core) {
	'use strict';

	class TaskStatus {
		#status;
		constructor(rawStatus) {
			this.#status = rawStatus;
		}
		isWaiting() {
			return this.#status === 0;
		}
		isYes() {
			return this.#status === 1;
		}
		isNo() {
			return this.#status === 2;
		}
		isOk() {
			return this.#status === 3;
		}
		isCancel() {
			return this.#status === 4;
		}
		isCustom() {
			return main_core.Type.isStringFilled(this.#status);
		}
		get name() {
			if (this.isCustom()) {
				return main_core.Text.encode(this.#status);
			}
			if (this.isYes()) {
				return main_core.Loc.getMessage('BIZPROC_TASK_STATUS_YES');
			}
			if (this.isNo() || this.isCancel()) {
				return main_core.Loc.getMessage('BIZPROC_TASK_STATUS_NO');
			}
			return main_core.Loc.getMessage('BIZPROC_TASK_STATUS_OK');
		}
	}

	class UserStatus extends TaskStatus {}

	// every palette of TASK_BUTTON_STYLES and the Air style that replaces it
	const AIR_STYLE_BY_PALETTE = new Map([['ui-btn-primary', ui_buttons.AirButtonStyle.FILLED], ['ui-btn-primary-dark', ui_buttons.AirButtonStyle.FILLED], ['ui-btn-success', ui_buttons.AirButtonStyle.FILLED_SUCCESS], ['ui-btn-success-light', ui_buttons.AirButtonStyle.FILLED_SUCCESS], ['ui-btn-danger', ui_buttons.AirButtonStyle.FILLED_ALERT], ['ui-btn-danger-dark', ui_buttons.AirButtonStyle.FILLED_ALERT], ['ui-btn-danger-light', ui_buttons.AirButtonStyle.TINTED_ALERT], ['ui-btn-secondary', ui_buttons.AirButtonStyle.TINTED], ['ui-btn-light', ui_buttons.AirButtonStyle.OUTLINE_NO_ACCENT], ['ui-btn-light-border', ui_buttons.AirButtonStyle.OUTLINE], ['ui-btn-link', ui_buttons.AirButtonStyle.PLAIN_ACCENT]]);
	const DELEGATE_AIR_STYLE = ui_buttons.AirButtonStyle.PLAIN;
	function taskButtonAirAppearance(button) {
		if (button.default === true) {
			return {
				style: ui_buttons.AirButtonStyle.OUTLINE_ACCENT_2,
				icon: null
			};
		}
		const paletteStyle = main_core.Type.isStringFilled(button.STYLE) ? AIR_STYLE_BY_PALETTE.get(button.STYLE) : null;
		if (paletteStyle) {
			return {
				style: paletteStyle,
				icon: null
			};
		}
		const targetStatus = new UserStatus(button.TARGET_USER_STATUS);
		if (targetStatus.isNo() || targetStatus.isCancel()) {
			return {
				style: ui_buttons.AirButtonStyle.OUTLINE,
				icon: ui_iconSet_api_core.Outline.CROSS_M
			};
		}
		return {
			style: ui_buttons.AirButtonStyle.FILLED,
			icon: ui_iconSet_api_core.Outline.CHECK_M
		};
	}

	// mirror of \Bitrix\Bizproc\Internal\Entity\Activity\TaskNode\ButtonStyle: the only palettes a node author may pick
	const TASK_BUTTON_STYLES = new Set(['ui-btn-primary', 'ui-btn-primary-dark', 'ui-btn-secondary', 'ui-btn-success', 'ui-btn-success-light', 'ui-btn-danger', 'ui-btn-danger-dark', 'ui-btn-danger-light', 'ui-btn-light', 'ui-btn-light-border', 'ui-btn-link']);
	function taskButtonPaletteClass(button) {
		if (main_core.Type.isStringFilled(button.STYLE) && TASK_BUTTON_STYLES.has(button.STYLE)) {
			return button.STYLE;
		}
		const targetStatus = new UserStatus(button.TARGET_USER_STATUS);
		return targetStatus.isNo() || targetStatus.isCancel() ? 'ui-btn-light-border' : 'ui-btn-success';
	}

	class InlineTaskView {
		#task;
		#responsibleUser;
		#useAirDesign;
		#onDefaultButtonClick;
		constructor(options) {
			this.#task = options.task;
			this.#useAirDesign = options.useAirDesign === true;
			this.#onDefaultButtonClick = main_core.Type.isFunction(options.onDefaultButtonClick) ? options.onDefaultButtonClick : null;
			this.setResponsibleUser(options.responsibleUser);
		}
		setResponsibleUser(userId) {
			if (main_core.Type.isNumber(userId)) {
				this.#responsibleUser = this.#task.users.find(user => user.id === userId);
			}
			return this;
		}
		render() {
			if (this.#useAirDesign) {
				return this.#renderAir();
			}
			if (!this.#task.isInline()) {
				return this.#renderDefaultTaskButton();
			}
			if (main_core.Type.isArrayFilled(this.#task.controls.buttons)) {
				return this.#renderTaskButtons();
			}
			return null;
		}
		renderTaskAnchor() {
			return main_core.Tag.render`
			<a href="${main_core.Text.encode(this.#task.url || '#')}"></a>
		`;
		}
		#renderTaskButtons() {
			const buttonsPanel = main_core.Tag.render`<div class="bp-btn-panel-block"></div>`;
			const taskButtons = this.#task.controls.buttons;
			if (!main_core.Type.isArray(taskButtons)) {
				return buttonsPanel;
			}
			for (const button of taskButtons) {
				let renderedButton = null;
				if (!Object.hasOwn(button, 'default')) {
					renderedButton = this.#renderTaskButton(button);
				} else if (button.default === true) {
					renderedButton = this.#renderDefaultTaskButton();
				}
				if (main_core.Type.isDomNode(renderedButton)) {
					main_core.Dom.append(renderedButton, buttonsPanel);
				}
			}
			return buttonsPanel;
		}
		#renderTaskButton(button) {
			const paletteClass = taskButtonPaletteClass(button);
			const encodedText = main_core.Text.encode(button.TEXT);
			const renderedButton = main_core.Tag.render`
			<div
				class="ui-btn ui-btn-round ui-btn-xs ui-btn-no-caps ${paletteClass}"
				title="${encodedText}"
			>
				<div class="ui-btn-text">${encodedText}</div>
			</div>
		`;
			if (main_core.Type.isFunction(button.onclick)) {
				main_core.Event.bind(renderedButton, 'click', button.onclick.bind(renderedButton));
			}
			return renderedButton;
		}
		#renderDefaultTaskButton() {
			const anchor = this.renderTaskAnchor();
			if (main_core.Type.isDomNode(anchor)) {
				main_core.Dom.addClass(anchor, ['ui-btn', 'ui-btn-primary', 'ui-btn-round', 'ui-btn-xs', 'ui-btn-no-caps']);
				const buttonText = main_core.Loc.getMessage('BIZPROC_TASK_DEFAULT_TASK_BUTTON');
				anchor.innerText = buttonText;
				return main_core.Tag.render`
				<div class="bp-btn-panel-block" title="${main_core.Text.encode(buttonText)}">
					${anchor}
				</div>
			`;
			}
			return null;
		}
		#renderAir() {
			if (!this.#task.isInline()) {
				return this.#renderAirPanel([this.#renderAirDefaultTaskButton()]);
			}
			const taskButtons = this.#task.controls.buttons;
			if (!main_core.Type.isArrayFilled(taskButtons)) {
				return null;
			}
			const renderedButtons = taskButtons.map(button => {
				if (!Object.hasOwn(button, 'default')) {
					return this.#renderAirTaskButton(button);
				}
				return button.default === true ? this.#renderAirDefaultTaskButton() : null;
			});
			return this.#renderAirPanel(renderedButtons.filter(button => main_core.Type.isDomNode(button)));
		}
		#renderAirPanel(buttons) {
			const buttonsPanel = main_core.Tag.render`<div class="bp-btn-panel-block --air"></div>`;
			for (const button of buttons) {
				main_core.Dom.append(button, buttonsPanel);
			}
			return buttonsPanel;
		}
		#renderAirTaskButton(button) {
			const {
				style,
				icon
			} = taskButtonAirAppearance(button);
			const text = main_core.Type.isString(button.TEXT) ? button.TEXT : '';
			return new ui_buttons.Button({
				useAirDesign: true,
				style,
				icon,
				size: ui_buttons.ButtonSize.EXTRA_SMALL,
				text,
				props: {
					type: 'button',
					title: text,
					'aria-label': text
				},
				// the handler sees the same context as on the legacy button: the node and the event
				onclick: main_core.Type.isFunction(button.onclick) ? (airButton, event) => button.onclick.call(airButton.getContainer(), event) : null
			}).render();
		}
		#renderAirDefaultTaskButton() {
			const text = main_core.Loc.getMessage('BIZPROC_TASK_DEFAULT_TASK_BUTTON');
			const onDefaultButtonClick = this.#onDefaultButtonClick;
			return new ui_buttons.Button({
				useAirDesign: true,
				...taskButtonAirAppearance({
					default: true
				}),
				size: ui_buttons.ButtonSize.EXTRA_SMALL,
				text,
				link: this.#task.url || '#',
				props: {
					title: text
				},
				// the caller opens the task its own way, the link stays for a new tab and the context menu
				onclick: onDefaultButtonClick ? (airButton, event) => {
					event.preventDefault();
					onDefaultButtonClick(event, airButton.getContainer());
				} : null
			}).render();
		}
	}

	class Task {
		#data;
		constructor(task) {
			this.#data = task;
		}
		get id() {
			return main_core.Type.isNumber(this.#data.id) ? this.#data.id : 0;
		}
		get name() {
			return main_core.Type.isString(this.#data.name) ? this.#data.name : '';
		}
		hasDescription() {
			return main_core.Type.isString(this.#data.description);
		}
		get description() {
			return this.hasDescription() ? this.#data.description : '';
		}
		hasUrl() {
			return main_core.Type.isStringFilled(this.#data.url);
		}
		get url() {
			return this.hasUrl() ? this.#data.url : '';
		}
		canShowInPopup() {
			return main_core.Type.isBoolean(this.#data.canShowInPopup) ? this.#data.canShowInPopup : false;
		}
		isResponsibleForTask(userId) {
			const responsibleUser = this.users.find(user => user.id === userId);
			return !main_core.Type.isNil(responsibleUser);
		}
		get users() {
			return main_core.Type.isArray(this.#data.users) ? this.#data.users.map(user => ({
				...user,
				status: new UserStatus(user.status)
			})) : [];
		}
		hasStatus() {
			return main_core.Type.isNumber(this.#data.status) || main_core.Type.isStringFilled(this.#data.status);
		}
		getStatus() {
			return new TaskStatus(this.hasStatus() ? this.#data.status : 0);
		}
		get modified() {
			return main_core.Type.isNumber(this.#data.modified) ? Math.max(this.#data.modified, 0) : 0;
		}
		hasControls() {
			return main_core.Type.isPlainObject(this.#data.controls);
		}
		get controls() {
			return this.hasControls() ? this.#data.controls : {};
		}
		get buttons() {
			if (this.hasControls() && main_core.Type.isArray(this.controls.buttons)) {
				return this.controls.buttons;
			}
			return [];
		}
		setControls(controls) {
			this.#data.controls = controls;
			return this;
		}
		setButtons(buttons) {
			if (!this.hasControls()) {
				this.#data.controls = {};
			}
			this.#data.controls.buttons = buttons;
			return this;
		}
		isCompleted() {
			return this.hasStatus() ? !this.getStatus().isWaiting() : false;
		}
		isInline() {
			return this.#data.isInline;
		}
	}

	exports.DELEGATE_AIR_STYLE = DELEGATE_AIR_STYLE;
	exports.InlineTaskView = InlineTaskView;
	exports.TASK_BUTTON_STYLES = TASK_BUTTON_STYLES;
	exports.Task = Task;
	exports.TaskStatus = TaskStatus;
	exports.UserStatus = UserStatus;
	exports.taskButtonAirAppearance = taskButtonAirAppearance;
	exports.taskButtonPaletteClass = taskButtonPaletteClass;

})(this.BX.Bizproc = this.BX.Bizproc || {}, BX, BX.Bizproc, BX.UI, BX.UI.IconSet);
//# sourceMappingURL=task.bundle.js.map
