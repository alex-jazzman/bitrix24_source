/**
 * @module im/messenger/controller/folder/list/view
 */
jn.define('im/messenger/controller/folder/list/view', (require, exports, module) => {
	const { isOnline } = require('device/connection');
	const { Color, Indent } = require('tokens');
	const { Haptics } = require('haptics');
	const { confirmClosing } = require('alert');
	const { Theme } = require('im/lib/theme');
	const { Loc } = require('im/messenger/loc');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { Notification } = require('im/messenger/lib/ui/notification');
	const { PopupMenu } = require('ui-system/popups/popup-menu');
	const { Button, ButtonSize } = require('ui-system/form/buttons/button');
	const { Text3, Text5 } = require('ui-system/typography/text');
	const { FolderLoadableButton } = require('im/messenger/controller/folder/lib/ui/loadable-button');
	const { getMaxPersonalFolders, Analytics } = require('im/messenger/const');
	const { FolderCreate } = require('im/messenger/controller/folder/create');
	const { FolderUpdate } = require('im/messenger/controller/folder/update');
	const { FolderSourcesSettings } = require('im/messenger/controller/folder/sources-settings');
	const { FolderCard } = require('im/messenger/controller/folder/list/card');
	const { FolderListDraft } = require('im/messenger/controller/folder/list/draft');
	const {
		canHideFolder,
		canMuteFolder,
		hasFolderSettingsEntry,
		isCompositeFolder,
		isMutedFolder,
		isPersonalFolder,
	} = require('im/messenger/controller/recent/service/lib/folder-composition');
	const {
		deleteFolder,
		saveFolderList,
		reloadFolderList,
		setFolderMute,
		showDeleteSuccessToast,
		getFolderErrorCode,
		FolderErrorCode,
	} = require('im/messenger/controller/folder/lib/actions');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');

	const logger = getLoggerWithContext('folder--list', 'FolderListView');

	// Bottom inset for the list so the floating "+" button (FAB) doesn't overlap
	// the last folder's "..." menu. Implemented via a trailing non-draggable
	// spacer section, not a per-item padding — the latter changed item size
	// during drag.
	const FAB_SPACER_HEIGHT = 96;

	const ROW_HORIZONTAL_PADDING = 18;

	// The rows the user carries are the visible ones and their section stands first, so the index of
	// a drop is a position inside that section and never a number read against the whole list.
	const VISIBLE_SECTION_INDEX = 0;

	const HIDDEN_SECTION_TEST_ID = 'folder-list-hidden-section';

	// The folder id rides in the locator of the row: rows of the two sections are drawn by one card, so
	// without it a list of several folders has nothing to tell one row from another.
	const FOLDER_ROW_TEST_ID = 'folder-list-item';

	const PLUS_SVG = [
		'<svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">',
		'<path d="M9 2V16M2 9H16" stroke="white" stroke-width="2" stroke-linecap="round"/>',
		'</svg>',
	].join('');

	// The native list keeps the layout of a row and the layout of a section header in one cache: a row
	// is filed under its own key, a header under the number of its section (JNListView.keyForIndexPath
	// and sectionHeaderRender). A row keyed by a bare folder id then shares that slot with the header
	// of the section standing at the same number, the later of the two takes it, and the row is left
	// with no layout, so the list draws it with zero height. The prefix keeps row keys out of numbers.
	const toRowKey = (folderId) => `folder-${folderId}`;

	const toRows = (folders) => folders.map((folder) => ({ ...folder, key: toRowKey(folder.id) }));

	const toSectionMap = (folders) => new Map([
		...folders.visible.map((folder) => [folder.id, true]),
		...folders.hidden.map((folder) => [folder.id, false]),
	]);

	// A drop of a list without sections carries no section of its own, and the screen keeps a single
	// draggable one, so a missing section reads as that one.
	const isVisibleSection = (point) => (point?.section ?? VISIBLE_SECTION_INDEX) === VISIBLE_SECTION_INDEX;

	/**
	 * @extends {LayoutComponent<FolderListViewProps, FolderListViewState>}
	 */
	class FolderListView extends LayoutComponent
	{
		/**
		 * @return {Promise<boolean>} resolves to true on successful widget mount,
		 *   false on offline/missing-core early return or openWidget failure.
		 */
		static open(parentWidget = null)
		{
			const opener = parentWidget || PageManager;

			if (!isOnline())
			{
				Notification.showOfflineToast({}, opener);

				return Promise.resolve(false);
			}

			if (!serviceLocator.get('core'))
			{
				logger.error('open error: messenger core is not ready');
				Notification.showErrorToast({}, opener);

				return Promise.resolve(false);
			}

			return opener.openWidget('layout', {
				titleParams: {
					text: Loc.getMessage('IMMOBILE_FOLDER_LIST_NAV_TITLE'),
				},
				backgroundColor: Theme.colors.bgPrimary,
			})
				.then((widget) => {
					widget.showComponent(new FolderListView({
						layoutWidget: widget,
						opener,
					}));

					return true;
				})
				.catch((error) => {
					logger.error('open error', error);

					return false;
				})
			;
		}

		/**
		 * @param {FolderListViewProps} props
		 */
		constructor(props)
		{
			super(props);

			const folders = this.getFolderSnapshot();
			this.draft = new FolderListDraft(folders);
			this.folderSections = toSectionMap(folders);
			this.saveButton = null;
			this.isSubmitting = false;
			this.state = {
				isChanged: false,
			};

			// The mutation the store emits carries the name of the action behind it and not the name of
			// the mutation itself, and the rules of the draft are written per mutation, so each of the
			// six is subscribed with the name it stands for.
			this.folderMutationHandlers = {
				add: ({ payload }) => this.onFolderModelMutation('add', payload?.data?.folder?.id),
				update: ({ payload }) => this.onFolderModelMutation('update', payload?.data?.id),
				delete: ({ payload }) => this.onFolderModelMutation('delete', payload?.data?.id),
				sort: () => this.onFolderModelMutation('sort'),
				setChats: () => this.onFolderModelMutation('setChats'),
				setState: () => this.onFolderModelMutation('setState'),
			};
		}

		get personalFolderCount()
		{
			return [...this.draft.getVisibleRows(), ...this.draft.getHiddenRows()]
				.filter((folder) => folder.type === 'personal')
				.length
			;
		}

		get canCreateFolder()
		{
			return this.personalFolderCount < getMaxPersonalFolders();
		}

		componentDidMount()
		{
			super.componentDidMount();
			this.subscribeFolderModel();
			this.subscribeWidgetClose();
		}

		// JaNative doesn't propagate props to existing class-component children
		// on parent setState — push the new enabled state through the ref.
		// Use as setState callback to land after the new ref is bound.
		#syncSaveEnabled = () => {
			this.saveButton?.setEnabled(this.state.isChanged);
		};

		#refreshSaveState()
		{
			this.setState({ isChanged: this.draft.isChanged() }, this.#syncSaveEnabled);
		}

		componentWillUnmount()
		{
			this.unsubscribeFolderModel();
			super.componentWillUnmount();
		}

		get store()
		{
			return serviceLocator.get('core').getStore();
		}

		get storeManager()
		{
			return serviceLocator.get('core').getStoreManager();
		}

		/**
		 * @return {FolderListSnapshot}
		 */
		getFolderSnapshot()
		{
			return {
				visible: this.store.getters['folderModel/getVisibleList'](),
				hidden: this.store.getters['folderModel/getHiddenList'](),
			};
		}

		subscribeFolderModel()
		{
			this.storeManager
				.on('folderModel/add', this.folderMutationHandlers.add)
				.on('folderModel/update', this.folderMutationHandlers.update)
				.on('folderModel/delete', this.folderMutationHandlers.delete)
				.on('folderModel/sort', this.folderMutationHandlers.sort)
				.on('folderModel/setChats', this.folderMutationHandlers.setChats)
				.on('folderModel/setState', this.folderMutationHandlers.setState)
			;
		}

		unsubscribeFolderModel()
		{
			this.storeManager
				.off('folderModel/add', this.folderMutationHandlers.add)
				.off('folderModel/update', this.folderMutationHandlers.update)
				.off('folderModel/delete', this.folderMutationHandlers.delete)
				.off('folderModel/sort', this.folderMutationHandlers.sort)
				.off('folderModel/setChats', this.folderMutationHandlers.setChats)
				.off('folderModel/setState', this.folderMutationHandlers.setState)
			;
		}

		/**
		 * Re-takes the snapshot the rows are drawn from and tells what moved in it: the folders that
		 * changed section and the folders that are gone. Both lists come out of one comparison, and
		 * the rules of the mutation ask the draft about them.
		 *
		 * @return {FolderListModelDiff}
		 */
		rebuildRowsFromModel()
		{
			const folders = this.getFolderSnapshot();
			const sections = toSectionMap(folders);
			const previous = this.folderSections;

			this.folderSections = sections;
			this.draft.syncFolders(folders);

			return {
				folders,
				visibilityChanged: [...sections.keys()].filter(
					(folderId) => previous.has(folderId) && previous.get(folderId) !== sections.get(folderId),
				),
				gone: [...previous.keys()].filter((folderId) => !sections.has(folderId)),
			};
		}

		/**
		 * The rows always follow the model, and an edit of the person is spent only when the server has
		 * already done what it asked for or the folder is gone. Everything else the model says leaves
		 * the draft alone: without that, "marked a folder, an event arrived, the marks vanished" happens
		 * every time.
		 *
		 * @param {'add'|'update'|'delete'|'sort'|'setChats'|'setState'} actionName
		 * @param {number} [folderId]
		 */
		onFolderModelMutation(actionName, folderId)
		{
			const { folders, visibilityChanged, gone } = this.rebuildRowsFromModel();

			switch (actionName)
			{
				case 'delete':
					this.draft.forget(folderId);
					break;

				case 'update':
					if (visibilityChanged.includes(folderId))
					{
						this.draft.moveToActualSection(folderId);
					}
					break;

				case 'sort':
					this.draft.applyServerOrder(folders.visible.map((folder) => folder.id));
					break;

				// The full snapshot runs the same rules over every folder at once.
				case 'setState':
					gone.forEach((id) => this.draft.forget(id));
					visibilityChanged.forEach((id) => this.draft.moveToActualSection(id));
					this.draft.applyServerOrder(folders.visible.map((folder) => folder.id));
					break;

				// A folder just created stands at the tail of the visible section on its own, and the
				// composition of a folder says nothing about the order or the visibility.
				default:
					break;
			}

			this.#refreshSaveState();
		}

		// Every way out of the screen goes through one check, so the offer to save cannot be walked
		// around by taking another exit. The header arrow keeps its own default behaviour until a
		// button with a callback takes its place, so the two exits are wired apart and led to the
		// same check: the arrow of the navigation bar and the system back of Android.
		subscribeWidgetClose()
		{
			this.props.layoutWidget?.setLeftButtons([{
				id: 'back',
				type: 'back',
				callback: () => this.handleWidgetClose(),
			}]);

			this.props.layoutWidget?.setBackButtonHandler(() => {
				this.handleWidgetClose();

				return true;
			});
		}

		handleWidgetClose()
		{
			if (!this.draft.isChanged())
			{
				this.closeScreen();

				return;
			}

			this.confirmUnsavedChanges();
		}

		confirmUnsavedChanges()
		{
			Haptics.impactLight();

			confirmClosing({
				title: Loc.getMessage('IMMOBILE_FOLDER_LIST_UNSAVED_TITLE'),
				description: Loc.getMessage('IMMOBILE_FOLDER_LIST_UNSAVED_DESCRIPTION'),
				onSave: () => {
					void this.saveDraftAndClose();
				},
				onClose: () => this.closeScreen(),
			});
		}

		// The screen is a page of the current navigation stack, and close() only takes a modal one down,
		// so the way out of this one is back().
		closeScreen()
		{
			this.props.layoutWidget?.back();
		}

		handleMorePress(folder, targetRef)
		{
			const items = this.getFolderMenuItems(folder);
			if (items.length === 0)
			{
				return;
			}

			const menu = new PopupMenu(items);

			menu.show({ target: targetRef });
		}

		/**
		 * The card shows the button for exactly the folder the menu has something to offer: a folder
		 * with a settings screen behind it, a row of the hidden section, or a folder the server allows
		 * to hide.
		 *
		 * @param {FolderModelState} folder
		 * @return {boolean}
		 */
		hasFolderMenuEntry(folder)
		{
			return hasFolderSettingsEntry(folder)
				|| !this.draft.isShown(folder.id)
				|| canHideFolder(folder)
				|| canMuteFolder(folder)
			;
		}

		/**
		 * @param {FolderModelState} folder
		 * @return {Array<PopupMenuActionItem>}
		 */
		getFolderMenuItems(folder)
		{
			if (isPersonalFolder(folder))
			{
				return [
					this.getSettingsMenuItem(folder),
					this.getMuteMenuItem(folder),
					this.getVisibilityMenuItem(folder),
					this.getDeleteMenuItem(folder),
				].filter(Boolean);
			}

			return [
				isCompositeFolder(folder) ? this.getCompositionMenuItem(folder) : null,
				this.getMuteMenuItem(folder),
				this.getVisibilityMenuItem(folder),
			].filter(Boolean);
		}

		/**
		 * Both directions of the visibility live in one item of the row menu, and the section the row
		 * stands in decides which of them is there: a row of the hidden section is brought back, a
		 * visible one is taken away when the server allows hiding at all. The item applies nothing: it
		 * marks the draft and moves the row to the other section.
		 *
		 * @param {FolderModelState} folder
		 * @return {?PopupMenuActionItem}
		 */
		getVisibilityMenuItem(folder)
		{
			if (!this.draft.isShown(folder.id))
			{
				return {
					id: 'show',
					title: Loc.getMessage('IMMOBILE_FOLDER_LIST_CONTEXT_SHOW'),
					onItemSelected: () => {
						AnalyticsService.getInstance().sendClickShowFolder({
							folderId: folder.id,
							subSection: Analytics.SubSection.folderList,
						});
						this.toggleFolderVisibility(folder.id);
					},
				};
			}

			if (!canHideFolder(folder))
			{
				return null;
			}

			return {
				id: 'hide',
				title: Loc.getMessage('IMMOBILE_FOLDER_LIST_CONTEXT_HIDE'),
				onItemSelected: () => {
					AnalyticsService.getInstance().sendClickHideFolder({
						folderId: folder.id,
						subSection: Analytics.SubSection.folderList,
					});
					this.toggleFolderVisibility(folder.id);
				},
			};
		}

		/**
		 * One item carries both directions of the rule, as it does in the action menu of a tab, and
		 * the same predicate says which folders are offered it at all.
		 *
		 * @param {FolderModelState} folder
		 * @return {?PopupMenuActionItem}
		 */
		getMuteMenuItem(folder)
		{
			if (!canMuteFolder(folder))
			{
				return null;
			}

			const isMuted = isMutedFolder(folder);

			return {
				id: isMuted ? 'unmute' : 'mute',
				title: isMuted
					? Loc.getMessage('IMMOBILE_FOLDER_LIST_CONTEXT_UNMUTE')
					: Loc.getMessage('IMMOBILE_FOLDER_LIST_CONTEXT_MUTE'),
				onItemSelected: () => this.toggleFolderMute(folder),
			};
		}

		/**
		 * The rule is applied at once and is no part of the draft: the screen saves the order and the
		 * visibility, and holding the rule back until the save would mean two ways out of one screen.
		 *
		 * @param {FolderModelState} folder
		 * @return {void}
		 */
		toggleFolderMute(folder)
		{
			setFolderMute({
				folderId: folder.id,
				isMuted: !isMutedFolder(folder),
				layoutWidget: this.props.layoutWidget,
			})
				.catch((error) => {
					logger.error('toggle folder mute error', error);
				})
			;
		}

		toggleFolderVisibility(folderId)
		{
			this.draft.toggleVisibility(folderId);
			this.#refreshSaveState();
		}

		/**
		 * @param {FolderModelState} folder
		 * @return {PopupMenuActionItem}
		 */
		getSettingsMenuItem(folder)
		{
			return {
				id: 'settings',
				title: Loc.getMessage('IMMOBILE_FOLDER_LIST_CONTEXT_SETTINGS'),
				onItemSelected: () => {
					AnalyticsService.getInstance().sendClickEditFolder({
						folderId: folder.id,
						subSection: Analytics.SubSection.folderList,
					});
					new FolderUpdate({ id: folder.id }).open(this.props.layoutWidget);
				},
			};
		}

		/**
		 * @param {FolderModelState} folder
		 * @return {PopupMenuActionItem}
		 */
		getDeleteMenuItem(folder)
		{
			return {
				id: 'delete',
				title: Loc.getMessage('IMMOBILE_FOLDER_LIST_CONTEXT_DELETE'),
				isDestructive: true,
				onItemSelected: () => {
					AnalyticsService.getInstance().sendClickDeleteFolder({
						folderId: folder.id,
						subSection: Analytics.SubSection.folderList,
					});
					this.deleteFolder(folder.id);
				},
			};
		}

		/**
		 * A composite folder is a system one and cannot be deleted, so the composition settings screen
		 * is the only entry it owns besides its visibility.
		 *
		 * @param {FolderModelState} folder
		 * @return {PopupMenuActionItem}
		 */
		getCompositionMenuItem(folder)
		{
			return {
				id: 'edit',
				title: Loc.getMessage('IMMOBILE_FOLDER_LIST_CONTEXT_SETTINGS'),
				onItemSelected: () => {
					AnalyticsService.getInstance().sendClickEditFolder({
						folderId: folder.id,
						subSection: Analytics.SubSection.folderList,
					});
					void FolderSourcesSettings.open({
						folderId: folder.id,
						parentWidget: this.props.layoutWidget,
					});
				},
			};
		}

		async deleteFolder(folderId)
		{
			let ok;
			try
			{
				ok = await deleteFolder({
					folderId,
					layoutWidget: this.props.layoutWidget,
				});
			}
			catch (error)
			{
				logger.error('delete folder error', error);

				return;
			}

			if (ok)
			{
				showDeleteSuccessToast(this.props.layoutWidget);
			}
		}

		/**
		 * @param {{from: {section?: number, index: number}, to: {section?: number, index: number}}} move
		 */
		handleItemDrop({ from, to })
		{
			if (!isVisibleSection(from) || !isVisibleSection(to) || from.index === to.index)
			{
				return;
			}

			const row = this.draft.getVisibleRows()[from.index];
			if (!row)
			{
				return;
			}

			this.draft.moveTo({ folderId: row.id, index: to.index });

			Haptics.impactMedium();

			this.#refreshSaveState();
		}

		/**
		 * @return {Array<object>}
		 */
		getListSections()
		{
			const sections = [
				{
					items: toRows(this.draft.getVisibleRows()),
					dragInteractionEnabled: true,
				},
			];

			const hiddenRows = this.draft.getHiddenRows();
			if (hiddenRows.length > 0)
			{
				// The caption rides in the header of the section, so it comes and goes with it and needs
				// no rule of its own; with nothing hidden the section is not built at all.
				sections.push({
					testId: HIDDEN_SECTION_TEST_ID,
					title: Loc.getMessage('IMMOBILE_FOLDER_LIST_HIDDEN_SECTION_TITLE'),
					note: Loc.getMessage('IMMOBILE_FOLDER_LIST_HIDDEN_SECTION_NOTE'),
					items: toRows(hiddenRows),
					dragInteractionEnabled: false,
				});
			}

			if (this.canCreateFolder)
			{
				sections.push({
					items: [{ key: '__fab-spacer__', __isSpacer: true }],
					dragInteractionEnabled: false,
				});
			}

			return sections;
		}

		renderSectionHeader(section)
		{
			if (!section?.title)
			{
				return null;
			}

			return View(
				{
					testId: section.testId,
					style: {
						paddingHorizontal: ROW_HORIZONTAL_PADDING,
						paddingBottom: Indent.M.toNumber(),
					},
				},
				Text3({
					testId: `${section.testId}-title`,
					text: section.title,
					color: Color.base1,
				}),
				Text5({
					testId: `${section.testId}-note`,
					text: section.note,
					color: Color.base3,
					style: {
						marginTop: Indent.XS2.toNumber(),
					},
				}),
			);
		}

		renderFolderItem(folder)
		{
			if (folder.__isSpacer)
			{
				return View({ style: { height: FAB_SPACER_HEIGHT } });
			}

			const isSystem = folder.type === 'system';

			return View(
				{
					style: {
						paddingHorizontal: ROW_HORIZONTAL_PADDING,
						paddingBottom: 12,
					},
				},
				new FolderCard({
					testId: `${FOLDER_ROW_TEST_ID}-${folder.id}`,
					title: folder.title,
					description: this.getFolderDescription(folder),
					isSystem,
					hasMenuEntry: this.hasFolderMenuEntry(folder),
					isMuted: isMutedFolder(folder),
					onMorePress: (targetRef) => this.handleMorePress(folder, targetRef),
				}),
			);
		}

		getFolderDescription(folder)
		{
			if (folder.type === 'system')
			{
				return folder.description ?? '';
			}

			const count = folder.chatIds?.length || 0;

			return Loc.getMessagePlural(
				'IMMOBILE_FOLDER_LIST_PERSONAL_DESCRIPTION',
				count,
				{ '#COUNT#': String(count) },
			);
		}

		renderFab()
		{
			if (!this.canCreateFolder)
			{
				return null;
			}

			return View(
				{
					style: {
						position: 'absolute',
						bottom: 78,
						right: 24,
					},
				},
				View(
					{
						style: {
							width: 58,
							height: 58,
							borderRadius: 18,
							backgroundColor: Color.accentMainPrimary.toHex(),
							opacity: 0.32,
							alignItems: 'center',
							justifyContent: 'center',
							shadowColor: Color.baseBlackFixed.toHex(),
							shadowOpacity: 0.2,
							shadowRadius: 4,
							shadowOffset: { x: 0, y: 2 },
						},
						onClick: () => {
							AnalyticsService.getInstance().sendClickCreateFolder(Analytics.Section.folderList);
							new FolderCreate().openAsBottomSheet(this.props.layoutWidget);
						},
					},
					Image({
						style: {
							width: 18,
							height: 18,
						},
						svg: {
							content: PLUS_SVG,
						},
					}),
				),
			);
		}

		renderBottomBar()
		{
			return View(
				{
					style: {
						paddingHorizontal: 18,
						paddingVertical: 12,
						backgroundColor: Theme.colors.bgNavigation,
					},
				},
				new FolderLoadableButton({
					testId: 'folder-list-save-button',
					text: Loc.getMessage('IMMOBILE_FOLDER_LIST_SAVE_BUTTON'),
					enabled: this.state.isChanged,
					ref: (btn) => {
						this.saveButton = btn;
					},
					onClick: () => {
						void this.saveDraft();
					},
				}),
			);
		}

		/**
		 * The order of the navigation, the folders coming back to it and the folders leaving it travel
		 * as one save. A screen with nothing edited costs no request: the early exit reads the same
		 * predicate the save button is enabled by, so a single mark without a drag is not swallowed.
		 *
		 * @return {Promise<boolean>} whether the edits reached the server
		 */
		async saveDraft()
		{
			if (this.isSubmitting || !this.draft.isChanged())
			{
				return false;
			}

			this.isSubmitting = true;
			try
			{
				const saved = await saveFolderList({
					...this.draft.getSaveFields(),
					layoutWidget: this.props.layoutWidget,
				});

				if (saved)
				{
					this.markSaved();
				}

				return saved;
			}
			catch (error)
			{
				this.handleSaveError(error);

				return false;
			}
			finally
			{
				this.isSubmitting = false;
				this.saveButton?.setLoading(false);
			}
		}

		// The person asked to leave, so the screen closes as soon as the save is written; a refusal
		// keeps it open with the edits intact.
		async saveDraftAndClose()
		{
			if (await this.saveDraft())
			{
				this.closeScreen();
			}
		}

		// The answer of the server is already in the model, so the new baseline is read from it and
		// never from the set that was sent: the slot a folder coming back takes is not known here.
		markSaved()
		{
			const folders = this.getFolderSnapshot();

			this.folderSections = toSectionMap(folders);
			this.draft.markSaved(folders);
			this.#refreshSaveState();
		}

		/**
		 * The toast is already up, shown by the wrapper; what this decides is the draft and whether the
		 * snapshot is taken again. The refusal of a stale screen is the only one that spends every edit
		 * at once, and it always comes with a message; every other one keeps the edits so the save can
		 * be repeated.
		 */
		handleSaveError(error)
		{
			logger.error('save folder list error', error);

			this.rebuildRowsFromModel();

			switch (getFolderErrorCode(error))
			{
				case FolderErrorCode.listStaleScreen:
					this.draft.reset();
					break;

				// The canHide the rows were built against is out of date. The fresh snapshot reaches the
				// rows through the subscription of the model, so the edits are left where they are.
				case FolderErrorCode.hideNotAllowed:
					void reloadFolderList();
					break;

				default:
					break;
			}

			this.#refreshSaveState();
		}

		render()
		{
			return View(
				{
					style: {
						flex: 1,
						backgroundColor: Theme.colors.bgPrimary,
					},
				},
				ListView({
					style: {
						flex: 1,
						marginTop: 10,
					},
					dragInteractionEnabled: true,
					data: this.getListSections(),
					renderItem: (folder) => this.renderFolderItem(folder),
					renderSectionHeader: (section) => this.renderSectionHeader(section),
					onItemDrop: (move) => this.handleItemDrop(move),
				}),
				this.renderBottomBar(),
				this.renderFab(),
			);
		}
	}

	module.exports = { FolderListView };
});
