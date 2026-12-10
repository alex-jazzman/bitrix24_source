/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
this.BX.Sign.V2.Grid = this.BX.Sign.V2.Grid || {};
(function (exports, main_core, ui_buttons, ui_dialogs_messagebox, ui_notification, sign_v2_grid_b2e_base) {
	'use strict';

	const META_SELECTOR = '.sign-document-list__annul-meta';
	const ANNUL_BUTTON_ID = 'sign-document-list-annul-button';
	const UNANNUL_BUTTON_ID = 'sign-document-list-unannul-button';

	/**
	 * Annulment controller for the sign.document.list company safe and per-document
	 * process grids. Each grid row is a member record, so the controller addresses
	 * the annul endpoints by member uid: the single-row action toggles one record,
	 * the mass action collects the selected records' uids, confirms, calls the batch
	 * REST endpoint and reports the aggregated result without leaving the grid. Row
	 * rights (canAnnul) are honored on the client to avoid pointless calls, while the
	 * endpoints stay authoritative (they re-check rights and the member role/status).
	 */
	class Annul extends sign_v2_grid_b2e_base.BaseGrid {
		#api = null;
		#refreshGrid;
		// Guards against a second action being started while the confirm dialog is
		// open or the batch request is still in flight (double-submit protection).
		#running = false;
		constructor(gridId, actionPanel = null, refreshGrid = null) {
			super(gridId, actionPanel);
			this.#refreshGrid = main_core.Type.isFunction(refreshGrid) ? refreshGrid : () => this.reload();
		}

		/**
		 * sign.v2.api is loaded on first use rather than imported: it pulls the whole
		 * side-panel stack (ui.sidepanel-content, and through it main.sidepanel), which
		 * the grid never needs by itself, while the endpoints are reached only after the
		 * user confirms an action.
		 */
		async #getApi() {
			if (this.#api === null) {
				const {
					Api
				} = await main_core.Runtime.loadExtension('sign.v2.api');
				this.#api = new Api();
			}
			return this.#api;
		}
		annulSelected() {
			void this.#run(true);
		}
		unannulSelected() {
			void this.#run(false);
		}

		// Single-row action wired to the row dropdown. Same confirm + reload contract
		// as the mass action, but it targets one member uid and hits the single annul
		// endpoint. Rights are still enforced server-side.
		annulOne(uid, annul) {
			void this.#runOne(uid, annul);
		}
		async #runOne(uid, annul) {
			if (!main_core.Type.isStringFilled(uid) || this.#running) {
				return;
			}
			this.#running = true;
			try {
				const confirmed = await this.#confirmOne(annul);
				if (!confirmed) {
					return;
				}
				const api = await this.#getApi();
				const result = await api.annulMember(uid, annul);
				ui_notification.UI.Notification.Center.notify({
					content: this.#buildOneResultMessage(annul, result)
				});
				this.#refreshGrid();
			} catch {
				// A failed request is already reported by the API layer; a failed load of
				// that layer leaves the grid as it was, which is the same outcome.
			} finally {
				this.#running = false;
			}
		}
		async #run(annul) {
			if (this.#running) {
				return;
			}
			const {
				annulUids,
				unannulUids
			} = this.#getSelection();
			const targetUids = annul ? annulUids : unannulUids;
			const unchangedCount = annul ? unannulUids.length : annulUids.length;

			// Nothing to offer when the whole selection has no rows for the requested
			// transition; otherwise the endpoint remains authoritative.
			if (targetUids.length === 0) {
				ui_notification.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('SIGN_DOCUMENT_LIST_ANNUL_NOTHING_TO_DO')
				});
				this.syncWithGridState();
				return;
			}
			this.#running = true;
			try {
				const confirmed = await this.#confirm(annul, targetUids.length);
				if (!confirmed) {
					return;
				}
				const api = await this.#getApi();
				const result = await api.annulMembersBatch(targetUids, annul);
				ui_notification.UI.Notification.Center.notify({
					content: this.#buildResultMessage({
						...result,
						unchanged: Number(result?.unchanged ?? 0) + unchangedCount
					})
				});
				this.#refreshGrid();
			} catch {
				// A failed request is already reported by the API layer; a failed load of
				// that layer leaves the grid as it was, which is the same outcome.
			} finally {
				this.#running = false;
			}
		}
		#getSelection() {
			const grid = this.getGrid();
			if (!main_core.Type.isObject(grid)) {
				return {
					annulUids: [],
					unannulUids: []
				};
			}
			const uids = new Set();
			const annulUids = [];
			const unannulUids = [];
			grid.getRows().getRows().forEach(row => {
				if (!row.getCheckbox()?.checked) {
					return;
				}
				const meta = this.#extractMeta(row);
				if (meta === null || meta.uid === '' || !meta.canAnnul || uids.has(meta.uid)) {
					return;
				}
				uids.add(meta.uid);
				if (meta.isAnnulled) {
					unannulUids.push(meta.uid);
				} else {
					annulUids.push(meta.uid);
				}
			});
			return {
				annulUids,
				unannulUids
			};
		}
		syncWithGridState() {
			const {
				annulUids,
				unannulUids
			} = this.#getSelection();
			this.setActionButtonVisible(ANNUL_BUTTON_ID, annulUids.length > 0);
			this.setActionButtonVisible(UNANNUL_BUTTON_ID, unannulUids.length > 0);
		}
		#extractMeta(row) {
			const element = [...row.getCells()].map(cell => cell.querySelector(META_SELECTOR)).find(node => node);
			if (!element) {
				return null;
			}
			return {
				uid: element.dataset.uid ?? '',
				canAnnul: element.dataset.canAnnul === '1',
				isAnnulled: element.dataset.isAnnulled === '1'
			};
		}
		#confirm(annul, count) {
			const title = annul ? main_core.Loc.getMessage('SIGN_DOCUMENT_LIST_ANNUL_CONFIRM_TITLE') : main_core.Loc.getMessage('SIGN_DOCUMENT_LIST_UNANNUL_CONFIRM_TITLE');
			const message = annul ? main_core.Loc.getMessage('SIGN_DOCUMENT_LIST_ANNUL_CONFIRM_TEXT', {
				'#COUNT#': count
			}) : main_core.Loc.getMessage('SIGN_DOCUMENT_LIST_UNANNUL_CONFIRM_TEXT', {
				'#COUNT#': count
			});
			return this.#showConfirmDialog(title, message, annul);
		}
		#confirmOne(annul) {
			const title = annul ? main_core.Loc.getMessage('SIGN_DOCUMENT_LIST_ANNUL_ONE_CONFIRM_TITLE') : main_core.Loc.getMessage('SIGN_DOCUMENT_LIST_UNANNUL_ONE_CONFIRM_TITLE');
			const message = annul ? main_core.Loc.getMessage('SIGN_DOCUMENT_LIST_ANNUL_ONE_CONFIRM_TEXT') : main_core.Loc.getMessage('SIGN_DOCUMENT_LIST_UNANNUL_ONE_CONFIRM_TEXT');
			return this.#showConfirmDialog(title, message, annul);
		}
		#showConfirmDialog(title, message, annul) {
			return new Promise(resolve => {
				let resolved = false;
				const finish = value => {
					if (!resolved) {
						resolved = true;
						resolve(value);
					}
				};
				ui_dialogs_messagebox.MessageBox.show({
					popupOptions: {
						events: {
							onPopupClose: () => finish(false),
							onPopupDestroy: () => finish(false)
						}
					},
					title,
					message,
					modal: true,
					buttons: [new ui_buttons.Button({
						text: annul ? main_core.Loc.getMessage('SIGN_DOCUMENT_LIST_ANNUL_CONFIRM_YES') : main_core.Loc.getMessage('SIGN_DOCUMENT_LIST_UNANNUL_CONFIRM_YES'),
						color: ui_buttons.ButtonColor.PRIMARY,
						onclick: button => {
							finish(true);
							button.getContext().close();
						}
					}), new ui_buttons.Button({
						text: main_core.Loc.getMessage('SIGN_DOCUMENT_LIST_ANNUL_CONFIRM_NO'),
						color: ui_buttons.ButtonColor.LINK,
						onclick: button => {
							finish(false);
							button.getContext().close();
						}
					})]
				});
			});
		}

		/**
		 * The single endpoint reports whether it performed the transition: a repeated
		 * action on an already applied state succeeds without changing anything, and
		 * must be reported as such instead of claiming a change.
		 */
		#buildOneResultMessage(annul, result) {
			if (result?.changed === false) {
				return annul ? main_core.Loc.getMessage('SIGN_DOCUMENT_LIST_ANNUL_ONE_UNCHANGED') : main_core.Loc.getMessage('SIGN_DOCUMENT_LIST_UNANNUL_ONE_UNCHANGED');
			}
			return annul ? main_core.Loc.getMessage('SIGN_DOCUMENT_LIST_ANNUL_ONE_DONE') : main_core.Loc.getMessage('SIGN_DOCUMENT_LIST_UNANNUL_ONE_DONE');
		}
		#buildResultMessage(result) {
			const changed = Number(result?.changed ?? 0);
			const unchanged = Number(result?.unchanged ?? 0);
			const forbidden = Number(result?.forbidden ?? 0);
			if (forbidden > 0) {
				return main_core.Loc.getMessage('SIGN_DOCUMENT_LIST_ANNUL_RESULT_WITH_FORBIDDEN', {
					'#CHANGED#': changed,
					'#UNCHANGED#': unchanged,
					'#FORBIDDEN#': forbidden
				});
			}
			return main_core.Loc.getMessage('SIGN_DOCUMENT_LIST_ANNUL_RESULT', {
				'#CHANGED#': changed,
				'#UNCHANGED#': unchanged
			});
		}
	}

	exports.Annul = Annul;

})(this.BX.Sign.V2.Grid.B2e = this.BX.Sign.V2.Grid.B2e || {}, BX, BX.UI, BX.UI.Dialogs, BX.UI.Notification, BX.Sign.V2.Grid.B2e);
//# sourceMappingURL=index.bundle.js.map
