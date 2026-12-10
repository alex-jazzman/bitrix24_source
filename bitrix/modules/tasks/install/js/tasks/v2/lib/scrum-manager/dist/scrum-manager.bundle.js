/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
(function (exports, main_core, main_popup, ui_a11y, tasks_v2_const) {
	'use strict';

	const DEFAULT_ACTION = 'complete';
	const POPUP_CONTAINER_SELECTOR = '.popup-window';
	// A menu opened from a menu: the chain of anchors is short and must never loop.
	const MAX_POPUP_NESTING = 5;
	class ScrumManager {
		#params;
		#action;
		#initiator;
		#initiatorPath;
		#taskStatus;
		#isParentScrumTask;
		constructor(params) {
			this.#params = params;
			// This boundary is the only place where a missing action means completion: the old
			// normalization inside TaskStatus.setState() still turns anything else into a renewal.
			this.#action = params.action === 'renew' ? 'renew' : DEFAULT_ACTION;
			// The initiator is read here, before the first await of the completion chain: by the
			// time the nested dialogs open, the answer is already lost. The footer of the card takes
			// its buttons out for the duration of the request, so the node handed over to TaskStatus
			// is usually detached already and carries its surface only as this recorded path.
			this.#initiator = captureInitiator();
			this.#initiatorPath = this.#initiator ? captureAncestors(this.#initiator) : undefined;
		}
		isScrum(groupType) {
			return groupType === tasks_v2_const.GroupType.Scrum;
		}
		async handleDodDisplay() {
			const taskStatus = await this.#getTaskStatus();
			this.#isParentScrumTask ??= await taskStatus.isParentScrumTask(this.#params.parentId);
			if (!this.#isParentScrumTask) {
				try {
					await taskStatus.showDod(this.#params.taskId);
					return true;
				} catch {
					return false;
				}
			}
			return true;
		}
		async handleParentState() {
			const taskStatus = await this.#getTaskStatus();
			this.#isParentScrumTask ??= await taskStatus.isParentScrumTask(this.#params.parentId);
			if (this.#isParentScrumTask) {
				void taskStatus.update();
			}
		}
		async #getTaskStatus() {
			const {
				TaskStatus
			} = await main_core.Runtime.loadExtension('tasks.scrum.task-status');
			this.#taskStatus ??= new TaskStatus({
				groupId: this.#params.groupId,
				parentTaskId: this.#params.parentId,
				taskId: this.#params.taskId,
				action: this.#action,
				initiator: this.#initiator,
				initiatorPath: this.#initiatorPath,
				performActionOnParentTask: true,
				completeWithChecklist: true
			});
			return this.#taskStatus;
		}
	}

	/**
	 * A control that opens a menu hands the focus to the popup, so the action starts while the active
	 * element is a node of that menu. Such a node dies with the popup and is worthless as an initiator:
	 * the operation belongs to the control the popup is bound to, and for the stage chip that control
	 * is the chip itself. An explicit null would tell TaskStatus that the caller owns the focus return,
	 * which is not true for this surface, so an unresolved anchor leaves the snapshot to TaskStatus.
	 */
	function captureInitiator() {
		const activeElement = ui_a11y.FocusNavigator.getActiveElement();
		if (activeElement === null) {
			return undefined;
		}
		if (activeElement.closest(POPUP_CONTAINER_SELECTOR) === null) {
			return activeElement;
		}
		return resolvePopupAnchor(activeElement) ?? undefined;
	}

	/**
	 * The ancestors of the initiator while it is still connected. TaskStatus reads the surface of the
	 * operation from them: it is created after the completion request, and by then a node taken out of
	 * the card footer has no ancestors of its own left. The order and the synchronous timing are the
	 * contract of the initiatorPath parameter, owned by TaskStatus.captureInitiator().
	 */
	function captureAncestors(node) {
		const ancestors = [];
		for (let parent = node.parentElement; parent !== null; parent = parent.parentElement) {
			ancestors.push(parent);
		}
		return ancestors;
	}
	function resolvePopupAnchor(node) {
		let anchor = null;
		let current = node;
		for (let depth = 0; depth < MAX_POPUP_NESTING; depth++) {
			const container = current.closest(POPUP_CONTAINER_SELECTOR);
			if (container === null) {
				break;
			}
			const bindElement = getPopupBindElement(container);
			if (!main_core.Type.isElementNode(bindElement) || bindElement === current) {
				break;
			}
			anchor = bindElement;
			current = bindElement;
		}
		return anchor;
	}
	function getPopupBindElement(container) {
		const popup = main_popup.PopupManager.getPopups().find(candidate => candidate.getPopupContainer() === container);

		// main.popup has no public getter for the element a popup is bound to; a missing field simply
		// leaves the initiator unresolved, and the snapshot goes back to TaskStatus.
		return popup ? popup.bindElement : null;
	}

	exports.ScrumManager = ScrumManager;

})(this.BX.Tasks.V2.Lib = this.BX.Tasks.V2.Lib || {}, BX, BX.Main, BX.UI.Accessibility, BX.Tasks.V2.Const);
//# sourceMappingURL=scrum-manager.bundle.js.map
