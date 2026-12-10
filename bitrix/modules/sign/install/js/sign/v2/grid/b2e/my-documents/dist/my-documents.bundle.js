/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
this.BX.Sign.V2.Grid = this.BX.Sign.V2.Grid || {};
(function (exports, main_core, main_core_events, pull_client, sign_v2_grid_components_actionPanel) {
	'use strict';

	// Local copy of BulkActionType from sign.v2.api: the panel needs the two action values only,
	// and importing the api extension would load its whole dependency chain on every page open.
	// sign.v2.api stays the contract owner; tests/unit/bulk-action-type.test.js asserts both match.
	const BulkActionType = Object.freeze({
		approve: 'approve',
		reject: 'reject',
		download: 'download'
	});

	const GRID_SELECTION_EVENTS = ['Grid::thereSelectedRows', 'Grid::allRowsSelected', 'Grid::allRowsUnselected', 'Grid::noSelectedRows', 'Grid::selectRow', 'Grid::unselectRow'];
	class BulkActionPanel {
		#gridId;
		#labels;
		#aggregation;
		#onApply;
		#actionPanel = new sign_v2_grid_components_actionPanel.ActionPanel();
		#availableActions = [];
		#disabled = false;
		#subscribed = false;
		#boundControls = new WeakSet();
		#onGridUpdated = event => {
			if (!this.#isOwnGridEvent(event)) {
				return;
			}
			this.reset();
			this.#prepareRowCheckboxes();
		};
		#onGridSelectionChanged = event => {
			if (this.#isOwnGridEvent(event)) {
				this.refresh();
			}
		};
		#onWindowUnload = () => this.destroy();
		#onUiActionPanelCreated = event => {
			const [panel] = event?.getCompatData?.() ?? [];
			if (!main_core.Type.isObject(panel) || panel.params?.gridId !== this.#gridId) {
				return;
			}
			this.#adoptUiActionPanel(panel);
		};
		constructor({
			gridId,
			labels,
			aggregation,
			onApply
		}) {
			this.#gridId = gridId;
			this.#labels = labels;
			this.#aggregation = aggregation ?? {
				[BulkActionType.approve]: 'all',
				[BulkActionType.reject]: 'all',
				[BulkActionType.download]: 'any'
			};
			this.#onApply = onApply;
		}
		subscribe() {
			// the shared panel announces itself from its constructor on document ready, so the listener
			// is set right away and not from inside another ready callback
			main_core_events.EventEmitter.subscribe('BX.UI.ActionPanel:created', this.#onUiActionPanelCreated);
			main_core.Event.ready(() => {
				if (this.#subscribed || !main_core.Type.isObject(this.#getGrid())) {
					return;
				}
				this.#subscribed = true;
				main_core_events.EventEmitter.subscribe('Grid::updated', this.#onGridUpdated);
				GRID_SELECTION_EVENTS.forEach(eventName => {
					main_core_events.EventEmitter.subscribe(eventName, this.#onGridSelectionChanged);
				});
				main_core.Event.bind(window, 'unload', this.#onWindowUnload);
				this.#prepareRowCheckboxes();
				this.refresh();
			});
		}

		/**
		 * With a single row selected the shared panel builds the actions of that row instead of the group
		 * ones. The bulk actions of this grid are group actions and belong to a selection of any size, so
		 * the handler is replaced on the instance - the same way the panel expects its click handler to be.
		 *
		 * Mirrors ui.actionpanel -> BX.UI.ActionPanel.prototype.handleGridSelectItem: keep both in step.
		 */
		#adoptUiActionPanel(panel) {
			const targetPanel = panel;
			targetPanel.handleGridSelectItem = () => {
				// the panel keeps its grid from Grid::ready, which never arrives for a foreign grid id
				const selectedIds = targetPanel.grid?.getRows?.()?.getSelectedIds?.();
				if (targetPanel.showTotalSelectedBlock && main_core.Type.isArray(selectedIds)) {
					targetPanel.setTotalSelectedItems(selectedIds.length);
				}
				targetPanel.buildPanelByGroup();
			};
		}
		destroy() {
			main_core_events.EventEmitter.unsubscribe('BX.UI.ActionPanel:created', this.#onUiActionPanelCreated);
			if (!this.#subscribed) {
				return;
			}
			main_core_events.EventEmitter.unsubscribe('Grid::updated', this.#onGridUpdated);
			GRID_SELECTION_EVENTS.forEach(eventName => {
				main_core_events.EventEmitter.unsubscribe(eventName, this.#onGridSelectionChanged);
			});
			main_core.Event.unbind(window, 'unload', this.#onWindowUnload);
			this.#subscribed = false;
		}
		apply(actionType) {
			const memberIds = this.getSelectedMemberIds();
			if (this.#disabled || !Object.values(BulkActionType).includes(actionType) || !this.#availableActions.includes(actionType) || memberIds.length === 0) {
				return;
			}
			this.#onApply?.({
				actionType,
				memberIds: [...memberIds],
				trigger: document.getElementById(this.#getControlId(actionType))
			});
		}
		refresh() {
			this.#availableActions = this.#getAvailableActions(this.getSelectedMemberIds());
			this.#render();
		}
		reset() {
			this.#availableActions = [];
			this.#render();
		}
		setDisabled(disabled) {
			this.#disabled = disabled;
			this.#render();
		}
		getSelectedMemberIds() {
			const grid = this.#getGrid();
			if (!main_core.Type.isObject(grid)) {
				return [];
			}
			return grid.getRows().getSelectedIds().map(id => Number(id)).filter(id => Number.isInteger(id) && id > 0);
		}
		getAvailableActions() {
			return [...this.#availableActions];
		}
		#isOwnGridEvent(event) {
			const [eventGrid] = event?.getCompatData?.() ?? [];
			if (!main_core.Type.isObject(eventGrid)) {
				return false;
			}
			return eventGrid === this.#getGrid() || main_core.Type.isFunction(eventGrid.getId) && eventGrid.getId() === this.#gridId;
		}
		#getGrid() {
			return BX.Main.gridManager?.getInstanceById(this.#gridId) ?? BX.Main.gridManager?.getById(this.#gridId)?.instance ?? null;
		}
		#getAvailableActions(memberIds) {
			if (memberIds.length === 0) {
				return [];
			}
			const grid = this.#getGrid();
			if (!main_core.Type.isObject(grid)) {
				return [];
			}
			const actionsByRow = memberIds.map(memberId => {
				const row = grid.getContainer().querySelector(`.main-grid-row[data-id="${memberId}"]`);
				return (row?.dataset.bulkActions ?? '').split(',').filter(action => Object.values(BulkActionType).includes(action));
			});
			return Object.values(BulkActionType).filter(actionType => {
				const mode = this.#aggregation[actionType] ?? 'all';
				if (mode === 'any') {
					return actionsByRow.some(actions => actions.includes(actionType));
				}
				return actionsByRow.every(actions => actions.includes(actionType));
			});
		}
		#render() {
			Object.values(BulkActionType).forEach(actionType => {
				const controlId = this.#getControlId(actionType);
				const control = document.getElementById(controlId);
				if (control === null) {
					return;
				}
				this.#prepareControl(control, controlId);
				this.#setControlEnabled(control, !this.#disabled && this.#availableActions.includes(actionType), this.#getDisabledHint(actionType));
			});
		}

		/**
		 * The hint explains the selection, so it belongs only to a button held back by what the user picked.
		 * While the whole panel waits for a running bulk process, the block means something else entirely.
		 */
		#getDisabledHint(actionType) {
			if (this.#disabled || this.#availableActions.includes(actionType)) {
				return '';
			}
			return this.#labels.disabledHint?.[actionType] ?? '';
		}
		#prepareControl(control, testId) {
			const targetControl = control;
			targetControl.dataset.testid = testId;
			targetControl.setAttribute('role', 'button');
			targetControl.setAttribute('tabindex', '0');
			main_core.Dom.addClass(targetControl, 'sign-my-documents-bulk-action-control');
			const panel = targetControl.closest('.ui-action-panel');
			if (panel !== null) {
				panel.dataset.testid = 'sign-my-documents-bulk-action-panel';
			}
			if (this.#boundControls.has(targetControl)) {
				return;
			}
			main_core.Event.bind(targetControl, 'click', event => {
				if (targetControl.getAttribute('aria-disabled') === 'true') {
					event.preventDefault();
					event.stopImmediatePropagation();
				}
			}, true);
			main_core.Event.bind(targetControl, 'keydown', event => {
				if (event.key !== 'Enter' && event.key !== ' ') {
					return;
				}
				event.preventDefault();
				if (targetControl.getAttribute('aria-disabled') !== 'true') {
					(document.getElementById(`${targetControl.id}_control`) ?? targetControl).click();
				}
			});
			this.#boundControls.add(targetControl);
		}
		#setControlEnabled(control, enabled, disabledHint = '') {
			this.#actionPanel.toggleActionButton(control.id, enabled, disabledHint);
			// the shared panel writes the title only when a button first becomes disabled, while the reason
			// can change under a button that stays disabled: a running process replaces the selection hint
			main_core.Dom.attr(control, 'title', enabled ? '' : disabledHint);
			control.setAttribute('aria-disabled', enabled ? 'false' : 'true');
			this.#setControlReason(control, enabled ? '' : disabledHint);
		}

		/**
		 * The title of an element with role="button" and text of its own is left out of the accessible name,
		 * so a screen reader would never say why the button is blocked. Without a reason the name goes back
		 * to the text of the button, which the shared panel may have rebuilt in the meantime.
		 */
		#setControlReason(control, reason) {
			const targetControl = control;
			if (reason === '') {
				targetControl.removeAttribute('aria-label');
				return;
			}
			const text = (targetControl.textContent ?? '').replaceAll(/\s+/g, ' ').trim();
			targetControl.setAttribute('aria-label', text === '' ? reason : `${text}. ${reason}`);
		}
		#getControlId(actionType) {
			return `sign-my-documents-bulk-action-${actionType}`;
		}
		#prepareRowCheckboxes() {
			const grid = this.#getGrid();
			if (!main_core.Type.isObject(grid)) {
				return;
			}
			grid.getContainer().querySelectorAll('.main-grid-row input[type="checkbox"]').forEach(checkbox => {
				const rowCheckbox = checkbox;
				const row = rowCheckbox.closest('.main-grid-row');
				const memberId = Number(row?.dataset.id);
				if (Number.isInteger(memberId) && memberId > 0) {
					rowCheckbox.dataset.testid = `sign-my-documents-row-checkbox-${memberId}`;
				}
			});
		}
	}

	const GRID_UPDATE_TIMEOUT = 15000;
	const BULK_PROCESS_EXTENSION = 'sign.v2.grid.b2e.my-documents.bulk-action-process';
	const NOTIFICATION_EXTENSION = 'ui.notification';
	const NOTIFICATION_AUTO_HIDE_DELAY = 6000;
	const VIEWER_EXTENSION = 'sign.v2.document.viewer';
	const POPUP_EXTENSION = 'main.popup';
	const API_EXTENSION = 'sign.v2.api';
	const A11Y_EXTENSION = 'ui.a11y';
	const VIEW_BUTTON_SELECTOR = '.sign-grid-view-link';
	const DOWNLOAD_MENU_SELECTOR = '.sign-grid-download-btn';
	const PROCESSING_DECISION_EXTENSION = 'sign.v2.b2e.processing-decision';
	// only the rows with a decision of the representative need the buttons
	const BUTTONS_EXTENSION = 'ui.buttons';
	const PROCESSING_DECISION_SELECTOR = '.sign-grid-processing-decision';
	// answers of sign.v2.b2e.processing-decision after which the row no longer shows what the document is
	const DECISION_RESULTS_CHANGING_ROW = new Set(['done', 'alreadyMade', 'notYet']);
	class MyDocuments {
		#options;
		#bulkActionPanel = null;
		#bulkActionProcess = null;
		#bulkProcessFactory = null;
		#bulkProcessLoading = false;
		#bulkOperationRunning = false;
		#awaitingGridUpdate = false;
		#reloadRequested = false;
		#pullReloadPending = false;
		#dialogClosed = false;
		#focusTrigger = null;
		#frozenGridContainer = null;
		#downloadMenu = null;
		#bulkDownloadInProgress = false;
		#gridUpdateTimeoutId = null;
		#decisionInProgress = false;
		#onGridUpdated = event => {
			if (!this.#isOwnGridEvent(event)) {
				return;
			}
			this.#renderProcessingDecisions(this.#getGrid()?.getContainer());

			// the update replaces rows whole, so a menu left open has nothing to stay bound to
			this.#downloadMenu?.destroy();
			if (this.#bulkOperationRunning) {
				this.#freezeGrid();
				return;
			}
			if (this.#awaitingGridUpdate) {
				this.#completeGridUpdate();
			}
		};
		constructor(options) {
			this.#options = options;
			// the panel follows the portal, not the page: rows with checkboxes come and go with every AJAX
			// update of the grid, and the panel has to be ready for the page that brings them back
			if (options.bulkActionAvailable && options.bulkActionLabels) {
				this.#bulkActionPanel = new BulkActionPanel({
					gridId: this.#getGridId(),
					labels: options.bulkActionLabels,
					aggregation: options.bulkActionAggregation,
					onApply: selection => this.#startBulkAction(selection)
				});
			}
		}
		subscribeOnGridEvents() {
			this.#bulkActionPanel?.subscribe();
			main_core_events.EventEmitter.subscribe('Grid::updated', this.#onGridUpdated);
		}
		applyBulkAction(actionType) {
			this.#bulkActionPanel?.apply(actionType);
		}
		openSignSliderByGridId(gridId) {
			main_core.Event.ready(async () => {
				const gridContainer = document.querySelector(gridId);
				if (!gridContainer) {
					return;
				}
				this.#renderProcessingDecisions(gridContainer);
				main_core.Event.bind(gridContainer, 'click', async event => {
					// "Download" with a print version is wrapped and opens the format menu; the plain
					// download link without a print version is not wrapped and keeps its href
					const downloadMenu = event.target?.closest?.(DOWNLOAD_MENU_SELECTOR);
					if (downloadMenu) {
						event.preventDefault();
						await this.#openDownloadMenu(downloadMenu);
						return;
					}

					// the view button keeps an href to the file for keyboard and no-JS access, so the click
					// opens the viewer only after the navigation away from the list is cancelled
					const viewButton = event.target?.closest?.(VIEW_BUTTON_SELECTOR);
					if (viewButton) {
						event.preventDefault();
						await this.#openDocumentViewer(viewButton);
						return;
					}
					let target = event.target;
					if (main_core.Dom.hasClass(target, 'ui-btn-text')) {
						target = target.parentNode;
					}
					if (!main_core.Dom.hasClass(target, 'ui-btn') || !target.dataset.memberId) {
						return;
					}
					if (main_core.Dom.hasClass(target, 'sign-action-button')) {
						main_core.Dom.addClass(target, 'ui-btn-wait');
						const memberId = Number(target.dataset.memberId);
						main_core.Runtime.loadExtension('sign.v2.b2e.sign-link').then(exports => {
							return new exports.SignLink({
								memberId
							}).openSlider({
								target,
								events: {
									onClose: async () => {
										await BX.ajax.runAction('sign.api_v1.B2e.Document.Member.callStatus', {
											json: {
												memberId
											}
										});
										if (main_core.Type.isNil(pull_client.PULL)) {
											this.#reload();
										}
									}
								}
							});
						}).catch(error => {
							console.error(error);
						}).finally(() => {
							main_core.Dom.removeClass(target, 'ui-btn-wait');
						});
						event.preventDefault();
					}
				});
			});
		}

		// a reviewed document is decided right in the row: the representative approves it or cancels it
		// with a reason, and neither goes through the signing slider
		#renderProcessingDecisions(container) {
			const placeholders = [...(container?.querySelectorAll(PROCESSING_DECISION_SELECTOR) ?? [])].filter(placeholder => {
				return placeholder.childElementCount === 0 && main_core.Type.isStringFilled(placeholder.dataset.documentUid);
			});
			if (placeholders.length === 0) {
				return;
			}
			main_core.Runtime.loadExtension(BUTTONS_EXTENSION).then(buttons => {
				placeholders.forEach(placeholder => {
					// another update of the grid may have filled the row while the buttons were loading
					if (placeholder.childElementCount > 0) {
						return;
					}
					const {
						documentUid
					} = placeholder.dataset;
					main_core.Dom.append(this.#createDecisionButton(buttons, {
						text: main_core.Loc.getMessage('SIGN_MY_DOCUMENTS_PROCESSING_APPROVE'),
						color: buttons.ButtonColor.SUCCESS,
						testid: 'sign-my-documents-processing-approve',
						decide: decision => decision.approve(documentUid)
					}), placeholder);
					main_core.Dom.append(this.#createDecisionButton(buttons, {
						text: main_core.Loc.getMessage('SIGN_MY_DOCUMENTS_PROCESSING_CANCEL'),
						color: buttons.ButtonColor.LIGHT_BORDER,
						testid: 'sign-my-documents-processing-cancel',
						decide: decision => decision.openCancelDialog(documentUid)
					}), placeholder);
				});
			}).catch(error => {
				console.error(error);
			});
		}
		#createDecisionButton(buttons, options) {
			return new buttons.Button({
				text: options.text,
				color: options.color,
				size: buttons.ButtonSize.SMALL,
				round: true,
				dataset: {
					testid: options.testid
				},
				onclick: (button, event) => {
					event?.preventDefault();
					void this.#decide(button, options.decide);
				}
			}).render();
		}
		async #decide(button, decide) {
			if (this.#decisionInProgress) {
				return;
			}
			this.#decisionInProgress = true;
			button.setWaiting(true);
			try {
				const {
					ProcessingDecision
				} = await main_core.Runtime.loadExtension(PROCESSING_DECISION_EXTENSION);
				if (!main_core.Type.isFunction(ProcessingDecision)) {
					throw new TypeError(`${PROCESSING_DECISION_EXTENSION} does not export ProcessingDecision`);
				}
				const result = await decide(new ProcessingDecision());
				if (DECISION_RESULTS_CHANGING_ROW.has(result)) {
					this.#reload();
				}
			} catch (error) {
				console.error(error);
			} finally {
				button.setWaiting(false);
				this.#decisionInProgress = false;
			}
		}

		// the menu is built for the click and dies with its own closing: the grid replaces rows over
		// AJAX, and a menu kept alive would stay bound to a node that is already gone
		async #openDownloadMenu(downloadMenu) {
			const {
				printUrl,
				archiveUrl
			} = downloadMenu.dataset;
			this.#downloadMenu?.destroy();
			try {
				const {
					Menu
				} = await main_core.Runtime.loadExtension(POPUP_EXTENSION);
				if (!main_core.Type.isFunction(Menu)) {
					throw new TypeError(`${POPUP_EXTENSION} does not export Menu`);
				}
				const focusTrigger = () => {
					const trigger = downloadMenu.querySelector('.sign-grid-download-link') ?? downloadMenu;
					if (main_core.Type.isElementNode(trigger) && main_core.Type.isFunction(trigger.focus)) {
						trigger.focus();
					}
				};
				const menu = new Menu({
					bindElement: downloadMenu,
					// MenuItem.focus() moves DOM focus only with a trap; the default Menu
					// skips it when useFocusTrapInDialogs is off, so force one here.
					focusTrap: {
						initialFocus: 'container'
					},
					items: [{
						text: main_core.Loc.getMessage('SIGN_MY_DOCUMENTS_DOWNLOAD_PRINTED'),
						href: printUrl
					}, {
						text: main_core.Loc.getMessage('SIGN_MY_DOCUMENTS_DOWNLOAD_ARCHIVE'),
						href: archiveUrl
					}],
					events: {
						onPopupClose: () => menu.destroy(),
						onPopupDestroy: () => {
							if (this.#downloadMenu === menu) {
								this.#downloadMenu = null;
							}
							focusTrigger();
						}
					}
				});
				this.#downloadMenu = menu;
				menu.show();
				menu.getNavigation()?.focusFirst();
			} catch (error) {
				console.error(error);
			}
		}

		// the viewer is loaded on demand: it belongs to a single row action and must not come
		// with every opening of the list
		async #openDocumentViewer(viewButton) {
			const {
				viewUrl,
				title,
				downloadUrl
			} = viewButton.dataset;
			try {
				const {
					openDocument
				} = await main_core.Runtime.loadExtension(VIEWER_EXTENSION);
				if (!main_core.Type.isFunction(openDocument)) {
					throw new TypeError(`${VIEWER_EXTENSION} does not export openDocument`);
				}
				const actions = main_core.Type.isStringFilled(downloadUrl) ? [{
					type: 'download',
					href: downloadUrl
				}] : [];
				await openDocument({
					viewUrl,
					title,
					actions
				});
			} catch (error) {
				console.error(error);
			}
		}
		#reload() {
			main_core.Event.ready(() => this.#getGrid()?.reload());
		}
		subscribeOnPullEvents() {
			main_core.Event.ready(() => {
				if (main_core.Type.isNil(pull_client.PULL)) {
					return;
				}
				pull_client.PULL.subscribe({
					moduleId: 'sign',
					command: 'updateMyDocumentGrid',
					callback: () => {
						// changes made by the running operation arrive with its own final reload
						if (this.#bulkOperationRunning) {
							return;
						}
						if (this.#awaitingGridUpdate) {
							this.#pullReloadPending = true;
							return;
						}
						this.#reload();
					}
				});
				pull_client.PULL.subscribe({
					moduleId: 'sign',
					command: this.#options?.counterPullEventName,
					callback: params => {
						if (!main_core.Type.isNumber(params?.needActionCount)) {
							return;
						}
						if (!main_core.Type.isStringFilled(this.#options?.needActionCounterId)) {
							return;
						}
						main_core.Event.EventEmitter.emit('BX.Sign.DocumentCounter.Item:updateCounter', {
							id: this.#options.needActionCounterId,
							count: params.needActionCount
						});
					}
				});
			});
		}
		#startBulkAction(selection) {
			if (this.#bulkOperationRunning || this.#awaitingGridUpdate || this.#bulkProcessLoading || this.#bulkActionProcess !== null || this.#bulkDownloadInProgress) {
				return;
			}
			if (selection.actionType === BulkActionType.download) {
				void this.#openBulkDownloadMenu(selection);
				return;
			}
			this.#dialogClosed = false;
			this.#focusTrigger = selection.trigger ?? null;
			void this.#showBulkActionProcess(selection);
		}
		async #openBulkDownloadMenu(selection) {
			const bindElement = selection.trigger ?? document.getElementById('sign-my-documents-bulk-action-download');
			if (bindElement === null) {
				return;
			}
			this.#downloadMenu?.destroy();
			try {
				const {
					Menu
				} = await main_core.Runtime.loadExtension(POPUP_EXTENSION);
				if (!main_core.Type.isFunction(Menu)) {
					throw new TypeError(`${POPUP_EXTENSION} does not export Menu`);
				}
				const menu = new Menu({
					bindElement,
					// Same as row download: MenuItem.focus() needs an explicit trap when
					// useFocusTrapInDialogs is off, otherwise focusFirst leaves the trigger focused.
					focusTrap: {
						initialFocus: 'container'
					},
					items: [{
						text: main_core.Loc.getMessage('SIGN_MY_DOCUMENTS_DOWNLOAD_PRINTED'),
						onclick: () => {
							menu.close();
							void this.#downloadSelectedArchive(selection.memberIds, 'print');
						}
					}, {
						text: main_core.Loc.getMessage('SIGN_MY_DOCUMENTS_DOWNLOAD_ARCHIVE'),
						onclick: () => {
							menu.close();
							void this.#downloadSelectedArchive(selection.memberIds, 'signed');
						}
					}],
					events: {
						onPopupClose: () => menu.destroy(),
						onPopupDestroy: () => {
							if (this.#downloadMenu === menu) {
								this.#downloadMenu = null;
							}
							if (main_core.Type.isElementNode(bindElement) && main_core.Type.isFunction(bindElement.focus)) {
								bindElement.focus();
							}
						}
					}
				});
				this.#downloadMenu = menu;
				menu.show();
				menu.getNavigation()?.focusFirst();
			} catch (error) {
				console.error(error);
			}
		}
		async #downloadSelectedArchive(memberIds, format) {
			if (this.#bulkDownloadInProgress || memberIds.length === 0) {
				return;
			}
			this.#bulkDownloadInProgress = true;
			this.#bulkActionPanel?.setDisabled(true);
			const grid = this.#getGrid();
			const gridContainer = grid?.getContainer() ?? null;
			grid?.tableFade();
			main_core.Dom.attr(gridContainer, 'aria-busy', 'true');
			try {
				const [{
					Api
				}, a11yExports] = await Promise.all([main_core.Runtime.loadExtension(API_EXTENSION), main_core.Runtime.loadExtension(A11Y_EXTENSION).catch(() => ({}))]);
				const LiveAnnouncer = a11yExports?.LiveAnnouncer;
				const {
					blob,
					fileName,
					skippedCount
				} = await new Api().myDocuments.downloadArchive(memberIds, format);
				if (skippedCount > 0) {
					const skipped = main_core.Loc.getMessage('SIGN_MY_DOCUMENTS_BULK_DOWNLOAD_SKIPPED', {
						'#COUNT#': String(skippedCount)
					});
					await this.#notify(skipped);
					LiveAnnouncer?.announce?.(skipped, 'polite');
				}
				this.#downloadBlobAsFile(blob, fileName ?? 'documents.zip');
			} catch (error) {
				console.error(error);
				if (main_core.Type.isStringFilled(error?.message)) {
					const a11yExports = await main_core.Runtime.loadExtension(A11Y_EXTENSION).catch(() => ({}));
					a11yExports?.LiveAnnouncer?.announce?.(error.message, 'assertive');
				}
			} finally {
				grid?.tableUnfade();
				main_core.Dom.attr(gridContainer, 'aria-busy', null);
				this.#bulkDownloadInProgress = false;
				this.#bulkActionPanel?.setDisabled(false);
			}
		}
		#downloadBlobAsFile(blob, filename) {
			const url = window.URL.createObjectURL(blob);
			const a = document.createElement('a');
			main_core.Dom.style(a, 'display', 'none');
			a.href = url;
			a.download = filename;
			main_core.Event.bind(a, 'click', event => event.stopPropagation());
			main_core.Dom.append(a, document.body);
			a.click();
			window.URL.revokeObjectURL(url);
			main_core.Dom.remove(a);
		}
		async #notify(content) {
			await main_core.Runtime.loadExtension(NOTIFICATION_EXTENSION);
			window.top.BX.UI.Notification.Center.notify({
				content,
				autoHideDelay: NOTIFICATION_AUTO_HIDE_DELAY
			});
		}
		async #showBulkActionProcess(selection) {
			this.#bulkProcessLoading = true;
			this.#bulkActionPanel?.setDisabled(true);
			try {
				const createProcess = await this.#loadBulkProcessFactory();
				this.#bulkActionProcess = createProcess({
					actionType: selection.actionType,
					memberIds: selection.memberIds,
					trigger: selection.trigger,
					onStart: () => {
						this.#bulkOperationRunning = true;
						this.#freezeGrid();
					},
					onTerminal: () => this.#finishBulkAction(),
					onDialogClosed: trigger => {
						this.#dialogClosed = true;
						this.#focusTrigger = trigger ?? this.#focusTrigger;
						this.#bulkActionProcess = null;
						if (!this.#awaitingGridUpdate) {
							this.#restoreFocus();
						}
					}
				});
				this.#bulkActionProcess.show();
			} catch (error) {
				console.error(error);
				this.#notifyBulkProcessUnavailable();
				this.#focusTrigger = null;
			} finally {
				this.#bulkProcessLoading = false;
				if (!this.#bulkOperationRunning) {
					this.#bulkActionPanel?.setDisabled(false);
				}
			}
		}
		async #loadBulkProcessFactory() {
			if (this.#bulkProcessFactory === null) {
				const {
					BulkActionProcess
				} = await main_core.Runtime.loadExtension(BULK_PROCESS_EXTENSION);
				if (!main_core.Type.isFunction(BulkActionProcess)) {
					throw new TypeError(`${BULK_PROCESS_EXTENSION} does not export BulkActionProcess`);
				}
				this.#bulkProcessFactory = processOptions => new BulkActionProcess(processOptions);
			}
			return this.#bulkProcessFactory;
		}
		#notifyBulkProcessUnavailable() {
			void main_core.Runtime.loadExtension(NOTIFICATION_EXTENSION).then(({
				UI
			}) => {
				UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('SIGN_MY_DOCUMENTS_BULK_PROCESS_UNAVAILABLE'),
					autoHideDelay: NOTIFICATION_AUTO_HIDE_DELAY
				});
			}).catch(error => {
				console.error(error);
			});
		}
		#finishBulkAction() {
			if (this.#reloadRequested) {
				return;
			}
			this.#reloadRequested = true;
			this.#bulkOperationRunning = false;
			this.#getGrid()?.getRows().unselectAll();
			if (!this.#requestGridUpdate()) {
				this.#completeGridUpdate();
			}
		}
		#requestGridUpdate() {
			const grid = this.#getGrid();
			if (!main_core.Type.isObject(grid)) {
				return false;
			}
			this.#awaitingGridUpdate = true;
			this.#startGridUpdateTimeout();
			grid.reload();
			return true;
		}
		#completeGridUpdate() {
			const hasPendingPullReload = this.#pullReloadPending;
			this.#awaitingGridUpdate = false;
			this.#pullReloadPending = false;
			this.#clearGridUpdateTimeout();
			this.#unfreezeGrid();
			if (this.#dialogClosed) {
				this.#restoreFocus();
			}

			// pull updates received while the grid was frozen are picked up by a single extra reload
			if (hasPendingPullReload) {
				this.#reload();
			}
		}

		// Grid::updated never arrives if the reload request fails, so the frozen grid needs a fallback release
		#startGridUpdateTimeout() {
			this.#clearGridUpdateTimeout();
			this.#gridUpdateTimeoutId = window.setTimeout(() => {
				this.#gridUpdateTimeoutId = null;
				if (this.#awaitingGridUpdate) {
					this.#completeGridUpdate();
				}
			}, GRID_UPDATE_TIMEOUT);
		}
		#clearGridUpdateTimeout() {
			if (this.#gridUpdateTimeoutId !== null) {
				window.clearTimeout(this.#gridUpdateTimeoutId);
				this.#gridUpdateTimeoutId = null;
			}
		}
		#freezeGrid() {
			const grid = this.#getGrid();
			if (!main_core.Type.isObject(grid)) {
				return;
			}
			this.#bulkActionPanel?.setDisabled(true);
			const gridContainer = grid.getContainer();
			gridContainer.setAttribute('aria-busy', 'true');
			this.#disableGridCheckboxes(gridContainer);
			if (this.#frozenGridContainer !== gridContainer) {
				if (this.#frozenGridContainer !== null) {
					main_core.Event.unbind(this.#frozenGridContainer, 'click', this.#preventGridSelection);
					main_core.Event.unbind(this.#frozenGridContainer, 'keydown', this.#preventGridSelection);
				}
				this.#frozenGridContainer = gridContainer;
				main_core.Event.bind(gridContainer, 'click', this.#preventGridSelection);
				main_core.Event.bind(gridContainer, 'keydown', this.#preventGridSelection);
			}
			grid.tableFade();
		}
		#unfreezeGrid() {
			const grid = this.#getGrid();
			const gridContainer = grid?.getContainer() ?? this.#frozenGridContainer;
			if (gridContainer !== null) {
				gridContainer.setAttribute('aria-busy', 'false');
				gridContainer.querySelectorAll('[data-sign-bulk-disabled]').forEach(checkbox => {
					const gridCheckbox = checkbox;
					gridCheckbox.disabled = gridCheckbox.dataset.signBulkDisabled === 'true';
					delete gridCheckbox.dataset.signBulkDisabled;
				});
				main_core.Event.unbind(gridContainer, 'click', this.#preventGridSelection);
				main_core.Event.unbind(gridContainer, 'keydown', this.#preventGridSelection);
			}
			grid?.tableUnfade();
			this.#bulkActionPanel?.setDisabled(false);
			this.#frozenGridContainer = null;
			this.#reloadRequested = false;
		}
		#disableGridCheckboxes(gridContainer) {
			gridContainer.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
				const gridCheckbox = checkbox;
				if (!gridCheckbox.hasAttribute('data-sign-bulk-disabled')) {
					gridCheckbox.dataset.signBulkDisabled = gridCheckbox.disabled ? 'true' : 'false';
				}
				gridCheckbox.disabled = true;
			});
		}
		#preventGridSelection = event => {
			if (event.target?.closest?.('input[type="checkbox"], .main-grid-row-checkbox, .main-grid-check-all')) {
				event.preventDefault();
				event.stopImmediatePropagation();
			}
		};
		#restoreFocus() {
			const trigger = this.#focusTrigger;
			const panel = document.querySelector('[data-testid="sign-my-documents-bulk-action-panel"]');
			const fallback = document.querySelector('[data-testid="sign-my-documents-bulk-action-approve"]') ?? document.querySelector('[data-testid="sign-my-documents-bulk-action-reject"]') ?? panel?.querySelector('button:not([disabled]), [tabindex="0"]');
			const target = trigger?.isConnected ? trigger : fallback;
			if (main_core.Type.isFunction(target?.focus)) {
				target.focus();
			}
			this.#focusTrigger = null;
		}
		#isOwnGridEvent(event) {
			const [eventGrid] = event?.getCompatData?.() ?? [];
			const grid = this.#getGrid();
			return main_core.Type.isObject(eventGrid) && (eventGrid === grid || eventGrid.getId?.() === this.#getGridId());
		}
		#getGridId() {
			return this.#options.gridId ?? 'SIGN_B2E_MY_DOCUMENTS_GRID';
		}
		#getGrid() {
			const gridId = this.#getGridId();
			return BX.Main.gridManager?.getInstanceById(gridId) ?? BX.Main.gridManager?.getById(gridId)?.instance ?? null;
		}
	}

	exports.MyDocuments = MyDocuments;

})(this.BX.Sign.V2.Grid.B2e = this.BX.Sign.V2.Grid.B2e || {}, BX, BX.Event, BX, BX.Sign.V2.Grid.Components);
