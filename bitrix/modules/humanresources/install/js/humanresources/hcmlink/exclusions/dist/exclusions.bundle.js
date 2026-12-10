/* eslint-disable */
this.BX = this.BX || {};
this.BX.Humanresources = this.BX.Humanresources || {};
(function (exports, main_core, main_core_events, ui_dialogs_messagebox, ui_entitySelector, ui_notification, humanresources_hcmlink_api) {
	'use strict';

	const EXCLUSION_ROW_ID_PREFIX = 'excl_';
	/**
	 * The grid draws two mutually exclusive sources through one set of rows, so the group action has to
	 * tell them apart before it picks an operation: a plain identifier addresses a person mapping, a
	 * prefixed one addresses the excluded user.
	 */
	function splitGridSelection(rowIds) {
		const personIds = [];
		const excludedUserIds = [];
		for (const rowId of rowIds ?? []) {
			const value = String(rowId);
			const isExclusion = value.startsWith(EXCLUSION_ROW_ID_PREFIX);
			const id = toPositiveInt(isExclusion ? value.slice(EXCLUSION_ROW_ID_PREFIX.length) : value);
			if (id === null) {
				continue;
			}
			(isExclusion ? excludedUserIds : personIds).push(id);
		}
		return {
			personIds,
			excludedUserIds
		};
	}

	// A row identifier of an unknown shape belongs to neither operation and is dropped: guessing it into
	// one of them would remove a record the user never selected.
	function toPositiveInt(value) {
		if (!/^\d+$/.test(value)) {
			return null;
		}
		const id = Number(value);
		return id > 0 ? id : null;
	}

	const HELPDESK_CODE = '23264608';
	const SELECTOR_CONTEXT = 'humanresources_hcmlink_exclusions';
	const SELECTOR_WIDTH = 425;
	const SELECTOR_HEIGHT = 363;
	const EXCLUDED_FILTER_FIELD = 'EXCLUDED';
	const NOTIFY_HIDE_DELAY_MS = 4000;

	// The code `BX.ajax` puts on a request that brought no response back at all. Every other code on
	// a failure was named by the server that answered.
	const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
	const CONFIRM_BOX_TEST_ID = 'hr-hcmlink-exclusion-confirm';
	const RETRY_BOX_TEST_ID = 'hr-hcmlink-exclusion-retry';
	const NOTIFICATION_TEST_ID = 'hr-hcmlink-exclusion-notification';
	// One dialog serves every attempt on the screen: a new one per click would reload the list of
	// employees each time and leave the previous instance behind.
	let userDialog = null;
	function getUserDialog(targetNode) {
		userDialog ??= new ui_entitySelector.Dialog({
			targetNode,
			context: SELECTOR_CONTEXT,
			width: SELECTOR_WIDTH,
			height: SELECTOR_HEIGHT,
			multiple: true,
			dropdownMode: false,
			enableSearch: true,
			entities: [{
				id: 'user',
				options: {
					intranetUsersOnly: true
				},
				dynamicLoad: true,
				dynamicSearch: true
			}]
		});
		return userDialog;
	}

	/**
	 * Marks a message box for the tests. Neither the popup of the box nor the buttons inside it take a
	 * mark of their own from `MessageBox.create()`, so the marks are put on the rendered nodes from
	 * here; the buttons are named by the identifier the box gives them - `yes`, `no`, `ok`, `cancel`.
	 */
	function markMessageBox(box, testId) {
		main_core.Dom.attr(box.getPopupWindow().getPopupContainer(), 'data-testid', testId);
		box.getButtons().forEach(button => {
			main_core.Dom.attr(button.getContainer(), 'data-testid', `${testId}-${button.getId()}`);
		});
	}

	/**
	 * The balloon of `ui.notification` carries no mark of its own either, so it is marked here as well.
	 * Nothing is returned when the centre reuses a balloon already on the screen.
	 */
	function notify(content) {
		const balloon = ui_notification.UI.Notification.Center.notify({
			content,
			autoHideDelay: NOTIFY_HIDE_DELAY_MS
		});
		if (balloon) {
			main_core.Dom.attr(balloon.getContainer(), 'data-testid', NOTIFICATION_TEST_ID);
		}
	}

	/**
	 * A failure that brought no answer of the server back: the request did not reach it, or the answer
	 * was not received. The transport settles both failures the same way - a rejected request with a
	 * list of errors on it - so the synthesised code is the only thing that tells them apart.
	 */
	function isConnectionFailure(error) {
		const code = humanresources_hcmlink_api.getErrorCode(error);
		return code === null || code === NETWORK_ERROR_CODE;
	}

	// The transport speaks two dialects of failure and keeps the reason in a different place in each: on
	// the error thrown from an answered request, and in the list of errors of a rejected one. Neither is
	// obliged to carry a text, and an empty one has nothing to say to the user.
	function getFailureMessage(error) {
		const message = error?.errors?.[0]?.message ?? error?.message;
		return main_core.Type.isStringFilled(message) ? message : main_core.Loc.getMessage('HCMLINK_GRID_EXCLUSION_ERROR_TITLE');
	}
	class Exclusions {
		static init(options) {
			const button = document.querySelector(options.buttonSelector);
			if (button) {
				main_core.Event.bind(button, 'click', event => {
					event.preventDefault();
					void Exclusions.#add(options, button);
				});
			}
			const hintLink = document.querySelector(options.hintLinkSelector);
			if (hintLink) {
				main_core.Event.bind(hintLink, 'click', Exclusions.#showDocumentation);
			}
			Exclusions.#followFilter(options);
		}

		/**
		 * The panel carries the explanation of what an exclusion is and the button that adds one, and both
		 * belong above the list of exclusions alone: above the matched employees the explanation would read
		 * as a caption of a list that is the opposite of an exclusion one. The filter reloads the grid over
		 * ajax and leaves everything around it as the page was rendered, so the panel follows the filter
		 * from here.
		 */
		static #followFilter(options) {
			const panel = document.querySelector(options.panelSelector);
			if (!panel) {
				return;
			}

			// The event carries the id of the filter and nothing else that can be relied on, so the value
			// itself is read from the filter once it has applied.
			const sync = filterId => {
				if (filterId !== options.filterId) {
					return;
				}
				const values = BX.Main.filterManager.getById(options.filterId)?.getFilterFieldsValues() ?? {};
				panel.hidden = values[EXCLUDED_FILTER_FIELD] !== 'Y';
			};
			main_core_events.EventEmitter.subscribe('BX.Main.Filter:apply', event => {
				const [filterId] = event.getData();
				sync(filterId);
			});
		}
		static async #add(options, targetNode) {
			const userIds = await Exclusions.#selectUsers(targetNode);
			if (userIds.length === 0) {
				return;
			}
			await Exclusions.#save(options, userIds);
		}

		/**
		 * The selection has to be checked against the server before it is saved: the selector offers every
		 * employee of the portal, and which of them are mapped to 1C is known to the server alone.
		 * A failure leaves the exclusion list untouched and offers to repeat the whole attempt, so the
		 * selection the user made is not lost.
		 */
		static async #save(options, userIds) {
			const api = new humanresources_hcmlink_api.Api();
			try {
				const {
					mappedUserIds
				} = await api.loadExclusions({
					companyId: options.companyId,
					userIds
				});
				if (mappedUserIds.length > 0 && !(await Exclusions.#confirmMapped())) {
					return;
				}
				const {
					addedCount
				} = await api.addExclusions({
					companyId: options.companyId,
					userIds
				});
				Exclusions.#notifyAdded(addedCount);
				Exclusions.#showExcluded(options.filterId);
			} catch (error) {
				Exclusions.#notifyFailure(error, () => {
					void Exclusions.#save(options, userIds);
				});
			}
		}
		static #selectUsers(targetNode) {
			const dialog = getUserDialog(targetNode);
			// The dialog outlives one use, so the previous choice is dropped: otherwise the next attempt
			// would start with the people already excluded still selected.
			dialog.deselectAll();
			return new Promise(resolve => {
				dialog.subscribeOnce('onHide', event => {
					const selected = event.getTarget().getSelectedItems();
					resolve(selected.map(item => Number(item.getId())).filter(userId => userId > 0));
				});
				dialog.show();
			});
		}
		static #confirmMapped() {
			return new Promise(resolve => {
				const messageBox = ui_dialogs_messagebox.MessageBox.create({
					title: main_core.Loc.getMessage('HCMLINK_EXCLUSION_CONFIRM_TITLE'),
					message: main_core.Loc.getMessage('HCMLINK_GRID_EXCLUSION_CONFIRM_MAPPED'),
					buttons: ui_dialogs_messagebox.MessageBoxButtons.YES_NO,
					popupOptions: {
						closeByEsc: true,
						// A question closed without an answer means the same as a refusal: the promise has to
						// settle anyway, or the attempt hangs on an await nobody will resolve.
						events: {
							onPopupClose: () => resolve(false)
						}
					},
					// The answer is given before the box is closed: closing it settles the promise too, and
					// a promise already settled with the refusal would swallow the agreement.
					onYes: box => {
						resolve(true);
						box.close();
					},
					onNo: box => {
						resolve(false);
						box.close();
					}
				});
				messageBox.show();
				markMessageBox(messageBox, CONFIRM_BOX_TEST_ID);
			});
		}

		// The number comes from the server and counts the records actually created: excluding someone
		// already on the list adds nothing and must not be counted.
		static #notifyAdded(addedCount) {
			notify(main_core.Loc.getMessagePlural('HCMLINK_GRID_EXCLUSION_ADDED', addedCount, {
				'#COUNT#': addedCount
			}));
		}

		/**
		 * A server that answered has already named the reason, and repeating the same request would get
		 * the same answer; the failure worth repeating is the one that brought no answer back.
		 */
		static #notifyFailure(error, retry) {
			if (isConnectionFailure(error)) {
				Exclusions.#offerRetry(retry);
				return;
			}

			// The balloon treats its content as HTML, and the server message travels through the response.
			notify(main_core.Text.encode(getFailureMessage(error)));
		}

		/**
		 * The offer to repeat is a dialog and not a balloon action: a balloon action is drawn as a span
		 * outside the tab order, answers to the mouse alone and is taken off the screen after four seconds,
		 * so the only way to accept the offer was to see it and to click it in time.
		 */
		static #offerRetry(retry) {
			const messageBox = ui_dialogs_messagebox.MessageBox.create({
				title: main_core.Loc.getMessage('HCMLINK_GRID_EXCLUSION_ERROR_TITLE'),
				message: main_core.Loc.getMessage('HCMLINK_GRID_EXCLUSION_ERROR'),
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
				okCaption: main_core.Loc.getMessage('HCMLINK_GRID_EXCLUSION_RETRY'),
				popupOptions: {
					closeByEsc: true
				},
				onOk: box => {
					box.close();
					retry();
				},
				onCancel: box => {
					box.close();
				}
			});
			messageBox.show();
			markMessageBox(messageBox, RETRY_BOX_TEST_ID);
		}

		// The grid reloads through the filter and only through it: the rows just added live in the other
		// source, and no local row update can show them.
		static #showExcluded(filterId) {
			BX.Main.filterManager.getById(filterId)?.getApi().extendFilter({
				[EXCLUDED_FILTER_FIELD]: 'Y'
			}, true);
		}

		// The link carries no address of its own: without preventDefault a portal that has no helper
		// jumps to the top of the page and leaves a hash behind instead of opening anything.
		static #showDocumentation(event) {
			event.preventDefault();
			if (top.BX.Helper) {
				top.BX.Helper.show(`redirect=detail&code=${HELPDESK_CODE}`);
			}
		}
	}

	exports.EXCLUSION_ROW_ID_PREFIX = EXCLUSION_ROW_ID_PREFIX;
	exports.Exclusions = Exclusions;
	exports.splitGridSelection = splitGridSelection;

})(this.BX.Humanresources.Hcmlink = this.BX.Humanresources.Hcmlink || {}, BX, BX.Event, BX.UI.Dialogs, BX.UI.EntitySelector, BX.UI.Notification, BX.Humanresources.Hcmlink);
//# sourceMappingURL=exclusions.bundle.js.map
