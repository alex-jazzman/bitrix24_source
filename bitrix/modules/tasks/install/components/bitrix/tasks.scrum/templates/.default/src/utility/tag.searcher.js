import { Loc, Type, Dom } from 'main.core';
import { EventEmitter } from 'main.core.events';
import type { BaseEvent } from 'main.core.events';

import type { Dialog, DialogOptions, ItemOptions } from 'ui.entity-selector';

import type { Filter } from '../service/filter';

import type { RequestSender } from './request.sender';
import type { Input } from './input';
import { hasFocusInsidePopups, restoreFocusToTrigger as restoreFocus } from './trigger.focus';
import { renderErrorAlert } from './tag.searcher.messages';
import { connectActionPanelDialogState } from './action.panel.dialog.state';

import type { EpicType } from '../item/task/epic';

type Params = {
	requestSender: RequestSender,
	filter: Filter,
	groupId: number,
	tagsAreConverting: number,
}

const TAG_ALERT_CLASS = 'tasks-scrum-tag-already-exists-alert';
const TAG_ALERT_TYPE = 'ui-alert ui-alert-xs ui-alert-danger';
const TAG_DIALOG_TEST_ID = 'tasks-scrum-tag-dialog';
const EPIC_DIALOG_TEST_ID = 'tasks-scrum-epic-dialog';
const CONVERTING_MESSAGE_TEST_ID = 'tasks-scrum-tags-converting-message';

type SearchType = 'tag' | 'epic';

type SearchPendingToken = {
	generation: number,
	revision: number,
	fragment: string,
}

type PendingTagRequest = {
	promise: Promise,
	activeToken: SearchPendingToken,
}

export class TagSearcher extends EventEmitter
{
	constructor(params: Params)
	{
		super(params);

		this.setEventNamespace('BX.Tasks.Scrum.TagSearcher');

		this.requestSender = params.requestSender;
		this.filterService = params.filter;
		this.groupId = parseInt(params.groupId, 10);
		this.tagsAreConverting = params.tagsAreConverting;

		this.messageViewed = false;

		this.searchDialogGeneration = 0;
		this.currentSearchDialogGeneration = 0;
		this.currentSearchSession = null;
		this.tagSearchSession = null;
		this.epicSearchSession = null;
	}

	addEpicToSearcher(epic: EpicType, selected = false)
	{
		const epicDialogItem = this.getEpicDialogItem(epic);

		if (selected)
		{
			epicDialogItem.selected = true;
			epicDialogItem.sort = 1;
		}

		if (this.epicDialog)
		{
			this.epicDialog.addItem(epicDialogItem);
		}

		if (this.epicSearchDialog)
		{
			this.epicSearchDialog.addItem(epicDialogItem);
		}
	}

	removeEpicFromSearcher(epic: EpicType)
	{
		if (this.epicDialog)
		{
			this.epicDialog.removeItem(this.getEpicDialogItem(epic));
		}

		if (this.epicSearchDialog)
		{
			this.epicSearchDialog.removeItem(this.getEpicDialogItem(epic));
		}
	}

	getEpicDialogItem(epic: EpicType): ItemOptions
	{
		return {
			id: epic.id,
			entityId: 'epic-selector',
			title: epic.name,
			tabs: 'recents',
			avatarOptions: {
				bgColor: epic.color,
				bgImage: 'none'
			}
		};
	}

	canShowTagsDialog(): boolean
	{
		return !this.tagsAreConverting;
	}

	// widget on scrum (ex task)
	showTagsDialog(item: Item, targetNode: HTMLElement, lifecycleId: ?number = null)
	{
		if (!this.canShowTagsDialog())
		{
			this.showConvertingMessage();
			return;
		}
		let choiceWasMade = false;
		let focusWasInsideDialog = false;
		const groupId = this.groupId;
		const statusSuccess = { status: false };
		const tagDialog = new BX.UI.EntitySelector.Dialog({
			id: item.getId().toString(),
			targetNode: targetNode,
			ariaLabel: Loc.getMessage('TASKS_SCRUM_A11Y_TAG_DIALOG_LABEL'),
			width: 400,
			height: 300,
			multiple: true,
			dropdownMode: true,
			enableSearch: true,
			compactView: true,
			searchOptions: {
				allowCreateItem: false,
			},
			footer: BX.Tasks.EntitySelector.Footer,
			footerOptions: {
				userId: this.userId,
				groupId: groupId,
				onCreateTag: () => this.createTaskTag(tagDialog, statusSuccess, item, lifecycleId),
			},
			offsetTop: 12,
			entities: [
				{
					id: 'task-tag',
					options: {
						groupId: this.groupId,
						taskId: item.getSourceId(),
					},
				},
			],
			clearUnavailableItems: true,
			events: {
				'onLoad': (baseEvent: BaseEvent) => {
					Dom.style(baseEvent.getTarget().getFooterContainer(), 'zIndex', 1);
					this.hideDialogLabel(baseEvent.getTarget());
				},
				'Item:onSelect': (event) => {
					choiceWasMade = true;
					const selectedItem = event.getData().item;
					const dialog = event.getTarget();
					selectedItem.setSort(1);
					dialog.getTab('all').getRootNode().addItem(selectedItem);
					const tag = selectedItem.getTitle();
					this.emit('attachTagToTask', { tag, lifecycleId });
				},
				'Item:onDeselect': (event) => {
					choiceWasMade = true;
					const deselectedItem = event.getData().item;
					const tag = deselectedItem.getTitle();
					this.emit('deAttachTagToTask', { tag, lifecycleId });
				},
				'onSearch': event => {
					this.onSearchCallback(event);
				},
			},
		});

		this.tagDialog = tagDialog;

		const releaseTagDialog = () => {
			if (this.tagDialog === tagDialog)
			{
				this.tagDialog = null;
			}
		};

		tagDialog.subscribe('onHide', () => {
			if (choiceWasMade)
			{
				this.emit('hideTagDialog', { focusWasInsideDialog, lifecycleId });
			}

			this.restoreFocusToTrigger(targetNode, tagDialog.getPopup().getPopupContainer());

			tagDialog.destroy();
		});

		connectActionPanelDialogState({
			publisher: this,
			dialog: tagDialog,
			surface: 'tags',
			lifecycleId,
			closeEvents: ['onHide', 'onDestroy'],
			releaseDialog: releaseTagDialog,
		});

		tagDialog.show();

		const tagPopup = tagDialog.getPopup();

		Dom.attr(tagPopup.getPopupContainer(), 'data-testid', TAG_DIALOG_TEST_ID);

		// onHide arrives from the popup onAfterClose, when the container is already hidden
		tagPopup.subscribe('onClose', () => {
			// the flag is read from the still-current dialog, so it is taken before the reference is released
			focusWasInsideDialog = this.hasFocusInsideActionPanelDialog();

			// the popup keeps animating for another 200ms, but the window is already leaving: the next
			// Escape and the next click on the button must not count it as open
			releaseTagDialog();
		});
	}

	showEpicDialog(item: Item, targetNode: HTMLElement, lifecycleId: ?number = null)
	{
		const currentEpic = item.getEpic().getValue();

		const preselectedItems = [];
		if (currentEpic)
		{
			preselectedItems.push(['epic-selector' , currentEpic.id]);
		}

		let choiceWasMade = false;
		let focusWasInsideDialog = false;

		const epicDialog = new BX.UI.EntitySelector.Dialog({
			id: item.getId(),
			targetNode: targetNode,
			ariaLabel: Loc.getMessage('TASKS_SCRUM_A11Y_EPIC_DIALOG_LABEL'),
			width: 400,
			height: 300,
			multiple: false,
			dropdownMode: true,
			enableSearch: true,
			offsetTop: 12,
			context: 'epic-selector-' + this.groupId,
			preselectedItems: preselectedItems,
			entities: [
				{
					id: 'epic-selector',
					options: {
						groupId: this.groupId
					},
					dynamicLoad: true,
					dynamicSearch: true
				}
			],
			searchOptions: {
				allowCreateItem: true,
				footerOptions: {
					label: Loc.getMessage('TASKS_SCRUM_SEARCHER_ACTIONS_EPIC_ADD'),
				},
			},
			hideOnSelect: false,
			hideOnDeselect: false,
			events: {
				'Search:onItemCreateAsync': (event) => {
					return new Promise((resolve) => {
						const { searchQuery } = event.getData();
						const epicName = searchQuery.getQuery();
						this.createEpic(epicName)
							.then((epic: EpicType) => {
								this.addEpicToSearcher(epic, true);
								this.filterService.addItemToListTypeField('EPIC', {
									NAME: epic.name.trim(),
									VALUE: String(epic.id),
								});
								this.emit('updateItemEpic', { epic, lifecycleId });
								choiceWasMade = true;
								if (isCurrentEpicDialog())
								{
									epicDialog.hide();
								}
								resolve();
							})
						;
					});
				},
				'Item:onSelect': (event) => {
					choiceWasMade = true;
					const selectedItem = event.getData().item;
					this.getEpic(selectedItem.getId())
						.then((epic: EpicType) => {
							this.emit('updateItemEpic', { epic, lifecycleId });
							if (isCurrentEpicDialog())
							{
								epicDialog.hide();
							}
						})
					;
				},
				'Item:onDeselect': () => {
					setTimeout(() => {
						choiceWasMade = true;
						if (isCurrentEpicDialog() && epicDialog.getSelectedItems().length === 0)
						{
							this.emit('updateItemEpic', { epic: null, lifecycleId });
							epicDialog.hide();
						}
					}, 50);
				},
			},
			tagSelectorOptions: {
				textBoxWidth: 340,
				placeholder: Loc.getMessage('TASKS_SCRUM_ITEM_EPIC_SEARCHER_PLACEHOLDER'),
			},
		});

		this.epicDialog = epicDialog;

		// an answer of an already replaced window must leave the current one alone
		const isCurrentEpicDialog = (): boolean => this.epicDialog === epicDialog;

		const releaseEpicDialog = () => {
			if (isCurrentEpicDialog())
			{
				this.epicDialog = null;
			}
		};

		epicDialog.subscribe('onHide', () => {
			if (choiceWasMade)
			{
				this.emit('hideEpicDialog', { focusWasInsideDialog, lifecycleId });
			}

			this.restoreFocusToTrigger(targetNode, epicDialog.getPopup().getPopupContainer());

			epicDialog.destroy();
		});

		connectActionPanelDialogState({
			publisher: this,
			dialog: epicDialog,
			surface: 'epic',
			lifecycleId,
			closeEvents: ['onHide', 'onDestroy'],
			releaseDialog: releaseEpicDialog,
		});

		epicDialog.show();

		const epicPopup = epicDialog.getPopup();

		Dom.attr(epicPopup.getPopupContainer(), 'data-testid', EPIC_DIALOG_TEST_ID);

		// onHide arrives from the popup onAfterClose, when the container is already hidden
		epicPopup.subscribe('onClose', () => {
			// the flag is read from the still-current dialog, so it is taken before the reference is released
			focusWasInsideDialog = this.hasFocusInsideActionPanelDialog();

			// the popup keeps animating for another 200ms, but the window is already leaving: the next
			// Escape and the next click on the button must not count it as open
			releaseEpicDialog();
		});
	}

	isEpicDialogShown(): boolean
	{
		return this.epicDialog && this.epicDialog.isOpen();
	}

	hasActionPanelDialog(): boolean
	{
		return Boolean(
			(this.epicDialog && this.epicDialog.isOpen())
			|| (this.tagDialog && this.tagDialog.isOpen())
		);
	}

	closeActionPanelDialogs()
	{
		if (this.epicDialog)
		{
			this.epicDialog.hide();
		}

		if (this.tagDialog)
		{
			this.tagDialog.hide();
		}
	}

	hasFocusInsideActionPanelDialog(): boolean
	{
		return hasFocusInsidePopups(this.getActionPanelDialogPopups(), document);
	}

	getActionPanelDialogPopups(): Array<Object>
	{
		return [
			(this.tagDialog ? this.tagDialog.getPopup() : null),
			(this.epicDialog ? this.epicDialog.getPopup() : null),
		].filter((popup: ?Object) => Boolean(popup));
	}

	restoreFocusToTrigger(trigger: ?HTMLElement, closingContainer: ?HTMLElement)
	{
		restoreFocus(trigger, document, closingContainer);
	}

	announce(message: string, politeness: string = 'polite')
	{
		this.emit('a11yAnnounce', {message, politeness});
	}

	createSearchDialog(options: DialogOptions): Dialog
	{
		return new BX.UI.EntitySelector.Dialog(options);
	}

	getSuggestionListTabOptions(phraseCode: string): Object
	{
		const title = Loc.getMessage(phraseCode);

		return Type.isStringFilled(title)
			? { recentTabOptions: { title }, searchTabOptions: { title } }
			: {}
		;
	}

	createSearchSession(searchType: SearchType, inputObject: Input, enteredQuery: string): Object
	{
		const session = {
			generation: ++this.searchDialogGeneration,
			searchType,
			inputObject,
			inputContainer: inputObject.getNode(),
			inputNode: inputObject.getInputNode(),
			dialog: null,
			dialogHandlers: {},
			popupHandlers: {},
			inputHandlers: {},
			inputKeyupHandler: null,
			alert: null,
			fragment: enteredQuery,
			revision: 0,
			pendingTokens: new Set(),
			pendingTagRequests: new Map(),
			visible: false,
			closing: false,
			hidden: false,
			released: false,
		};
		session.inputKeyupHandler = (event: KeyboardEvent) => {
			if (event.key === 'Escape')
			{
				this.handleSearchPopupClose(session);
			}
		};
		session.popupHandlers = {
			onClose: () => this.handleSearchPopupClose(session),
		};

		session.dialogHandlers = {
			onShow: () => this.handleSearchDialogShow(session),
			onHide: () => this.handleSearchDialogHide(session),
			onDestroy: () => this.handleSearchDialogDestroy(session),
			'Tab:onSelect': (event: BaseEvent) => this.handleSearchTabSelect(session, event),
			'ItemNode:onFocus': (event: BaseEvent) => this.handleSearchItemNodeFocus(session, event),
			'ItemNode:onUnfocus': () => this.handleSearchItemNodeUnfocus(session),
		};

		return session;
	}

	registerSearchSession(session: Object, dialog: Dialog)
	{
		session.dialog = dialog;

		this.currentSearchSession = session;
		this.currentSearchDialogGeneration = session.generation;

		if (session.searchType === 'tag')
		{
			this.tagSearchSession = session;
			this.tagSearchDialog = dialog;
		}
		else
		{
			this.epicSearchSession = session;
			this.epicSearchDialog = dialog;
		}

		Object.entries(session.inputHandlers).forEach(([eventName, handler]) => {
			session.inputObject.subscribe(eventName, handler);
		});
		session.inputNode.addEventListener('keyup', session.inputKeyupHandler);
	}

	getSearchDialogId(inputObject: Input, searchType: SearchType, generation: number): string
	{
		return `${inputObject.getNodeId()}-${searchType}-search-${generation}`;
	}

	isCurrentSearchSession(session: Object): boolean
	{
		if (
			session.released
			|| this.currentSearchSession !== session
			|| this.currentSearchDialogGeneration !== session.generation
			|| session.inputObject.getNode() !== session.inputContainer
		)
		{
			return false;
		}

		return session.searchType === 'tag'
			? this.tagSearchDialog === session.dialog
			: this.epicSearchDialog === session.dialog
		;
	}

	isInteractiveSearchSession(session: Object): boolean
	{
		return this.isCurrentSearchSession(session) && session.visible && !session.closing;
	}

	setSearchFragment(session: Object, fragment: ?string)
	{
		if (session.fragment === fragment)
		{
			return;
		}

		this.removeSearchSessionAlert(session);
		session.fragment = fragment;
		session.revision++;
	}

	removeSearchSessionAlert(session: Object)
	{
		if (session.alert)
		{
			Dom.remove(session.alert);
			session.alert = null;
		}
	}

	createSearchPendingToken(session: Object, fragment: string): SearchPendingToken
	{
		const token = {
			generation: session.generation,
			revision: ++session.revision,
			fragment,
		};

		session.pendingTokens.add(token);

		return token;
	}

	isCurrentSearchPendingToken(session: Object, token: SearchPendingToken): boolean
	{
		return this.isCurrentSearchSession(session)
			&& session.pendingTokens.has(token)
			&& token.generation === session.generation
			&& token.revision === session.revision
		;
	}

	finishSearchPendingToken(session: Object, token: SearchPendingToken)
	{
		session.pendingTokens.delete(token);

		if (
			session.pendingTokens.size === 0
			&& session.hidden
		)
		{
			this.releaseSearchSession(session);
		}
	}

	closeSearchSession(session: Object, fragmentChanged = false)
	{
		if (session.released)
		{
			return;
		}

		if (fragmentChanged)
		{
			this.setSearchFragment(session, null);
		}

		if (session.hidden)
		{
			if (session.pendingTokens.size === 0)
			{
				this.releaseSearchSession(session);
			}

			return;
		}

		if (session.closing)
		{
			return;
		}

		this.handleSearchPopupClose(session);
		session.dialog.hide();
	}

	releaseSearchSession(session: Object, destroyDialog = true)
	{
		if (session.released)
		{
			return;
		}

		session.released = true;
		this.removeSearchSessionAlert(session);
		session.visible = false;

		Object.entries(session.inputHandlers).forEach(([eventName, handler]) => {
			session.inputObject.unsubscribe(eventName, handler);
		});
		session.inputNode.removeEventListener('keyup', session.inputKeyupHandler);

		Object.entries(session.dialogHandlers).forEach(([eventName, handler]) => {
			session.dialog.unsubscribe(eventName, handler);
		});
		Object.entries(session.popupHandlers).forEach(([eventName, handler]) => {
			session.dialog.getPopup().unsubscribe(eventName, handler);
		});

		if (destroyDialog)
		{
			session.dialog.destroy();
		}

		if (this.currentSearchSession === session)
		{
			this.currentSearchSession = null;
		}

		if (this.tagSearchSession === session)
		{
			this.tagSearchSession = null;
			if (this.tagSearchDialog === session.dialog)
			{
				this.tagSearchDialog = null;
			}
		}

		if (this.epicSearchSession === session)
		{
			this.epicSearchSession = null;
			if (this.epicSearchDialog === session.dialog)
			{
				this.epicSearchDialog = null;
			}
		}
	}

	handleSearchDialogShow(session: Object)
	{
		if (!this.isCurrentSearchSession(session) || session.closing || session.hidden)
		{
			this.closeSearchSession(session);
			return;
		}

		session.visible = true;
		session.hidden = false;

		const activeTab = session.dialog.getActiveTab();
		if (Type.isNil(activeTab))
		{
			session.inputObject.closeAutocomplete();
			return;
		}

		session.inputObject.openAutocomplete(activeTab.getListBoxId());
		session.inputObject.setAutocompleteActiveOption(session.dialog.getFocusedNode()?.getId());
	}

	handleSearchPopupClose(session: Object)
	{
		if (session.released || session.closing)
		{
			return;
		}

		session.visible = false;
		session.closing = true;

		if (this.isCurrentSearchSession(session))
		{
			this.removeSearchSessionAlert(session);
			session.inputObject.closeAutocomplete();
		}
	}

	handleSearchDialogHide(session: Object)
	{
		if (session.released)
		{
			return;
		}

		this.removeSearchSessionAlert(session);
		session.visible = false;
		session.closing = true;
		session.hidden = true;

		if (session.pendingTokens.size === 0)
		{
			this.releaseSearchSession(session);
		}
	}

	handleSearchDialogDestroy(session: Object)
	{
		if (session.released)
		{
			return;
		}

		this.handleSearchPopupClose(session);
		this.removeSearchSessionAlert(session);
		this.releaseSearchSession(session, false);
	}

	handleSearchTabSelect(session: Object, event: BaseEvent)
	{
		if (!this.isInteractiveSearchSession(session))
		{
			return;
		}

		session.inputObject.setAutocompleteActiveOption(null);
		session.inputObject.setAutocompleteListbox(event.getData().tab.getListBoxId());
	}

	handleSearchItemNodeFocus(session: Object, event: BaseEvent)
	{
		if (this.isInteractiveSearchSession(session))
		{
			session.inputObject.setAutocompleteActiveOption(event.getData().node.getId());
		}
	}

	handleSearchItemNodeUnfocus(session: Object)
	{
		if (this.isInteractiveSearchSession(session))
		{
			session.inputObject.setAutocompleteActiveOption(null);
		}
	}

	showSearchSession(session: Object, enteredQuery: string)
	{
		this.setSearchFragment(session, enteredQuery);
		session.dialog.show();
		this.handleSearchDialogShow(session);
		session.dialog.search(enteredQuery);
	}

	prepareTagSearchSession(inputObject: Input, enteredQuery: string): Object
	{
		const currentSession = this.currentSearchSession;
		if (
			currentSession
			&& this.isCurrentSearchSession(currentSession)
			&& currentSession.searchType === 'tag'
			&& currentSession.inputObject === inputObject
			&& !currentSession.hidden
			&& !currentSession.closing
		)
		{
			return currentSession;
		}

		if (currentSession && !currentSession.released && !currentSession.hidden)
		{
			this.closeSearchSession(currentSession, true);
		}

		const session = this.createSearchSession('tag', inputObject, enteredQuery);

		session.dialogHandlers.onLoad = (event: BaseEvent) => this.handleTagSearchDialogLoad(session, event);
		session.dialogHandlers.onSearch = (event: BaseEvent) => {
			if (this.isCurrentSearchSession(session))
			{
				this.onSearchCallback(event);
			}
		};
		session.dialogHandlers['Item:onSelect'] = (event: BaseEvent) => {
			this.handleTagSearchItemSelect(session, event);
		};

		session.inputHandlers.onEnter = () => this.handleTagSearchEnter(session);
		session.inputHandlers.onMetaEnter = () => this.handleTagSearchMetaEnter(session);
		session.inputHandlers.onAutocompleteSelect = () => this.handleSearchAutocompleteSelect(session);

		const dialog = this.createSearchDialog({
			id: this.getSearchDialogId(inputObject, 'tag', session.generation),
			targetNode: inputObject.getNode(),
			width: inputObject.getNode().offsetWidth,
			height: 210,
			multiple: false,
			dropdownMode: true,
			compactView: true,
			enableSearch: false,
			popupOptions: {
				focusTrap: false,
				events: session.popupHandlers,
			},
			entities: [
				{
					id: 'task-tag',
					options: {
						groupId: this.groupId,
					},
				},
			],
			tabOptions: {
				visible: false,
			},
			...this.getSuggestionListTabOptions('TASKS_SCRUM_TASK_ADD_INPUT_TAG_LIST_TITLE'),
			searchOptions: {
				allowCreateItem: false,
			},
			footer: BX.Tasks.EntitySelector.Footer,
			footerOptions: {
				userId: this.userId,
				groupId: this.groupId,
				onCreateTag: () => this.createTagFromSearchSession(session),
			},
			clearUnavailableItems: true,
			events: session.dialogHandlers,
		});

		this.registerSearchSession(session, dialog);

		return session;
	}

	handleTagSearchDialogLoad(session: Object, event: BaseEvent)
	{
		if (!this.isCurrentSearchSession(session))
		{
			return;
		}

		const dialog = event.getTarget();
		Dom.style(dialog.getFooterContainer(), 'zIndex', 1);
		this.hideDialogLabel(dialog);
	}

	handleTagSearchEnter(session: Object)
	{
		if (!this.isInteractiveSearchSession(session))
		{
			return;
		}

		const searchTab = session.dialog.getSearchTab();
		if (!Type.isNil(searchTab) && searchTab.isEmptyResult())
		{
			session.dialog.hide();
			session.inputNode.focus();
		}
	}

	handleSearchAutocompleteSelect(session: Object)
	{
		if (this.isInteractiveSearchSession(session))
		{
			session.dialog.getFocusedNode()?.click();
		}
	}

	handleTagSearchMetaEnter(session: Object)
	{
		if (this.isInteractiveSearchSession(session))
		{
			this.createTagFromSearchSession(session);
		}
	}

	getTagNameFromSearchSession(session: Object): string
	{
		const regex = new RegExp('\\s|#$', 'm');
		const currentPiece = session.inputNode.value.split(regex).pop();

		return currentPiece.replace('#', '').trim();
	}

	normalizeTagCreationName(tagName: string): string
	{
		return tagName.trim().toLowerCase();
	}

	createTagFromSearchSession(session: Object): Promise
	{
		if (!this.isInteractiveSearchSession(session))
		{
			return Promise.resolve();
		}

		const tagName = this.getTagNameFromSearchSession(session);
		if (tagName === '')
		{
			return Promise.resolve();
		}

		const normalizedTagName = this.normalizeTagCreationName(tagName);
		const pendingEntry: ?PendingTagRequest = session.pendingTagRequests.get(normalizedTagName);
		if (pendingEntry)
		{
			if (!this.isCurrentSearchPendingToken(session, pendingEntry.activeToken))
			{
				this.finishSearchPendingToken(session, pendingEntry.activeToken);
				pendingEntry.activeToken = this.createSearchPendingToken(session, tagName);
			}

			return pendingEntry.promise;
		}

		this.setSearchFragment(session, tagName);
		const token = this.createSearchPendingToken(session, tagName);
		const data = {
			newTag: tagName,
			groupId: this.groupId,
			taskId: 0,
			action: 'add',
		};

		let entry: PendingTagRequest;
		const operation = Promise.resolve()
			.then(() => this.requestSender.addTag(data))
			.then(response => {
				const activeToken = entry.activeToken;
				if (!this.isCurrentSearchPendingToken(session, activeToken))
				{
					return;
				}

				if (!response.data.success)
				{
					if (session.visible)
					{
						session.alert = this.showAlert(
							session.dialog,
							TAG_ALERT_CLASS,
							`${response.data.error}: ${activeToken.fragment}`,
						);
					}

					return;
				}

				this.removeSearchSessionAlert(session);
				session.dialog.search(activeToken.fragment);
			})
			.catch(() => {})
			.finally(() => {
				if (session.pendingTagRequests.get(normalizedTagName) === entry)
				{
					session.pendingTagRequests.delete(normalizedTagName);
				}

				this.finishSearchPendingToken(session, entry.activeToken);
			})
		;
		entry = { promise: operation, activeToken: token };
		session.pendingTagRequests.set(normalizedTagName, entry);

		return operation;
	}

	handleTagSearchItemSelect(session: Object, event: BaseEvent)
	{
		if (!this.isInteractiveSearchSession(session))
		{
			return;
		}

		let newValue = '';
		const regex = new RegExp('\\s|#$', 'm');
		const currentPiece = session.inputNode.value.split(regex).pop();
		session.inputNode.value.split(regex)
			.forEach((pieceOfValue: string) => {
				if (currentPiece !== pieceOfValue)
				{
					newValue = newValue + ' ' + pieceOfValue;
				}
			})
		;

		const selectedItem = event.getData().item;
		const tagName = selectedItem.getTitle();
		selectedItem.setSort(1);
		event.getTarget().getTab('all').getRootNode().addItem(selectedItem);
		newValue = newValue + ' #' + tagName;
		session.inputNode.value = newValue.trim();
		this.removeSearchSessionAlert(session);
		if (session.fragment === tagName)
		{
			session.revision++;
		}
		else
		{
			this.setSearchFragment(session, tagName);
		}
		session.inputNode.focus();
		BX.UI.Accessibility.LiveAnnouncer.announce(
			Loc.getMessage('TASKS_SCRUM_TASK_ADD_INPUT_TAG_SELECTED', { '#NAME#': tagName }),
			'polite',
		);
		selectedItem.deselect();
	}

	//widget on scrum (new task)
	showTagsSearchDialog(inputObject: Input, enteredQuery: string): Dialog
	{
		if (this.tagsAreConverting)
		{
			if (this.currentSearchSession && !this.currentSearchSession.released)
			{
				this.closeSearchSession(this.currentSearchSession, true);
			}

			inputObject.closeAutocomplete();
			return;
		}

		const session = this.prepareTagSearchSession(inputObject, enteredQuery);
		this.showSearchSession(session, enteredQuery);

		return session.dialog;
	}

	closeTagsSearchDialog()
	{
		const session = this.currentSearchSession;
		if (session && session.searchType === 'tag')
		{
			this.closeSearchSession(session, true);
		}
	}

	prepareEpicSearchSession(inputObject: Input, enteredQuery: string): Object
	{
		const currentSession = this.currentSearchSession;
		if (
			currentSession
			&& this.isCurrentSearchSession(currentSession)
			&& currentSession.searchType === 'epic'
			&& currentSession.inputObject === inputObject
			&& !currentSession.hidden
			&& !currentSession.closing
		)
		{
			return currentSession;
		}

		if (currentSession && !currentSession.released && !currentSession.hidden)
		{
			this.closeSearchSession(currentSession, true);
		}

		const session = this.createSearchSession('epic', inputObject, enteredQuery);

		session.dialogHandlers['Search:onItemCreateAsync'] = (event: BaseEvent) => {
			const { searchQuery } = event.getData();

			return this.createEpicFromSearchSession(session, searchQuery.getQuery());
		};
		session.dialogHandlers['Item:onSelect'] = (event: BaseEvent) => {
			this.handleEpicSearchItemSelect(session, event);
		};
		session.inputHandlers.onMetaEnter = () => this.handleEpicSearchMetaEnter(session);
		session.inputHandlers.onAutocompleteSelect = () => this.handleSearchAutocompleteSelect(session);

		const dialog = this.createSearchDialog({
			id: this.getSearchDialogId(inputObject, 'epic', session.generation),
			targetNode: inputObject.getNode(),
			width: inputObject.getNode().offsetWidth,
			height: 210,
			multiple: false,
			dropdownMode: true,
			enableSearch: false,
			popupOptions: {
				focusTrap: false,
				events: session.popupHandlers,
			},
			...this.getSuggestionListTabOptions('TASKS_SCRUM_TASK_ADD_INPUT_EPIC_LIST_TITLE'),
			searchOptions: {
				allowCreateItem: true,
				footerOptions: {
					label: Loc.getMessage('TASKS_SCRUM_SEARCHER_ACTIONS_EPIC_ADD'),
				},
			},
			context: 'epic-selector-' + this.groupId,
			entities: [
				{
					id: 'epic-selector',
					options: {
						groupId: this.groupId
					},
					dynamicLoad: true,
					dynamicSearch: true
				}
			],
			events: session.dialogHandlers,
		});

		this.registerSearchSession(session, dialog);

		return session;
	}

	handleEpicSearchMetaEnter(session: Object)
	{
		if (!this.isInteractiveSearchSession(session))
		{
			return;
		}

		const searchTab = session.dialog.getSearchTab();
		if (Type.isNil(searchTab))
		{
			return;
		}

		const lastSearchQuery = searchTab.getLastSearchQuery();
		if (!Type.isNil(lastSearchQuery))
		{
			this.createEpicFromSearchSession(session, lastSearchQuery.getQuery());
		}
	}

	createEpicFromSearchSession(session: Object, epicName: string): Promise
	{
		if (!this.isInteractiveSearchSession(session) || epicName === '')
		{
			return Promise.resolve();
		}

		this.setSearchFragment(session, epicName);
		const token = this.createSearchPendingToken(session, epicName);

		session.inputObject.disable();
		session.inputObject.setSelectedEpicLength([...epicName].length);
		session.inputNode.focus();

		const promise = this.createEpic(epicName)
			.then((epic: ?EpicType) => {
				if (!this.isCurrentSearchPendingToken(session, token))
				{
					return;
				}

				this.addEpicToSearcher(epic);
				this.filterService.addItemToListTypeField('EPIC', {
					NAME: epic.name.trim(),
					VALUE: String(epic.id),
				});
				session.inputObject.unDisable();
				session.inputNode.focus();
				session.inputObject.setEpic(epic);
			})
			.catch(() => {})
			.finally(() => this.finishSearchPendingToken(session, token))
		;

		session.dialog.hide();

		return promise;
	}

	handleEpicSearchItemSelect(session: Object, event: BaseEvent)
	{
		if (!this.isInteractiveSearchSession(session))
		{
			return;
		}

		const selectedItem = event.getData().item;
		const enteredQuery = String(session.fragment);
		const epicId = Number(selectedItem.getId());
		const epicName = selectedItem.getTitle();

		session.inputNode.value = session.inputNode.value.replace('@' + enteredQuery, '').replace('@', '');
		session.inputNode.value = session.inputNode.value + '@' + epicName;
		session.inputObject.setSelectedEpicLength([...epicName].length);
		this.setSearchFragment(session, epicName);
		session.inputObject.setEpic({
			id: epicId,
			groupId: this.groupId,
			name: epicName,
			description: '',
			createdBy: 0,
			modifiedBy: 0,
			color: '',
		});
		session.inputNode.focus();
		BX.UI.Accessibility.LiveAnnouncer.announce(
			Loc.getMessage('TASKS_SCRUM_TASK_ADD_INPUT_EPIC_SELECTED', { '#NAME#': epicName }),
			'polite',
		);
		selectedItem.deselect();

		const token = this.createSearchPendingToken(session, String(epicId));
		this.getEpic(epicId)
			.then((epic: EpicType) => {
				if (this.isCurrentSearchPendingToken(session, token))
				{
					session.inputObject.setEpic(epic);
				}
			})
			.catch(() => {})
			.finally(() => this.finishSearchPendingToken(session, token))
		;
	}

	showEpicSearchDialog(inputObject: Input, enteredQuery: string): Dialog
	{
		const session = this.prepareEpicSearchSession(inputObject, enteredQuery);
		this.showSearchSession(session, enteredQuery);

		return session.dialog;
	}

	closeEpicSearchDialog()
	{
		const session = this.currentSearchSession;
		if (session && session.searchType === 'epic')
		{
			this.closeSearchSession(session, true);
		}
	}

	createEpic(epicName: string): Promise
	{
		return this.requestSender.createEpic(
				{
					groupId: this.groupId,
					name: epicName,
				},
			)
			.then((response) => {
				return response.data;
			})
		;
	}

	getEpic(epicId: number): Promise
	{
		return this.requestSender.getEpic(
			{
				groupId: this.groupId,
				epicId: epicId
			},
		)
			.then((response) => {
				return response.data;
			})
		;
	}

	hideDialogLabel(dialog: Dialog)
	{
		//todo tmp, remove after update selector
		dialog
			.getContainer()
			.querySelectorAll('.ui-selector-tab-label')
			.forEach((label: HTMLElement) => {
				Dom.addClass(label, 'ui-selector-tab-label-hidden');
			})
		;
	}

	onSearchCallback(event)
	{
		const dialog = event.getTarget();

		this.removeAlert(dialog, TAG_ALERT_CLASS);
		dialog.getFooter().setSearchQuery(event.getData().query);
	}

	createTaskTag(dialog: Dialog, statusSuccess: Object, item: Item, lifecycleId: ?number = null)
	{
		const tag = dialog.getTagSelectorQuery();
		if (tag.trim() === '')
		{
			return;
		}

		const data = {
			tag,
			itemIds: [item.getId()],
			groupId: this.groupId,
			action: 'add',
		};

		this.requestSender.updateTaskTags(data).then(response => {
			// the window is destroyed on hide, so only the interface part depends on it being alive
			const dialogIsAlive = this.tagDialog === dialog;

			if (!response.data.success)
			{
				if (dialogIsAlive)
				{
					this.showAlert(dialog, TAG_ALERT_CLASS, response.data.error);
				}

				return;
			}

			statusSuccess.status = true;

			if (!dialogIsAlive)
			{
				// a destroyed window has no item to select, so the group action is emitted directly; the
				// lifecycle id keeps it bound to the selection this dialog was opened on
				this.emit('attachTagToTask', { tag, lifecycleId });

				return;
			}

			const createdItem = dialog.addItem({
				id: tag,
				entityId: 'task-tag',
				title: tag,
				sort: 1,
				badges: [
					{
						title: response.data.group,
					},
				],
			});

			dialog.getTab('all').getRootNode().addItem(createdItem);
			createdItem.select();
			dialog.getTagSelector().clearTextBox();
			dialog.getFooter().setSearchQuery(dialog.getTagSelectorQuery());
			dialog.focusSearch();
			dialog.selectFirstTab();
		}).catch(() => {
			const failure = Loc.getMessage('TASKS_SCRUM_A11Y_TAG_UPDATE_FAILED');

			if (this.tagDialog === dialog)
			{
				this.showAlert(dialog, TAG_ALERT_CLASS, failure);

				return;
			}

			this.announce(failure, 'assertive');
		});
	}

	showAlert(dialog: Dialog, className: string, error: string, messageType: string = TAG_ALERT_TYPE): HTMLElement
	{
		// the alert lives until the next search, so a repeated failure replaces it and is announced again
		this.removeAlert(dialog, className);

		const alert = renderErrorAlert(className, messageType, error);

		dialog.getFooterContainer().before(alert);

		return alert;
	}

	removeAlert(dialog: Dialog, className: string)
	{
		const notification = dialog.getContainer().querySelector(`div.${className}`);
		if (notification)
		{
			notification.remove();
		}
	}

	showConvertingMessage()
	{
		const message = new BX.UI.Dialogs.MessageBox({
			title: Loc.getMessage('TASKS_SCRUM_TAG_SELECTOR_TAGS_ARE_CONVERTING_TITLE'),
			message: Loc.getMessage('TASKS_SCRUM_TAG_SELECTOR_TAGS_ARE_CONVERTING_TEXT'),
			buttons: BX.UI.Dialogs.MessageBoxButtons.OK,
			okCaption: Loc.getMessage('TASKS_SCRUM_TAG_SELECTOR_TAGS_ARE_CONVERTING_COME_BACK_LATER'),
			popupOptions: {
				closeByEsc: true,
				focusTrap: true,
			},
			onOk: function(){
				message.close();
			}
		});
		message.show();

		Dom.attr(message.getPopupWindow().getPopupContainer(), 'data-testid', CONVERTING_MESSAGE_TEST_ID);
	}
}
