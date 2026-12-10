import { resolveErrorHtml } from 'biconnector.error-message';
import { FileExport } from 'biconnector.file-export';
import { LoadingPopup } from 'biconnector.loading-popup';
import { MenuManager, type MenuItem, Popup as MainPopup, PopupManager } from 'main.popup';
import { Reflection, Loc, Text, ajax as Ajax, Tag, Runtime, Dom } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { AirButtonStyle, Button, ButtonSize, CancelButton } from 'ui.buttons';
import { Dialog as SystemDialog } from 'ui.system.dialog';
import { FocusKeeper, ROLE_ACTIONS, bindDialogFocus } from 'biconnector.focus-keeper';
import { DialogA11y } from 'biconnector.dialog-a11y';
import { FocusMonitor, LiveAnnouncer } from 'ui.a11y';
import { removeFilterValue } from './src/filter-values';

type CreateMenuItem = {
	id: string,
	text: string,
};

type Props = {
	gridId: ?string,
	isNeedShowTopMenuGuide: boolean,
	isNeedShowDraftGuide: boolean,
	isAvailableGroupManagement: boolean,
	createMenuItems: CreateMenuItem[],
	isGroupLevelSelected: boolean,
};

const NEW_GROUP_ID = 'new_T0';
/** The suffix the server keys the rows of groups with: groups and tables are numbered apart. */
const GROUP_ROW_SUFFIX = '_G';
const TABLE_GROUP_POPUP_ID = 'biconnector-table-group';
/** The field the filter of the section keeps its level in; the reports grid names it the same way. */
const GROUP_FILTER_FIELD = 'GROUPS.ID';

/** A window of a group that opens quicker than this is not announced as loading: its own focus tells enough. */
const GROUP_POPUP_LOADING_ANNOUNCE_DELAY_MS = 300;

const CREATE_MENU_ID = 'biconnector-dataset-creation-menu';
const CREATE_MENU_ITEM_NEW_GROUP = 'new-group';
/** What the items of the import open the slider with; the server names the items, the page acts. */
const CREATE_MENU_IMPORT_SOURCES = {
	'import-csv': 'csv',
	'external-connection': '1c',
};

/**
 * @namespace BX.BIConnector
 */
class ExternalDatasetManager
{
	#grid: BX.Main.grid;
	#filter: BX.Main.Filter;
	#isAvailableGroupManagement: boolean = false;
	#createMenuItems: CreateMenuItem[] = [];
	#isGroupLevelOnRender: boolean = false;
	#isGroupPopupOpening: boolean = false;
	#focusKeeper: FocusKeeper;

	constructor(props: Props)
	{
		this.#grid = BX.Main.gridManager.getById(props.gridId)?.instance;
		this.#filter = BX.Main.filterManager.getById(props.gridId);
		this.#focusKeeper = new FocusKeeper({
			grid: this.#grid,
			getFilterSearch: () => this.#filter?.getSearch?.()?.getInput?.() ?? null,
		});
		this.#focusKeeper.attach();
		// A table opens from the menu of its row by a handler of the server, past this list.
		this.#focusKeeper.watchRowMenuSliders();
		this.#isAvailableGroupManagement = props.isAvailableGroupManagement === true;
		this.#createMenuItems = Array.isArray(props.createMenuItems) ? props.createMenuItems : [];
		this.#isGroupLevelOnRender = props.isGroupLevelSelected === true;
		this.#subscribeToEvents();
		this.#initHints();
	}

	/**
	 * The level of the section is a condition of the filter and nothing else: the grid asks the
	 * server on its own, the slider is not reloaded, and the way back up is taking the condition off.
	 */
	handleGroupTitleClick(groupJson: Object): void
	{
		this.handleDatasetFilterChange({
			fieldId: GROUP_FILTER_FIELD,
			...groupJson,
		});
	}

	/**
	 * The menu of the create button of the panel.
	 *
	 * The menu is built anew at every opening and is never cached: the level of the section changes
	 * on the page itself - a group is entered by a click on its row, and the filter is applied
	 * without a reload - so the answer to "may a group be created right now" holds only for the
	 * moment it is asked.
	 */
	showCreationMenu(event: PointerEvent): void
	{
		const openedMenu = MenuManager.getMenuById(CREATE_MENU_ID);
		if (openedMenu)
		{
			openedMenu.close();

			return;
		}

		const menuPart = event.target;
		const menu = MenuManager.create({
			id: CREATE_MENU_ID,
			bindElement: menuPart,
			cacheable: false,
			closeByEsc: true,
			// Set explicitly: by default main.popup traps the focus only where ui.a11y enables it, and without
			// the trap the keyboard does not enter the menu and the arrows do not move in it.
			focusTrap: { initialFocus: 'container' },
			// While a popup fades in, main.popup keeps its trap idle, so a key pressed in that moment is lost.
			// The fading is set back before the show for the mouse only.
			animation: false,
			closeIcon: false,
			autoHide: true,
			angle: true,
			offsetLeft: 20,
			items: this.#createMenuItems.map((item: CreateMenuItem) => ({
				text: item.text,
				// A group inside a group does not exist, so on the level of a group the item is drawn
				// unavailable instead of being taken away.
				disabled: item.id === CREATE_MENU_ITEM_NEW_GROUP && this.#isGroupLevelSelected(),
				onclick: (clickEvent: MouseEvent, menuItem: MenuItem) => {
					// A disabled item of main.popup is only drawn so: the click still reaches the handler.
					if (menuItem.isDisabled())
					{
						return;
					}

					if (item.id === CREATE_MENU_ITEM_NEW_GROUP)
					{
						// The window of the group brings the focus back to the menu part of the Create button.
						this.#focusKeeper.setTarget({ element: menuPart });
					}

					menu.close();
					this.#runCreateMenuAction(item.id);
				},
			})),
		});

		const menuPartNode = event.currentTarget ?? event.target.closest('.ui-btn-menu');
		const popup = menu.getPopupWindow();
		popup.subscribe('onShow', () => {
			Dom.attr(menuPartNode, 'aria-expanded', 'true');
		});
		popup.subscribe('onClose', () => {
			Dom.attr(menuPartNode, 'aria-expanded', 'false');
		});

		const isKeyboard = FocusMonitor.Instance.getLastInputModality() === 'keyboard';
		popup.setAnimation(isKeyboard ? false : 'fading');
		menu.show();
	}

	#runCreateMenuAction(itemId: string): void
	{
		if (itemId === CREATE_MENU_ITEM_NEW_GROUP)
		{
			this.showCreationGroupPopup();

			return;
		}

		const source = CREATE_MENU_IMPORT_SOURCES[itemId];
		if (source)
		{
			BX.BIConnector.DatasetImportV2.Slider.open(source);
		}
	}

	/**
	 * Tells whether the section stands on a group right now.
	 *
	 * The level lives in the filter, and the filter of the page is the only one who knows it after
	 * the very first drawing. The answer of the server is kept for the moment the filter is not up
	 * yet, so that the item does not blink on the loading of the page.
	 */
	#isGroupLevelSelected(): boolean
	{
		const filterFieldsValues = this.#filter?.getFilterFieldsValues();
		if (!filterFieldsValues)
		{
			return this.#isGroupLevelOnRender;
		}

		const selectedGroups: string[] = filterFieldsValues[GROUP_FILTER_FIELD] ?? [];

		return selectedGroups.length > 0;
	}

	showCreationGroupPopup(): void
	{
		if (this.#isGroupLevelSelected())
		{
			return;
		}

		this.#openGroupPopup(NEW_GROUP_ID);
	}

	editGroup(groupId: number): void
	{
		this.#setGroupRowTarget(groupId);
		this.#openGroupPopup(`T${Text.toInteger(groupId)}`);
	}

	deleteGroup(groupId: number): void
	{
		this.#setGroupRowTarget(groupId);

		// The deletion cannot be undone, so the dialog opens with the focus on the safe answer.
		const cancelButton = new CancelButton({
			text: Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_POPUP_CAPTION_NO'),
			size: ButtonSize.LARGE,
			style: AirButtonStyle.PLAIN,
			useAirDesign: true,
			dataset: { autofocus: '' },
			onclick: () => dialog.hide(),
		});

		// The dialog repeats the one the reports grid asks a group deletion with: the destructive
		// answer is the accented one, the way out is plain.
		const contentNode = Tag.render`
			<div class="biconnector-delete-dataset-popup-content">
				${Text.encode(Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_GROUP_DELETE_MESSAGE'))}
			</div>
		`;
		const dialog = new SystemDialog({
			title: Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_GROUP_DELETE_TITLE'),
			content: contentNode,
			hasCloseButton: true,
			closeByEsc: true,
			hasOverlay: true,
			disableScrolling: true,
			centerButtons: [
				new Button({
					text: Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_GROUP_DELETE_CONFIRM'),
					size: ButtonSize.LARGE,
					style: AirButtonStyle.FILLED_ALERT,
					useAirDesign: true,
					onclick: (button) => {
						button.setWaiting();
						void this.#deleteGroupRequest(Text.toInteger(groupId)).finally(() => dialog.hide());
					},
				}),
				cancelButton,
			],
		});

		bindDialogFocus(dialog, this.#focusKeeper, { initialFocus: () => cancelButton.getContainer() });
		this.#bindDialogA11y(dialog, contentNode, () => cancelButton.getContainer());
		dialog.show();
	}

	/**
	 * The keeper of the focus binds the window first and returns the focus itself: the window only names
	 * itself after its title, keeps Tab inside and fits a narrow screen.
	 */
	#bindDialogA11y(dialog: SystemDialog, contentNode: HTMLElement, initialFocus: () => ?HTMLElement): DialogA11y
	{
		return DialogA11y.bind(dialog, contentNode, {
			initialFocus,
			restoreTarget: () => this.#filter?.getSearch?.()?.getInput?.() ?? null,
			narrow: true,
		});
	}

	#setGroupRowTarget(groupId: number): void
	{
		const id = Text.toInteger(groupId);
		this.#focusKeeper.setTarget({ rowId: `${id}${GROUP_ROW_SUFFIX}`, groupId: String(id), role: ROLE_ACTIONS });
	}

	#getRowActionsButton(rowId: string): ?HTMLElement
	{
		return this.#grid.getRows().getById(rowId)?.getActionsButton() ?? null;
	}

	#restoreFocusAfterGroupPopup(popup: ?MainPopup = null): void
	{
		const groupPopup = popup ?? PopupManager.getPopupById(TABLE_GROUP_POPUP_ID);
		this.#focusKeeper.restore('dialog', groupPopup?.getPopupContainer() ?? null);
	}

	#openGroupPopup(groupIdCode: string): void
	{
		if (!this.#isAvailableGroupManagement)
		{
			return;
		}

		if (this.#isGroupPopupOpening)
		{
			return;
		}

		this.#isGroupPopupOpening = true;
		// The window takes seconds to load while the focus stays on what opened it: the keyboard is told it is coming.
		const loadingAnnounceTimer = setTimeout(() => {
			const loading = Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_GROUP_LOADING_ARIA') ?? '';
			LiveAnnouncer.announce(loading);
		}, GROUP_POPUP_LOADING_ANNOUNCE_DELAY_MS);

		// The editor pulls in the entity selector and Vue, so it is loaded only when it is opened.
		Promise.all([
			Runtime.loadExtension('biconnector.table-group'),
			Ajax.runAction('biconnector.TableGroup.loadSettingsData', {}),
		])
			.then(([{ TableGroupPopup }, response]) => {
				TableGroupPopup.open({
					groupId: groupIdCode,
					groups: response.data.groups ?? [],
					tables: response.data.tables ?? [],
					saveEnabled: true,
				});
			})
			.catch((response) => {
				this.#notifyError(
					response,
					Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_GROUP_SAVE_ERROR'),
				);
			})
			.finally(() => {
				clearTimeout(loadingAnnounceTimer);
				this.#isGroupPopupOpening = false;
			});
	}

	// The chain of the action is a BX.Promise, and that one has no finally(): awaiting it here gives
	// back a native promise the caller closes its dialog by, whatever the answer of the server was.
	async #deleteGroupRequest(groupId: number): Promise<void>
	{
		try
		{
			await Ajax.runAction('biconnector.TableGroup.delete', {
				data: { groupId },
			});

			this.#focusKeeper.snapshot();
			this.#grid.reload();
		}
		catch (response)
		{
			this.#notifyError(
				response,
				Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_GROUP_SAVE_ERROR'),
			);
		}
	}

	#initHints(): void
	{
		const manager = BX.UI.Hint.createInstance({
			popupParameters: {
				autoHide: true,
			},
		});
		manager.init(this.#grid.getContainer());
	}

	#subscribeToEvents()
	{
		EventEmitter.subscribe('SidePanel.Slider:onMessage', (event) => {
			const [messageEvent] = event.getData();
			if (messageEvent.getEventId() === 'BIConnector.dataset-import:onDatasetCreated')
			{
				this.#focusKeeper.snapshot();
				this.#grid.reload();
				// The slider of the table closes after its save: the focus waits for it.
				this.#focusKeeper.restoreAfterSlider();
			}
		});

		EventEmitter.subscribe('Grid::updated', () => {
			this.#initHints();
		});

		// The popup of the rights slider writes by its own button here: the page opened it and only
		// redraws the list by the answer of that one save.
		EventEmitter.subscribe('BIConnector.TableGroupPopup:onGroupSaved', () => {
			this.#focusKeeper.snapshot();
			this.#grid.reload();
		});

		// The window of a group says it closes while its content is still in place; the global close is the fallback.
		EventEmitter.subscribe('BIConnector.TableGroupPopup:onPopupClose', () => {
			this.#restoreFocusAfterGroupPopup();
		});
		EventEmitter.subscribe('BX.Main.Popup:onAfterClose', (event: BaseEvent) => {
			const [popup] = event.getCompatData();
			if (popup?.getId?.() === TABLE_GROUP_POPUP_ID)
			{
				this.#restoreFocusAfterGroupPopup(popup);
			}
		});
	}

	handleCreatedByClick(ownerData: Object)
	{
		this.handleDatasetFilterChange({
			fieldId: 'CREATED_BY_ID',
			...ownerData,
		});
	}

	handleUpdatedByClick(ownerData: Object)
	{
		this.handleDatasetFilterChange({
			fieldId: 'UPDATED_BY_ID',
			...ownerData,
		});
	}

	handleSourceClick(sourceData: Object)
	{
		this.handleDatasetFilterChange({
			fieldId: 'SOURCE.ID',
			...sourceData,
		});
	}

	handleDatasetFilterChange(fieldData: Object)
	{
		const filterFieldsValues = this.#filter.getFilterFieldsValues();
		let currentFilteredField = filterFieldsValues[fieldData.fieldId] ?? [];
		let currentFilteredFieldLabel = filterFieldsValues[`${fieldData.fieldId}_label`] ?? [];

		if (fieldData.IS_FILTERED)
		{
			({ values: currentFilteredField, labels: currentFilteredFieldLabel } = removeFilterValue(
				currentFilteredField,
				currentFilteredFieldLabel,
				fieldData.ID,
			));
		}
		else if (!currentFilteredField.includes(fieldData.ID))
		{
			currentFilteredField.push(fieldData.ID);
			currentFilteredFieldLabel.push(fieldData.TITLE);
		}

		const filterApi = this.#filter.getApi();
		const filterToExtend = {};
		filterToExtend[fieldData.fieldId] = currentFilteredField;
		filterToExtend[`${fieldData.fieldId}_label`] = currentFilteredFieldLabel;

		this.#focusKeeper.snapshot('filter');
		filterApi.extendFilter(filterToExtend);
	}

	exportDataset(id)
	{
		this.#grid.tableFade();
		FileExport.getInstance().downloadOnce(id)
			.then(() => {
				this.#grid.tableUnfade();
			})
			.catch(() => {
				this.#grid.tableUnfade();
			});
	}

	deleteDataset(datasetId: number, datasetType: string)
	{
		const actionsButton = this.#getRowActionsButton(String(Text.toInteger(datasetId)));
		if (actionsButton)
		{
			this.#focusKeeper.setTarget({ element: actionsButton });
		}

		const callbacks = {
			loadData: () => this.#checkRelatedDatasets(datasetId),
			checkData: (result) => result.data && result.data.length > 0,
			onSuccess: ({ opener } = {}) => {
				this.#getRelatedDatasetsWarningPopup(datasetId, datasetType, opener ?? actionsButton).show();
			},
			onFail: ({ opener } = {}) => {
				this.#getDeleteDatasetPopup(datasetId, opener ?? actionsButton).show();
			},
		};

		const loadingPopupOptions = { callbacks };
		if (actionsButton)
		{
			loadingPopupOptions.opener = actionsButton;
		}

		const loadingPopup = new LoadingPopup(loadingPopupOptions);

		loadingPopup.showLoadPopup();
	}

	#getDeleteDatasetPopup(datasetId: number, opener: ?HTMLElement = null): MainPopup
	{
		const cancelButton = new Button({
			text: Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_POPUP_CAPTION_NO'),
			size: ButtonSize.LARGE,
			style: AirButtonStyle.FILLED,
			useAirDesign: true,
			dataset: { autofocus: '' },
			onclick: () => deleteDatasetPopupInstance.hide(),
		});

		const contentNode = this.#getDeleteDatasetPopupContent();
		const deleteDatasetPopupInstance = new SystemDialog({
			title: Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_POPUP_TITLE_MSGVER_2'),
			content: contentNode,
			centerButtons: [
				cancelButton,
				new Button({
					text: Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_POPUP_CAPTION_YES'),
					size: ButtonSize.LARGE,
					style: AirButtonStyle.PLAIN,
					useAirDesign: true,
					onclick: (button) => {
						button.setWaiting();
						this.deleteDatasetAjaxAction(datasetId)
							.then(() => {
								this.#focusKeeper.snapshot();
								this.#grid.reload();
								deleteDatasetPopupInstance.hide();
							})
							.catch((response) => {
								deleteDatasetPopupInstance.hide();
								this.#notifyError(
									response,
									Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_ERROR'),
								);
							})
						;
					},
				}),
			],
			hasOverlay: true,
			width: 400,
		});

		bindDialogFocus(deleteDatasetPopupInstance, this.#focusKeeper, {
			initialFocus: () => cancelButton.getContainer(),
			opener,
		});
		this.#bindDialogA11y(deleteDatasetPopupInstance, contentNode, () => cancelButton.getContainer());

		return deleteDatasetPopupInstance;
	}

	#getDeleteDatasetPopupContent(): HTMLElement
	{
		return Tag.render`
			<div class="biconnector-delete-dataset-popup-content">
				${Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_POPUP_DESCRIPTION_MSGVER_2')}
			</div>
		`;
	}

	deleteDatasetAjaxAction(datasetId: number): Promise
	{
		return Ajax.runAction('biconnector.externalsource.dataset.delete', {
			data: {
				id: datasetId,
			},
		});
	}

	createExternalDataset(datasetId: number): void
	{
		this.#grid.tableFade();
		Ajax.runAction(
			'biconnector.externalsource.dataset.getCreateUrl',
			{
				data: {
					id: datasetId,
				},
			},
		)
			.then((response) => {
				const link = response.data;
				if (link)
				{
					window.open(link, '_blank').focus();
				}
				this.#grid.tableUnfade();
			})
			.catch((response) => {
				this.#grid.tableUnfade();
				this.#notifyError(
					response,
					Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_ERROR_SUPERSET_MSGVER_1'),
				);
			})
		;
	}

	createExternalDatasetByName(tableName: string): void
	{
		this.#grid.tableFade();
		Ajax.runAction(
			'biconnector.externalsource.dataset.getCreateUrlByName',
			{
				data: {
					tableName,
				},
			},
		)
			.then((response) => {
				const link = response.data;
				if (link)
				{
					window.open(link, '_blank').focus();
				}
				this.#grid.tableUnfade();
			})
			.catch((response) => {
				this.#grid.tableUnfade();
				this.#notifyError(
					response,
					Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_ERROR_SUPERSET_MSGVER_1'),
				);
			})
		;
	}

	showSupersetError(): void
	{
		BX.UI.Notification.Center.notify({
			content: Text.encode(Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_ERROR_SUPERSET_MSGVER_1')),
		});
	}

	#notifyError(response: Object, fallbackMessage: string): void
	{
		BX.UI.Notification.Center.notify({
			content: resolveErrorHtml(response, fallbackMessage),
		});
	}

	#checkRelatedDatasets(datasetId: number): Promise<Array>
	{
		return Ajax.runAction('biconnector.externalsource.dataset.getRelatedSupersetDatasets', {
			data: {
				id: datasetId,
			},
		});
	}

	#getRelatedDatasetsWarningPopup(datasetId: number, datasetType: string, opener: ?HTMLElement = null): MainPopup
	{
		const warningContent = this.#getWarningDatasetPopupContent();
		// The dataset opens in a slider of its own, which takes the focus: the list does not pull it back.
		let isLeaving = false;
		let dialogA11y: ?DialogA11y = null;

		const cancelButton = new Button({
			text: Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_POPUP_CAPTION_NO'),
			size: ButtonSize.LARGE,
			style: AirButtonStyle.FILLED,
			useAirDesign: true,
			dataset: { autofocus: '' },
			onclick: () => popup.hide(),
		});

		const popup = new SystemDialog({
			title: Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_WARNING_TITLE'),
			content: warningContent,
			centerButtons: [
				cancelButton,
				new Button({
					text: Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_WARNING_GO_BUTTON'),
					size: ButtonSize.LARGE,
					style: AirButtonStyle.PLAIN,
					useAirDesign: true,
					onclick: () => {
						isLeaving = true;
						dialogA11y?.skipRestore();
						BX.BIConnector.DatasetImportV2.Slider.open(datasetType, datasetId, {}, {
							properties: {
								isOpenInitially: false,
								isOpenOnLoadData: false,
							},
							fields: {
								isOpenInitially: false,
								isOpenOnLoadData: false,
							},
						});
						popup.hide();
					},
				}),
			],
			hasOverlay: true,
			width: 400,
		});

		bindDialogFocus(popup, this.#focusKeeper, {
			initialFocus: () => cancelButton.getContainer(),
			opener,
			shouldRestore: () => !isLeaving,
		});
		dialogA11y = this.#bindDialogA11y(popup, warningContent, () => cancelButton.getContainer());

		return popup;
	}

	#getWarningDatasetPopupContent(): HTMLElement
	{
		return Tag.render`
			<div class="biconnector-delete-dataset-popup-content">
				${Loc.getMessage('BICONNECTOR_SUPERSET_EXTERNAL_DATASET_GRID_DELETE_WARNING_TEXT')}
			</div>
		`;
	}
}

Reflection.namespace('BX.BIConnector').ExternalDatasetManager = ExternalDatasetManager;
