import { Dom, Event, Loc, Runtime, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { type Button } from 'ui.buttons';
import { PULL } from 'pull.client';
import { BulkActionPanel } from './bulk-action-panel';
import { BulkActionType } from './bulk-action-type';
import './style.css';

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

type MyDocumentsGridOptions = {
	gridId?: string,
	bulkActionAvailable?: boolean,
	bulkActionLabels?: {
		disabledHint?: { [action: string]: string },
	},
	bulkActionAggregation?: { [action: string]: 'all' | 'any' },
	needActionCounterId: string,
	counterPullEventName: string,
};

type BulkActionSelection = {
	actionType: string,
	memberIds: number[],
	trigger: ?HTMLElement,
};

export class MyDocuments
{
	#options: MyDocumentsGridOptions;
	#bulkActionPanel: ?BulkActionPanel = null;
	#bulkActionProcess: ?Object = null;
	#bulkProcessFactory: ?Function = null;
	#bulkProcessLoading = false;
	#bulkOperationRunning = false;
	#awaitingGridUpdate = false;
	#reloadRequested = false;
	#pullReloadPending = false;
	#dialogClosed = false;
	#focusTrigger: ?HTMLElement = null;
	#frozenGridContainer: ?HTMLElement = null;
	#downloadMenu: ?Object = null;
	#bulkDownloadInProgress = false;
	#gridUpdateTimeoutId: ?number = null;
	#decisionInProgress = false;
	#onGridUpdated = (event) => {
		if (!this.#isOwnGridEvent(event))
		{
			return;
		}

		this.#renderProcessingDecisions(this.#getGrid()?.getContainer());

		// the update replaces rows whole, so a menu left open has nothing to stay bound to
		this.#downloadMenu?.destroy();

		if (this.#bulkOperationRunning)
		{
			this.#freezeGrid();

			return;
		}

		if (this.#awaitingGridUpdate)
		{
			this.#completeGridUpdate();
		}
	};

	constructor(options: MyDocumentsGridOptions)
	{
		this.#options = options;
		// the panel follows the portal, not the page: rows with checkboxes come and go with every AJAX
		// update of the grid, and the panel has to be ready for the page that brings them back
		if (options.bulkActionAvailable && options.bulkActionLabels)
		{
			this.#bulkActionPanel = new BulkActionPanel({
				gridId: this.#getGridId(),
				labels: options.bulkActionLabels,
				aggregation: options.bulkActionAggregation,
				onApply: (selection) => this.#startBulkAction(selection),
			});
		}
	}

	subscribeOnGridEvents(): void
	{
		this.#bulkActionPanel?.subscribe();
		EventEmitter.subscribe('Grid::updated', this.#onGridUpdated);
	}

	applyBulkAction(actionType: 'approve' | 'reject' | 'download'): void
	{
		this.#bulkActionPanel?.apply(actionType);
	}

	openSignSliderByGridId(gridId: string): void
	{
		Event.ready(async () => {
			const gridContainer = document.querySelector(gridId);
			if (!gridContainer)
			{
				return;
			}

			this.#renderProcessingDecisions(gridContainer);

			Event.bind(gridContainer, 'click', async (event) => {
				// "Download" with a print version is wrapped and opens the format menu; the plain
				// download link without a print version is not wrapped and keeps its href
				const downloadMenu = event.target?.closest?.(DOWNLOAD_MENU_SELECTOR);
				if (downloadMenu)
				{
					event.preventDefault();
					await this.#openDownloadMenu(downloadMenu);

					return;
				}

				// the view button keeps an href to the file for keyboard and no-JS access, so the click
				// opens the viewer only after the navigation away from the list is cancelled
				const viewButton = event.target?.closest?.(VIEW_BUTTON_SELECTOR);
				if (viewButton)
				{
					event.preventDefault();
					await this.#openDocumentViewer(viewButton);

					return;
				}

				let target = event.target;
				if (Dom.hasClass(target, 'ui-btn-text'))
				{
					target = target.parentNode;
				}

				if (!Dom.hasClass(target, 'ui-btn') || !target.dataset.memberId)
				{
					return;
				}

				if (Dom.hasClass(target, 'sign-action-button'))
				{
					Dom.addClass(target, 'ui-btn-wait');

					const memberId = Number(target.dataset.memberId);
					Runtime.loadExtension('sign.v2.b2e.sign-link')
						.then((exports) => {
							return new exports.SignLink({ memberId }).openSlider({
								target,
								events: {
									onClose: async () => {
										await BX.ajax.runAction(
											'sign.api_v1.B2e.Document.Member.callStatus',
											{ json: { memberId } },
										);

										if (Type.isNil(PULL))
										{
											this.#reload();
										}
									},
								},
							});
						})
						.catch((error) => {
							console.error(error);
						})
						.finally(() => {
							Dom.removeClass(target, 'ui-btn-wait');
						});
					event.preventDefault();
				}
			});
		});
	}

	// a reviewed document is decided right in the row: the representative approves it or cancels it
	// with a reason, and neither goes through the signing slider
	#renderProcessingDecisions(container: ?HTMLElement): void
	{
		const placeholders = [...(container?.querySelectorAll(PROCESSING_DECISION_SELECTOR) ?? [])]
			.filter((placeholder: HTMLElement): boolean => {
				return placeholder.childElementCount === 0 && Type.isStringFilled(placeholder.dataset.documentUid);
			})
		;
		if (placeholders.length === 0)
		{
			return;
		}

		Runtime.loadExtension(BUTTONS_EXTENSION)
			.then((buttons: Object) => {
				placeholders.forEach((placeholder: HTMLElement) => {
					// another update of the grid may have filled the row while the buttons were loading
					if (placeholder.childElementCount > 0)
					{
						return;
					}

					const { documentUid } = placeholder.dataset;
					Dom.append(this.#createDecisionButton(buttons, {
						text: Loc.getMessage('SIGN_MY_DOCUMENTS_PROCESSING_APPROVE'),
						color: buttons.ButtonColor.SUCCESS,
						testid: 'sign-my-documents-processing-approve',
						decide: (decision) => decision.approve(documentUid),
					}), placeholder);
					Dom.append(this.#createDecisionButton(buttons, {
						text: Loc.getMessage('SIGN_MY_DOCUMENTS_PROCESSING_CANCEL'),
						color: buttons.ButtonColor.LIGHT_BORDER,
						testid: 'sign-my-documents-processing-cancel',
						decide: (decision) => decision.openCancelDialog(documentUid),
					}), placeholder);
				});
			})
			.catch((error) => {
				console.error(error);
			})
		;
	}

	#createDecisionButton(buttons: Object, options: {
		text: string,
		color: string,
		testid: string,
		decide: (decision: Object) => Promise<string>,
	}): HTMLElement
	{
		return new buttons.Button({
			text: options.text,
			color: options.color,
			size: buttons.ButtonSize.SMALL,
			round: true,
			dataset: { testid: options.testid },
			onclick: (button: Button, event: MouseEvent) => {
				event?.preventDefault();
				void this.#decide(button, options.decide);
			},
		}).render();
	}

	async #decide(button: Button, decide: (decision: Object) => Promise<string>): Promise<void>
	{
		if (this.#decisionInProgress)
		{
			return;
		}

		this.#decisionInProgress = true;
		button.setWaiting(true);
		try
		{
			const { ProcessingDecision } = await Runtime.loadExtension(PROCESSING_DECISION_EXTENSION);
			if (!Type.isFunction(ProcessingDecision))
			{
				throw new TypeError(`${PROCESSING_DECISION_EXTENSION} does not export ProcessingDecision`);
			}

			const result = await decide(new ProcessingDecision());
			if (DECISION_RESULTS_CHANGING_ROW.has(result))
			{
				this.#reload();
			}
		}
		catch (error)
		{
			console.error(error);
		}
		finally
		{
			button.setWaiting(false);
			this.#decisionInProgress = false;
		}
	}

	// the menu is built for the click and dies with its own closing: the grid replaces rows over
	// AJAX, and a menu kept alive would stay bound to a node that is already gone
	async #openDownloadMenu(downloadMenu: HTMLElement): Promise<void>
	{
		const { printUrl, archiveUrl } = downloadMenu.dataset;
		this.#downloadMenu?.destroy();
		try
		{
			const { Menu } = await Runtime.loadExtension(POPUP_EXTENSION);
			if (!Type.isFunction(Menu))
			{
				throw new TypeError(`${POPUP_EXTENSION} does not export Menu`);
			}

			const focusTrigger = () => {
				const trigger = downloadMenu.querySelector('.sign-grid-download-link') ?? downloadMenu;
				if (Type.isElementNode(trigger) && Type.isFunction(trigger.focus))
				{
					trigger.focus();
				}
			};

			const menu = new Menu({
				bindElement: downloadMenu,
				// MenuItem.focus() moves DOM focus only with a trap; the default Menu
				// skips it when useFocusTrapInDialogs is off, so force one here.
				focusTrap: { initialFocus: 'container' },
				items: [
					{ text: Loc.getMessage('SIGN_MY_DOCUMENTS_DOWNLOAD_PRINTED'), href: printUrl },
					{ text: Loc.getMessage('SIGN_MY_DOCUMENTS_DOWNLOAD_ARCHIVE'), href: archiveUrl },
				],
				events: {
					onPopupClose: () => menu.destroy(),
					onPopupDestroy: () => {
						if (this.#downloadMenu === menu)
						{
							this.#downloadMenu = null;
						}
						focusTrigger();
					},
				},
			});
			this.#downloadMenu = menu;
			menu.show();
			menu.getNavigation()?.focusFirst();
		}
		catch (error)
		{
			console.error(error);
		}
	}

	// the viewer is loaded on demand: it belongs to a single row action and must not come
	// with every opening of the list
	async #openDocumentViewer(viewButton: HTMLElement): Promise<void>
	{
		const { viewUrl, title, downloadUrl } = viewButton.dataset;
		try
		{
			const { openDocument } = await Runtime.loadExtension(VIEWER_EXTENSION);
			if (!Type.isFunction(openDocument))
			{
				throw new TypeError(`${VIEWER_EXTENSION} does not export openDocument`);
			}

			const actions = Type.isStringFilled(downloadUrl)
				? [{ type: 'download', href: downloadUrl }]
				: []
			;

			await openDocument({ viewUrl, title, actions });
		}
		catch (error)
		{
			console.error(error);
		}
	}

	#reload(): void
	{
		Event.ready(() => this.#getGrid()?.reload());
	}

	subscribeOnPullEvents(): void
	{
		Event.ready(() => {
			if (Type.isNil(PULL))
			{
				return;
			}

			PULL.subscribe({
				moduleId: 'sign',
				command: 'updateMyDocumentGrid',
				callback: () => {
					// changes made by the running operation arrive with its own final reload
					if (this.#bulkOperationRunning)
					{
						return;
					}

					if (this.#awaitingGridUpdate)
					{
						this.#pullReloadPending = true;

						return;
					}

					this.#reload();
				},
			});

			PULL.subscribe({
				moduleId: 'sign',
				command: this.#options?.counterPullEventName,
				callback: (params) => {
					if (!Type.isNumber(params?.needActionCount))
					{
						return;
					}

					if (!Type.isStringFilled(this.#options?.needActionCounterId))
					{
						return;
					}

					Event.EventEmitter.emit('BX.Sign.DocumentCounter.Item:updateCounter', {
						id: this.#options.needActionCounterId,
						count: params.needActionCount,
					});
				},
			});
		});
	}

	#startBulkAction(selection: BulkActionSelection): void
	{
		if (
			this.#bulkOperationRunning
			|| this.#awaitingGridUpdate
			|| this.#bulkProcessLoading
			|| this.#bulkActionProcess !== null
			|| this.#bulkDownloadInProgress
		)
		{
			return;
		}

		if (selection.actionType === BulkActionType.download)
		{
			void this.#openBulkDownloadMenu(selection);

			return;
		}

		this.#dialogClosed = false;
		this.#focusTrigger = selection.trigger ?? null;
		void this.#showBulkActionProcess(selection);
	}

	async #openBulkDownloadMenu(selection: BulkActionSelection): Promise<void>
	{
		const bindElement = selection.trigger ?? document.getElementById('sign-my-documents-bulk-action-download');
		if (bindElement === null)
		{
			return;
		}

		this.#downloadMenu?.destroy();
		try
		{
			const { Menu } = await Runtime.loadExtension(POPUP_EXTENSION);
			if (!Type.isFunction(Menu))
			{
				throw new TypeError(`${POPUP_EXTENSION} does not export Menu`);
			}

			const menu = new Menu({
				bindElement,
				// Same as row download: MenuItem.focus() needs an explicit trap when
				// useFocusTrapInDialogs is off, otherwise focusFirst leaves the trigger focused.
				focusTrap: { initialFocus: 'container' },
				items: [
					{
						text: Loc.getMessage('SIGN_MY_DOCUMENTS_DOWNLOAD_PRINTED'),
						onclick: () => {
							menu.close();
							void this.#downloadSelectedArchive(selection.memberIds, 'print');
						},
					},
					{
						text: Loc.getMessage('SIGN_MY_DOCUMENTS_DOWNLOAD_ARCHIVE'),
						onclick: () => {
							menu.close();
							void this.#downloadSelectedArchive(selection.memberIds, 'signed');
						},
					},
				],
				events: {
					onPopupClose: () => menu.destroy(),
					onPopupDestroy: () => {
						if (this.#downloadMenu === menu)
						{
							this.#downloadMenu = null;
						}

						if (Type.isElementNode(bindElement) && Type.isFunction(bindElement.focus))
						{
							bindElement.focus();
						}
					},
				},
			});
			this.#downloadMenu = menu;
			menu.show();
			menu.getNavigation()?.focusFirst();
		}
		catch (error)
		{
			console.error(error);
		}
	}

	async #downloadSelectedArchive(memberIds: number[], format: 'print' | 'signed'): Promise<void>
	{
		if (this.#bulkDownloadInProgress || memberIds.length === 0)
		{
			return;
		}

		this.#bulkDownloadInProgress = true;
		this.#bulkActionPanel?.setDisabled(true);
		const grid = this.#getGrid();
		const gridContainer = grid?.getContainer() ?? null;
		grid?.tableFade();
		Dom.attr(gridContainer, 'aria-busy', 'true');

		try
		{
			const [{ Api }, a11yExports] = await Promise.all([
				Runtime.loadExtension(API_EXTENSION),
				Runtime.loadExtension(A11Y_EXTENSION).catch(() => ({})),
			]);
			const LiveAnnouncer = a11yExports?.LiveAnnouncer;
			const { blob, fileName, skippedCount } = await (new Api()).myDocuments.downloadArchive(memberIds, format);
			if (skippedCount > 0)
			{
				const skipped = Loc.getMessage('SIGN_MY_DOCUMENTS_BULK_DOWNLOAD_SKIPPED', {
					'#COUNT#': String(skippedCount),
				});
				await this.#notify(skipped);
				LiveAnnouncer?.announce?.(skipped, 'polite');
			}

			this.#downloadBlobAsFile(blob, fileName ?? 'documents.zip');
		}
		catch (error)
		{
			console.error(error);
			if (Type.isStringFilled(error?.message))
			{
				const a11yExports = await Runtime.loadExtension(A11Y_EXTENSION).catch(() => ({}));
				a11yExports?.LiveAnnouncer?.announce?.(error.message, 'assertive');
			}
		}
		finally
		{
			grid?.tableUnfade();
			Dom.attr(gridContainer, 'aria-busy', null);
			this.#bulkDownloadInProgress = false;
			this.#bulkActionPanel?.setDisabled(false);
		}
	}

	#downloadBlobAsFile(blob: Blob, filename: string): void
	{
		const url = window.URL.createObjectURL(blob);
		const a = document.createElement('a');
		Dom.style(a, 'display', 'none');
		a.href = url;
		a.download = filename;
		Event.bind(a, 'click', (event) => event.stopPropagation());
		Dom.append(a, document.body);
		a.click();
		window.URL.revokeObjectURL(url);
		Dom.remove(a);
	}

	async #notify(content: string): Promise<void>
	{
		await Runtime.loadExtension(NOTIFICATION_EXTENSION);
		window.top.BX.UI.Notification.Center.notify({
			content,
			autoHideDelay: NOTIFICATION_AUTO_HIDE_DELAY,
		});
	}

	async #showBulkActionProcess(selection: BulkActionSelection): Promise<void>
	{
		this.#bulkProcessLoading = true;
		this.#bulkActionPanel?.setDisabled(true);
		try
		{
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
				onDialogClosed: (trigger) => {
					this.#dialogClosed = true;
					this.#focusTrigger = trigger ?? this.#focusTrigger;
					this.#bulkActionProcess = null;
					if (!this.#awaitingGridUpdate)
					{
						this.#restoreFocus();
					}
				},
			});
			this.#bulkActionProcess.show();
		}
		catch (error)
		{
			console.error(error);
			this.#notifyBulkProcessUnavailable();
			this.#focusTrigger = null;
		}
		finally
		{
			this.#bulkProcessLoading = false;
			if (!this.#bulkOperationRunning)
			{
				this.#bulkActionPanel?.setDisabled(false);
			}
		}
	}

	async #loadBulkProcessFactory(): Promise<Function>
	{
		if (this.#bulkProcessFactory === null)
		{
			const { BulkActionProcess } = await Runtime.loadExtension(BULK_PROCESS_EXTENSION);
			if (!Type.isFunction(BulkActionProcess))
			{
				throw new TypeError(`${BULK_PROCESS_EXTENSION} does not export BulkActionProcess`);
			}

			this.#bulkProcessFactory = (processOptions) => new BulkActionProcess(processOptions);
		}

		return this.#bulkProcessFactory;
	}

	#notifyBulkProcessUnavailable(): void
	{
		void Runtime.loadExtension(NOTIFICATION_EXTENSION)
			.then(({ UI }) => {
				UI.Notification.Center.notify({
					content: Loc.getMessage('SIGN_MY_DOCUMENTS_BULK_PROCESS_UNAVAILABLE'),
					autoHideDelay: NOTIFICATION_AUTO_HIDE_DELAY,
				});
			})
			.catch((error) => {
				console.error(error);
			})
		;
	}

	#finishBulkAction(): void
	{
		if (this.#reloadRequested)
		{
			return;
		}

		this.#reloadRequested = true;
		this.#bulkOperationRunning = false;
		this.#getGrid()?.getRows().unselectAll();
		if (!this.#requestGridUpdate())
		{
			this.#completeGridUpdate();
		}
	}

	#requestGridUpdate(): boolean
	{
		const grid = this.#getGrid();
		if (!Type.isObject(grid))
		{
			return false;
		}

		this.#awaitingGridUpdate = true;
		this.#startGridUpdateTimeout();
		grid.reload();

		return true;
	}

	#completeGridUpdate(): void
	{
		const hasPendingPullReload = this.#pullReloadPending;
		this.#awaitingGridUpdate = false;
		this.#pullReloadPending = false;
		this.#clearGridUpdateTimeout();
		this.#unfreezeGrid();
		if (this.#dialogClosed)
		{
			this.#restoreFocus();
		}

		// pull updates received while the grid was frozen are picked up by a single extra reload
		if (hasPendingPullReload)
		{
			this.#reload();
		}
	}

	// Grid::updated never arrives if the reload request fails, so the frozen grid needs a fallback release
	#startGridUpdateTimeout(): void
	{
		this.#clearGridUpdateTimeout();
		this.#gridUpdateTimeoutId = window.setTimeout(() => {
			this.#gridUpdateTimeoutId = null;
			if (this.#awaitingGridUpdate)
			{
				this.#completeGridUpdate();
			}
		}, GRID_UPDATE_TIMEOUT);
	}

	#clearGridUpdateTimeout(): void
	{
		if (this.#gridUpdateTimeoutId !== null)
		{
			window.clearTimeout(this.#gridUpdateTimeoutId);
			this.#gridUpdateTimeoutId = null;
		}
	}

	#freezeGrid(): void
	{
		const grid = this.#getGrid();
		if (!Type.isObject(grid))
		{
			return;
		}

		this.#bulkActionPanel?.setDisabled(true);
		const gridContainer = grid.getContainer();
		gridContainer.setAttribute('aria-busy', 'true');
		this.#disableGridCheckboxes(gridContainer);
		if (this.#frozenGridContainer !== gridContainer)
		{
			if (this.#frozenGridContainer !== null)
			{
				Event.unbind(this.#frozenGridContainer, 'click', this.#preventGridSelection);
				Event.unbind(this.#frozenGridContainer, 'keydown', this.#preventGridSelection);
			}

			this.#frozenGridContainer = gridContainer;
			Event.bind(gridContainer, 'click', this.#preventGridSelection);
			Event.bind(gridContainer, 'keydown', this.#preventGridSelection);
		}
		grid.tableFade();
	}

	#unfreezeGrid(): void
	{
		const grid = this.#getGrid();
		const gridContainer = grid?.getContainer() ?? this.#frozenGridContainer;
		if (gridContainer !== null)
		{
			gridContainer.setAttribute('aria-busy', 'false');
			gridContainer.querySelectorAll('[data-sign-bulk-disabled]').forEach((checkbox) => {
				const gridCheckbox = checkbox;
				gridCheckbox.disabled = gridCheckbox.dataset.signBulkDisabled === 'true';
				delete gridCheckbox.dataset.signBulkDisabled;
			});
			Event.unbind(gridContainer, 'click', this.#preventGridSelection);
			Event.unbind(gridContainer, 'keydown', this.#preventGridSelection);
		}

		grid?.tableUnfade();
		this.#bulkActionPanel?.setDisabled(false);
		this.#frozenGridContainer = null;
		this.#reloadRequested = false;
	}

	#disableGridCheckboxes(gridContainer: HTMLElement): void
	{
		gridContainer.querySelectorAll('input[type="checkbox"]').forEach((checkbox) => {
			const gridCheckbox = checkbox;
			if (!gridCheckbox.hasAttribute('data-sign-bulk-disabled'))
			{
				gridCheckbox.dataset.signBulkDisabled = gridCheckbox.disabled ? 'true' : 'false';
			}
			gridCheckbox.disabled = true;
		});
	}

	#preventGridSelection = (event): void => {
		if (event.target?.closest?.('input[type="checkbox"], .main-grid-row-checkbox, .main-grid-check-all'))
		{
			event.preventDefault();
			event.stopImmediatePropagation();
		}
	};

	#restoreFocus(): void
	{
		const trigger = this.#focusTrigger;
		const panel = document.querySelector('[data-testid="sign-my-documents-bulk-action-panel"]');
		const fallback = document.querySelector('[data-testid="sign-my-documents-bulk-action-approve"]')
			?? document.querySelector('[data-testid="sign-my-documents-bulk-action-reject"]')
			?? panel?.querySelector('button:not([disabled]), [tabindex="0"]')
		;
		const target = trigger?.isConnected ? trigger : fallback;
		if (Type.isFunction(target?.focus))
		{
			target.focus();
		}

		this.#focusTrigger = null;
	}

	#isOwnGridEvent(event): boolean
	{
		const [eventGrid] = event?.getCompatData?.() ?? [];
		const grid = this.#getGrid();

		return Type.isObject(eventGrid)
			&& (eventGrid === grid || eventGrid.getId?.() === this.#getGridId())
		;
	}

	#getGridId(): string
	{
		return this.#options.gridId ?? 'SIGN_B2E_MY_DOCUMENTS_GRID';
	}

	#getGrid(): ?BX.Main.grid
	{
		const gridId = this.#getGridId();

		return BX.Main.gridManager?.getInstanceById(gridId)
			?? BX.Main.gridManager?.getById(gridId)?.instance
			?? null
		;
	}
}
