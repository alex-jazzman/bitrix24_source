/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
this.BX.Sign.V2.Grid = this.BX.Sign.V2.Grid || {};
(function (exports, main_core, ui_buttons, ui_notification, ui_system_tooltip, sign_v2_grid_b2e_base) {
	'use strict';

	const SEND_REMINDER_MANUAL_BUTTON_ID = 'sign-document-list-remind-button';
	const SEND_REMINDER_MANUAL_MENU_ITEM_ID = 'sign-document-list-reminder-manual-action-%memberUid%';
	class Reminder extends sign_v2_grid_b2e_base.BaseGrid {
		#documentUid;
		#api = null;
		#running = false;
		#memberUidDisabledUntilMap = new Map();
		#unlockTimeout = null;
		#massActionDisabledUntil = 0;
		#subscribed = false;
		constructor(gridId, documentUid) {
			super(gridId);
			this.#documentUid = documentUid;
		}
		subscribeOnEvents() {
			if (this.#subscribed) {
				return;
			}
			this.subscribeOnGridEvents();
			main_core.Event.bind(document, 'pointerover', this.handleTooltipTrigger, {
				capture: true
			});
			main_core.Event.bind(document, 'focusin', this.handleTooltipTrigger, {
				capture: true
			});
			this.#subscribed = true;
		}
		handleTooltipTrigger = event => {
			const target = event.target;
			if (!main_core.Type.isElementNode(target)) {
				return;
			}
			const massActionButton = target.closest(`#${SEND_REMINDER_MANUAL_BUTTON_ID}`);
			if (massActionButton) {
				this.updateMassActionTooltip(massActionButton);
				return;
			}
			const singleActionButton = target.closest('[data-reminder-tooltip-target]');
			if (singleActionButton) {
				this.updateSingleActionTooltip(singleActionButton);
			}
		};
		updateMassActionTooltip(massActionButton) {
			let text = null;
			if (this.#running) {
				text = main_core.Loc.getMessage('SIGN_V2_GRID_REMINDER_IS_SENDING_HINT') ?? '';
			} else {
				const disabledUntil = this.#massActionDisabledUntil;
				text = disabledUntil === 0 ? null : this.getTextForTooltip(disabledUntil);
			}
			main_core.Dom.attr(massActionButton, 'data-ui-tooltip', text);
		}
		updateSingleActionTooltip(singleActionButton) {
			const uid = singleActionButton.dataset?.reminderManualMemberUid ?? null;
			if (!uid) {
				return;
			}
			let text = null;
			if (this.#running) {
				text = main_core.Loc.getMessage('SIGN_V2_GRID_REMINDER_IS_SENDING_HINT') ?? '';
			} else {
				const disabledUntil = this.#memberUidDisabledUntilMap.get(uid) ?? 0;
				text = disabledUntil === 0 ? null : this.getTextForTooltip(disabledUntil);
			}
			main_core.Dom.attr(singleActionButton, 'data-ui-tooltip', text);
		}
		async sendReminderOne(memberUid) {
			if (this.#running || this.isReminderManualDisabled(memberUid)) {
				return;
			}
			const row = this.getGridRowByMemberUid(memberUid);
			if (!row) {
				return;
			}
			const buttonNode = this.getDirectButton(row);
			let button = null;
			if (buttonNode) {
				button = ui_buttons.ButtonManager.createFromNode(buttonNode);
			}
			this.#running = true;
			if (button) {
				button.setWaiting(true);
			}
			try {
				const api = await this.getApi();
				const {
					all = 0,
					sent = 0,
					skipped = 0,
					failed = 0,
					disabledUntilByMemberUid = {}
				} = await api.sendReminder(this.#documentUid, [memberUid]);
				const message = this.prepareNotifyMsg(all, sent, skipped, failed);
				ui_notification.Center.notify({
					content: message,
					autoHideDelay: 4000
				});
				if (sent === 0 || all === 0) {
					this.reload();
					return;
				}
				if (sent === 1) {
					this.updateMemberUidDisabledUntilMap(disabledUntilByMemberUid);
				}
			} catch {
			} finally {
				button?.setWaiting(false);
				this.#running = false;
				this.syncWithGridState();
			}
		}
		async sendReminder() {
			if (this.#running) {
				return;
			}
			const {
				uids
			} = this.getSelection();
			if (uids.length <= 0) {
				this.syncWithGridState();
				return;
			}
			this.#running = true;
			this.setReminderControlsDisabled(true);
			try {
				const api = await this.getApi();
				const timeout = setTimeout(() => {
					this.sendSendingNotification(uids.length);
				}, 2000);
				let response = {};
				try {
					response = await api.sendReminder(this.#documentUid, uids);
				} finally {
					clearTimeout(timeout);
				}
				const {
					all = 0,
					sent = 0,
					skipped = 0,
					failed = 0,
					disabledUntilByMemberUid = {}
				} = response;
				const message = this.prepareNotifyMsg(all, sent, skipped, failed);
				ui_notification.Center.notify({
					content: message,
					autoHideDelay: 4000
				});
				if (sent === 0 || all === 0) {
					this.reload();
					return;
				}
				this.updateMemberUidDisabledUntilMap(disabledUntilByMemberUid);
				this.reload();
			} catch {
			} finally {
				this.setReminderControlsDisabled(false);
				this.#running = false;
				this.syncWithGridState();
			}
		}
		isReminderManualDisabled(memberUid) {
			const disabledUntil = this.#memberUidDisabledUntilMap.get(memberUid) ?? 0;
			const now = Math.floor(Date.now() / 1000);
			return disabledUntil > now;
		}
		updateMemberUidDisabledUntilMap(newMap) {
			for (const [uid, disabledUntil] of Object.entries(newMap)) {
				this.#memberUidDisabledUntilMap.set(uid, disabledUntil);
			}
		}
		async getApi() {
			if (this.#api === null) {
				const extension = await main_core.Runtime.loadExtension('sign.v2.api');
				this.#api = new extension.Api();
			}
			return this.#api;
		}
		syncWithGridState() {
			const {
				uids
			} = this.syncReminderAvailability();
			this.setActionButtonVisible(SEND_REMINDER_MANUAL_BUTTON_ID, uids.length > 0);
		}
		syncReminderAvailability() {
			this.refreshReminderAvailability();
			const now = Math.floor(Date.now() / 1000);
			for (const [uid, disabledUntil] of this.#memberUidDisabledUntilMap) {
				const disabled = disabledUntil > now;
				this.setRowActionDisabledByUid(uid, disabled);
				if (!disabled) {
					this.#memberUidDisabledUntilMap.delete(uid);
				}
			}
			const {
				uids
			} = this.getSelection();
			this.#massActionDisabledUntil = this.getMassActionDisabledUntil(uids) ?? 0;
			this.syncActionButton(uids);
			this.scheduleNextUnlock();
			return {
				uids
			};
		}
		scheduleNextUnlock() {
			if (this.#unlockTimeout !== null) {
				clearTimeout(this.#unlockTimeout);
			}
			const now = Math.floor(Date.now() / 1000);
			let nextDisabledUntil = Number.POSITIVE_INFINITY;
			for (const disabledUntil of this.#memberUidDisabledUntilMap.values()) {
				if (disabledUntil > now) {
					nextDisabledUntil = Math.min(disabledUntil, nextDisabledUntil);
				}
			}
			if (!Number.isFinite(nextDisabledUntil)) {
				this.#unlockTimeout = null;
				return;
			}
			this.#unlockTimeout = setTimeout(() => {
				this.syncReminderAvailability();
			}, Math.max(0, nextDisabledUntil - now) * 1000);
		}
		refreshReminderAvailability() {
			const grid = this.getGrid();
			if (!main_core.Type.isObject(grid)) {
				return;
			}
			grid.getRows().getRows().forEach(row => {
				const meta = this.extractMeta(row);
				if (meta === null || meta.uid === '' || meta.disabledUntil === 0) {
					return;
				}
				this.#memberUidDisabledUntilMap.set(meta.uid, Math.max(this.#memberUidDisabledUntilMap.get(meta.uid) ?? 0, meta.disabledUntil));
			});
		}
		syncActionButton(selectedUids) {
			const now = Math.floor(Date.now() / 1000);
			for (const selectedUid of selectedUids) {
				if ((this.#memberUidDisabledUntilMap.get(selectedUid) ?? 0) <= now) {
					this.setActionButtonDisabled(SEND_REMINDER_MANUAL_BUTTON_ID, false);
					return;
				}
			}
			this.setActionButtonDisabled(SEND_REMINDER_MANUAL_BUTTON_ID, true);
		}
		getSelection() {
			const grid = this.getGrid();
			if (!main_core.Type.isObject(grid)) {
				return {
					uids: []
				};
			}
			const uids = new Set();
			grid.getRows().getRows().forEach(row => {
				if (!row.getCheckbox()?.checked) {
					return;
				}
				const meta = this.extractMeta(row);
				if (meta === null || meta.uid === '' || uids.has(meta.uid)) {
					return;
				}
				uids.add(meta.uid);
			});
			return {
				uids: [...uids]
			};
		}
		extractMeta(row) {
			const uid = row.getDataset().reminderManualMemberUid ?? '';
			let disabledUntil = parseInt(row.getDataset().reminderManualDisabledUntil ?? '0', 10);
			if (Number.isNaN(disabledUntil)) {
				disabledUntil = 0;
			}
			return {
				uid,
				disabledUntil
			};
		}
		setReminderControlsDisabled(disabled) {
			this.setDirectButtonsDisabled(disabled);
			this.setActionButtonDisabled(SEND_REMINDER_MANUAL_BUTTON_ID, disabled);
		}
		setDirectButtonsDisabled(disabled) {
			const grid = this.getGrid();
			if (!main_core.Type.isObject(grid)) {
				return;
			}
			grid.getRows().getRows().forEach(row => {
				this.setDirectButtonDisabled(row, disabled);
			});
		}
		setRowActionDisabledByUid(memberUid, disabled) {
			const row = this.getGridRowByMemberUid(memberUid);
			if (!row) {
				return;
			}
			this.setDirectButtonDisabled(row, disabled);
			this.setMenuItemDisabled(row, memberUid, disabled);
		}
		getGridRowByMemberUid(memberUid) {
			const grid = this.getGrid();
			if (!main_core.Type.isObject(grid)) {
				return null;
			}
			let rowByUid = null;
			grid.getRows().getRows().forEach(row => {
				const meta = this.extractMeta(row);
				if (meta?.uid === memberUid) {
					rowByUid = row;
				}
			});
			return rowByUid;
		}
		setDirectButtonDisabled(row, disabled) {
			const remindButton = this.getDirectButton(row);
			if (remindButton) {
				ui_buttons.ButtonManager.createFromNode(remindButton).setDisabled(disabled);
			}
		}
		getDirectButton(row) {
			const actionCell = row.getCellById('ACTION');
			if (!actionCell) {
				return null;
			}
			const remindButton = actionCell.querySelector('[data-action="remind-once"]');
			return remindButton && remindButton instanceof HTMLButtonElement ? remindButton : null;
		}
		setMenuItemDisabled(row, memberUid, disabled) {
			const itemId = SEND_REMINDER_MANUAL_MENU_ITEM_ID.replace('%memberUid%', memberUid);
			const action = row.getActions()?.find(({
				id
			}) => id === itemId);
			if (action) {
				action.disabled = disabled;
			}
			const menuItem = row.actionsMenu?.getMenuItem(itemId);
			if (menuItem) {
				disabled ? menuItem.disable() : menuItem.enable();
			}
		}
		getMassActionDisabledUntil(uids) {
			if (uids.length === 0) {
				return null;
			}
			let disabledUntil = Number.POSITIVE_INFINITY;
			for (const uid of uids) {
				disabledUntil = Math.min(this.#memberUidDisabledUntilMap.get(uid) ?? 0, disabledUntil);
			}
			return disabledUntil;
		}
		getTextForTooltip(disabledUntil) {
			let seconds = this.getDisabledTime(disabledUntil);
			if (seconds <= 0) {
				seconds = 0;
			}
			const time = this.formatDisabledTime(seconds);
			return main_core.Loc.getMessage('SIGN_V2_GRID_REMINDER_RECENTLY_SENT_HINT', {
				'#TIME#': time
			}) ?? '';
		}
		getDisabledTime(disabledUntil) {
			return Math.ceil(disabledUntil - Math.floor(Date.now() / 1000));
		}
		formatDisabledTime(totalSeconds) {
			const hours = Math.floor(totalSeconds / 3600);
			const minutes = Math.floor(totalSeconds % 3600 / 60);
			const seconds = totalSeconds % 60;
			const formattedHours = String(hours).padStart(2, '0');
			const formattedMinutes = String(minutes).padStart(2, '0');
			const formattedSeconds = String(seconds).padStart(2, '0');
			if (hours === 0) {
				return `${formattedMinutes}:${formattedSeconds}`;
			}
			return `${formattedHours}:${formattedMinutes}:${formattedSeconds}`;
		}
		sendSendingNotification(count) {
			const title = main_core.Loc.getMessagePlural('SIGN_V2_GRID_REMINDER_MASS_SENDING_START', count, {
				'#COUNT#': String(count)
			}) ?? '';
			const description = main_core.Loc.getMessage('SIGN_V2_GRID_REMINDER_MASS_SENDING_START_DESCRIPTION') ?? '';
			ui_notification.Center.notify({
				content: main_core.Tag.render`
				<div>
					<div>${main_core.Text.encode(title)}</div>
					<div>${main_core.Text.encode(description)}</div>
				</div>
			`
			});
		}
		prepareNotifyMsg(all, sent, skipped, failed) {
			if (all === 0) {
				return main_core.Tag.render`
				<div>${main_core.Loc.getMessage('SIGN_V2_GRID_REMINDER_SEND_FAILED') ?? ''}. ${main_core.Loc.getMessage('SIGN_V2_GRID_REMINDER_SEND_FAILED_DESCRIPTION') ?? ''}</div>
			`;
			}
			if (all === sent) {
				if (sent === 1) {
					return main_core.Tag.render`<div>${main_core.Loc.getMessage('SIGN_V2_GRID_REMINDER_SEND_SUCCESS') ?? ''}</div>`;
				}
				return main_core.Tag.render`
				<div>
					<div>${main_core.Loc.getMessage('SIGN_V2_GRID_REMINDER_MASS_SENDING_RESULT_SUCCESS') ?? ''}</div>
					<div>${main_core.Loc.getMessage('SIGN_V2_GRID_REMINDER_MASS_SENDING_RESULT_SENT', {
				'#COUNT#': String(sent)
			}) ?? ''}</div>
				</div>
			`;
			}
			let message = '';
			if (all === 1) {
				message = `<div>${main_core.Loc.getMessage('SIGN_V2_GRID_REMINDER_SEND_FAILED') ?? ''}.`;
				if (skipped > 0) {
					message += ` ${main_core.Loc.getMessage('SIGN_V2_GRID_REMINDER_SEND_SKIPPED_DESCRIPTION') ?? ''}`;
				}
				if (failed > 0) {
					message += ` ${main_core.Loc.getMessage('SIGN_V2_GRID_REMINDER_SEND_FAILED_DESCRIPTION') ?? ''}</div>`;
				}
				return main_core.Tag.render`${message}`;
			}
			if (sent === 0) {
				message = `<div>${main_core.Loc.getMessage('SIGN_V2_GRID_REMINDER_MASS_SENDING_RESULT_NONE') ?? ''}`;
			} else {
				message = `<div>${main_core.Loc.getMessage('SIGN_V2_GRID_REMINDER_MASS_SENDING_RESULT_PARTIAL') ?? ''}`;
				message += `<div>${main_core.Loc.getMessage('SIGN_V2_GRID_REMINDER_MASS_SENDING_RESULT_SENT', {
				'#COUNT#': String(sent)
			}) ?? ''}</div>`;
			}
			if (skipped > 0) {
				message += `<div>${main_core.Loc.getMessage('SIGN_V2_GRID_REMINDER_MASS_SENDING_RESULT_SKIPPED', {
				'#COUNT#': String(skipped)
			}) ?? ''}</div>`;
			}
			if (failed > 0) {
				message += `<div>${main_core.Loc.getMessage('SIGN_V2_GRID_REMINDER_MASS_SENDING_RESULT_FAILED', {
				'#COUNT#': String(failed)
			}) ?? ''}</div></div>`;
			}
			return main_core.Tag.render`${message}`;
		}
	}

	exports.Reminder = Reminder;

})(this.BX.Sign.V2.Grid.B2e = this.BX.Sign.V2.Grid.B2e || {}, BX, BX.UI, BX.UI.Notification, BX.UI.System.Tooltip, BX.Sign.V2.Grid.B2e);
//# sourceMappingURL=reminder.bundle.js.map
