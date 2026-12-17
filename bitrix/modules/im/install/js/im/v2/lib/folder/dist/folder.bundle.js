/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, im_v2_application_core, im_v2_const, im_v2_lib_analytics, im_v2_lib_feature, im_v2_lib_layout, im_v2_lib_notifier, ui_iconSet_api_core, main_core_events, ui_system_dialog, ui_buttons) {
	'use strict';

	// The single place where a folder code is bound to a glyph. Every glyph is taken from the Solid set,
	// which is loaded by the surfaces that draw it: most consumers of this library never ask for an icon.
	const IconBySystemFolderCode = {
		// `all` and `default` share a glyph and never stand side by side: the server shows exactly one of
		// the pair, `default` only while the composite folder of all the chats is off.
		[im_v2_const.SystemFolderCode.all]: ui_iconSet_api_core.Solid.HOME,
		[im_v2_const.SystemFolderCode.default]: ui_iconSet_api_core.Solid.HOME,
		[im_v2_const.SystemFolderCode.tasksTask]: ui_iconSet_api_core.Solid.TASK,
		[im_v2_const.SystemFolderCode.tasksTaskRoot]: ui_iconSet_api_core.Solid.TASK,
		[im_v2_const.SystemFolderCode.meeting]: ui_iconSet_api_core.Solid.CALENDAR,
		[im_v2_const.SystemFolderCode.meetingRoot]: ui_iconSet_api_core.Solid.CALENDAR,
		[im_v2_const.SystemFolderCode.copilot]: ui_iconSet_api_core.Solid.BITRIX_GPT,
		[im_v2_const.SystemFolderCode.channel]: ui_iconSet_api_core.Solid.SPEAKER,
		[im_v2_const.SystemFolderCode.openChannel]: ui_iconSet_api_core.Solid.SPEAKER,
		[im_v2_const.SystemFolderCode.collab]: ui_iconSet_api_core.Solid.COLLAB,
		[im_v2_const.SystemFolderCode.openlines]: ui_iconSet_api_core.Solid.OPEN_CHANNELS,
		[im_v2_const.SystemFolderCode.vibecodeApp]: ui_iconSet_api_core.Solid.VIBECODE
	};

	// An unknown code is not an error: the showcase registry of the server may grow earlier than the client.
	const DefaultIcon = ui_iconSet_api_core.Solid.FOLDER;
	const getIconByFolderCode = folderCode => {
		// The code arrives with the answer of the server and no allowlist of the model stands on the way, so
		// the map is asked only about the keys it owns: a name every object inherits - `constructor`,
		// `toString` - would otherwise answer with a member of the prototype, and `??` would let it through.
		if (!Object.hasOwn(IconBySystemFolderCode, folderCode)) {
			return DefaultIcon;
		}
		return IconBySystemFolderCode[folderCode];
	};

	const getFolderLimits = () => im_v2_application_core.Core.getApplicationData().folders.limits;
	const LayoutBySystemFolderCode = {
		[im_v2_const.SystemFolderCode.default]: im_v2_const.Layout.chat,
		[im_v2_const.SystemFolderCode.tasksTask]: im_v2_const.Layout.taskComments,
		[im_v2_const.SystemFolderCode.meeting]: im_v2_const.Layout.meeting,
		[im_v2_const.SystemFolderCode.copilot]: im_v2_const.Layout.copilot,
		[im_v2_const.SystemFolderCode.openChannel]: im_v2_const.Layout.channel,
		[im_v2_const.SystemFolderCode.collab]: im_v2_const.Layout.collab,
		[im_v2_const.SystemFolderCode.vibecodeApp]: im_v2_const.Layout.vibecodeApp
	};

	// (im/.ai/knowledge-base/notes/hidden-folder-sections.md)
	const FolderCodeByChatType = {
		[im_v2_const.ChatType.taskComments]: im_v2_const.SystemFolderCode.tasksTask,
		[im_v2_const.ChatType.lines]: im_v2_const.SystemFolderCode.openlines,
		[im_v2_const.ChatType.calendar]: im_v2_const.SystemFolderCode.meeting
	};

	// The list is closed and manual: a new folder layout is added here on purpose.
	const FolderLayouts = new Set([im_v2_const.Layout.folder, im_v2_const.Layout.folderAll]);

	// Folders whose section stays under the person even when the folder is hidden, because the place of
	// regular chats has nothing to draw their screen with: the open lines are drawn by the open-lines
	// module, and an operator moved to the regular chats loses the header of the line, the panels of
	// taking, transferring and closing the dialog and the textarea of an operator.
	//
	// Not the same question as FOLDER_CODES_WITHOUT_OWN_SOURCE_IN_ALL below, and the two sets are not
	// meant to converge: this one asks what the regular chats cannot draw, that one asks what the
	// composition of "All" carries. The open lines answer yes to both, and that is a coincidence of two
	// reasons, not one reason twice (im/.ai/knowledge-base/notes/hidden-folder-sections.md)
	const FOLDER_CODES_KEEPING_SECTION_WHEN_HIDDEN = Object.freeze([im_v2_const.SystemFolderCode.openlines]);

	// Folders that give "All" no source of their own, so the notice of a hide must not promise their
	// chats there. The sources "All" knows are written on the server once, at bootstrap
	// ({@see AllFolder::getDefaultDefinition}), and the showcase of channels is not among them: hiding it
	// leaves the person the channels they are in - those arrive through the source of channels - and
	// takes away the rest of the open chats of the company, which the showcase alone carried.
	//
	// A hand-written list and not an answer read from data: the hide is what switches the source on, so
	// the question is what the folder could contribute at all, and that definition stays on the server.
	// Carrying the flag in the data of every folder was declined twice, 14 and 16 October 2026. The twin
	// of this list lives in the mobile client, in controller/recent/service/lib/folder-composition.
	//
	// Not the same question as FOLDER_CODES_KEEPING_SECTION_WHEN_HIDDEN above: the showcase of channels
	// belongs here and not there, because the regular chats draw a channel chat perfectly well.
	const FOLDER_CODES_WITHOUT_OWN_SOURCE_IN_ALL = Object.freeze([im_v2_const.SystemFolderCode.openlines, im_v2_const.SystemFolderCode.openChannel]);

	// The code is found by inverting the forward resolver, never by matching the two strings
	// (im/.ai/knowledge-base/notes/hidden-folder-sections.md)
	const findFolderCodeByLayoutName = layoutName => {
		return Object.values(im_v2_const.SystemFolderCode).find(code => FolderManager.getLayoutByFolderCode(code) === layoutName) ?? null;
	};
	const FolderManager = {
		getMaxFolders() {
			return getFolderLimits().maxFolders;
		},
		getMaxChatsPerFolder() {
			return getFolderLimits().maxChatsPerFolder;
		},
		getMaxTitleLength() {
			return getFolderLimits().maxTitleLength;
		},
		getMaxPinnedChats() {
			return getFolderLimits().maxPinnedChats;
		},
		getAllowedChatTypes() {
			const {
				folders
			} = im_v2_application_core.Core.getApplicationData();
			return main_core.Type.isArrayFilled(folders.allowedTypes) ? folders.allowedTypes : [];
		},
		// Compared with chat.type of the chats model, which holds a narrower set of values than the server
		// (im/.ai/knowledge-base/notes/hidden-folder-sections.md)
		canChatBeInFolder(chatType) {
			return this.getAllowedChatTypes().includes(chatType);
		},
		// A property of the folder itself, not of the stored composition.
		hasOwnSourceInAll(folderCode) {
			// An unknown code gets the old notice instead of a promise of chats: the set above is the only
			// thing that could answer for a folder of a newer server, and it does not list it.
			if (!Object.values(im_v2_const.SystemFolderCode).includes(folderCode)) {
				return false;
			}
			return !FOLDER_CODES_WITHOUT_OWN_SOURCE_IN_ALL.includes(folderCode);
		},
		// The stored composition, the pair of `hasOwnSourceInAll` above. The folder and its source in "All"
		// carry different codes and show one recent section (see SystemFolderCode), so the source is found by
		// that section - among the sections the list of "All" itself is built from.
		hasEnabledSourceInAll(folderCode) {
			const folder = im_v2_application_core.Core.getStore().getters['recent/folders/getByCode'](folderCode);
			const allFolder = im_v2_application_core.Core.getStore().getters['recent/folders/getByCode'](im_v2_const.SystemFolderCode.all);
			if (!folder || !allFolder) {
				return false;
			}
			const sectionsOfAll = im_v2_application_core.Core.getStore().getters['recent/folders/getSourceSections'](allFolder.id);
			return sectionsOfAll.includes(folder.definition.recentSection);
		},
		isFolderLimitReached() {
			const personalFolderCount = im_v2_application_core.Core.getStore().getters['recent/folders/getPersonalCount'];
			return personalFolderCount === this.getMaxFolders();
		},
		startCreation() {
			if (this.isFolderLimitReached()) {
				im_v2_lib_analytics.Analytics.getInstance().folder.onFolderLimitException();
				im_v2_lib_notifier.Notifier.folder.onFolderLimitError(this.getMaxFolders());
				return;
			}
			void im_v2_lib_layout.LayoutManager.getInstance().setLayout({
				name: im_v2_const.Layout.createFolder
			});
		},
		// Called while the folder is still in the registry: its layout is resolved from the folder itself.
		handleOpenedFolder(folderId) {
			const folder = im_v2_application_core.Core.getStore().getters['recent/folders/getById'](folderId);
			const folderLayout = folder ? this.getFolderLayout(folder) : null;
			if (!folderLayout) {
				return;
			}
			const layoutManager = im_v2_lib_layout.LayoutManager.getInstance();
			const {
				name: layoutName,
				params: layoutParams
			} = layoutManager.getLayout();

			// The folder id tells personal folders apart and no other folder carries one, so everywhere else
			// the pair matches on the name alone - undefined stands on both sides.
			const isFolderOpened = layoutName === folderLayout.name && layoutParams.folderId === folderLayout.params?.folderId;
			if (!isFolderOpened) {
				return;
			}
			void layoutManager.setLayout(this.getRegularChatsLayout());
		},
		// Codes left without a layout on purpose: `all` leaves earlier through the composite branch, and
		// `chat` / `channel` / `tasksTaskRoot` / `meetingRoot` are member folders the server marks invisible.
		getLayoutByFolderCode(folderCode) {
			if (folderCode === im_v2_const.SystemFolderCode.openlines) {
				return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.openLinesV2) ? im_v2_const.Layout.openlinesV2 : im_v2_const.Layout.openlines;
			}
			return LayoutBySystemFolderCode[folderCode] ?? null;
		},
		// The only home of the rule: the visible and hidden lists of the folders model ask it too, so a new
		// reason for a folder to be out of sight is added here and nowhere else.
		isFolderVisible(folder) {
			return Boolean(folder) && !folder.hiddenBySystem && !folder.hiddenByUser;
		},
		// The one question answered here: in which list the chat of this layout is shown. The folder of
		// its section while that folder is on the panel, the place of regular chats while it is not, and
		// the section as asked when the chat would be shown nowhere there. A layout carrying no chat has
		// nothing to place and comes back untouched - the section asked for is opened as named, and that
		// is the entry of a person into the section and not a chat taking them there
		// (im/.ai/knowledge-base/notes/hidden-folder-sections.md)
		resolveVisibleLayout(layout) {
			if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isChatFoldersWebAvailable)) {
				return layout;
			}
			if (!main_core.Type.isStringFilled(layout.entityId)) {
				return layout;
			}

			// An empty registry is the window before the folders arrive just as much as a portal that
			// publishes none, and neither may throw the person out of the section asked for.
			const folders = im_v2_application_core.Core.getStore().getters['recent/folders/getList'];
			if (folders.length === 0) {
				return layout;
			}
			let folder = null;
			if (layout.name === im_v2_const.Layout.folder) {
				// A personal folder is told apart by the section name, not by the id in the params
				// (im/.ai/knowledge-base/notes/hidden-folder-sections.md)
				folder = im_v2_application_core.Core.getStore().getters['recent/folders/getById'](layout.params?.folderId);
			} else {
				const folderCode = findFolderCodeByLayoutName(layout.name);
				if (!folderCode) {
					return layout;
				}
				folder = im_v2_application_core.Core.getStore().getters['recent/folders/getByCode'](folderCode);
			}
			if (this.isFolderVisible(folder)) {
				return layout;
			}
			if (folder && FOLDER_CODES_KEEPING_SECTION_WHEN_HIDDEN.includes(folder.code)) {
				return layout;
			}

			// (im/.ai/knowledge-base/notes/hidden-folder-sections.md)
			return {
				...this.getRegularChatsLayout(),
				entityId: layout.entityId,
				contextId: layout.contextId ?? 0
			};
		},
		// The section a chat of such a type is shown in. Whether the person can reach that section is a
		// different question, answered by `resolveVisibleLayout` when the layout is written.
		getLayoutByChatType(chatType) {
			const folderCode = FolderCodeByChatType[chatType];
			return folderCode ? this.getLayoutByFolderCode(folderCode) : null;
		},
		// The section a chat opened by its type goes to from the section the person is in. A chat of a type with
		// a folder goes to the section of that folder, everything else where regular chats live now. The one
		// exception keeps a person in "All" while "All" shows chats of that folder: only the chat changes.
		// Not a rule of `resolveVisibleLayout` - it cannot tell this opening from the tile of Meetings, which
		// opens its section together with the chat opened there last.
		resolveLayoutByChatType(chatType, currentLayout) {
			const layoutName = this.getLayoutByChatType(chatType);
			if (!layoutName) {
				return this.getRegularChatsLayout();
			}
			const isAllOpen = currentLayout.name === im_v2_const.Layout.folderAll;
			if (isAllOpen && this.hasEnabledSourceInAll(FolderCodeByChatType[chatType])) {
				return {
					name: im_v2_const.Layout.folderAll
				};
			}
			return {
				name: layoutName
			};
		},
		getPersonalFolderLayout(folderId) {
			return {
				name: im_v2_const.Layout.folder,
				params: {
					folderId
				}
			};
		},
		// Layout params carry the folder id only for personal folders: there are many of them under one
		// layout name, and the id is what tells them apart.
		getFolderLayout(folder) {
			if (folder.type === im_v2_const.FolderType.personal) {
				return this.getPersonalFolderLayout(folder.id);
			}
			if (im_v2_application_core.Core.getStore().getters['recent/folders/isComposite'](folder.id)) {
				return {
					name: im_v2_const.Layout.folderAll
				};
			}
			const layoutName = this.getLayoutByFolderCode(folder.code);
			return layoutName ? {
				name: layoutName
			} : null;
		},
		isFolderLayout(layoutName) {
			return FolderLayouts.has(layoutName);
		},
		openPersonalFolder(folderId) {
			void im_v2_lib_layout.LayoutManager.getInstance().setLayout(this.getPersonalFolderLayout(folderId));
		},
		// No rule - folders off or nothing visible - means null, and the caller keeps its own fallback.
		getDefaultLayout() {
			if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isChatFoldersWebAvailable)) {
				return null;
			}

			// Invisible member folders take no part in navigation, so the default folder is the first
			// visible one and not the first one of the registry.
			const [firstFolder] = im_v2_application_core.Core.getStore().getters['recent/folders/getVisibleList'];
			if (!firstFolder) {
				return null;
			}
			return this.getFolderLayout(firstFolder);
		},
		// Never looks at the current layout: the only question it answers is where a plain chat is shown.
		getRegularChatsLayout() {
			const allFolder = im_v2_application_core.Core.getStore().getters['recent/folders/getByCode'](im_v2_const.SystemFolderCode.all);
			// The composition of the All folder belongs to the server, so a folder left without one
			// resolves to nothing - the answer is then the same as with no folder at all.
			const folderLayout = allFolder ? this.getFolderLayout(allFolder) : null;
			return folderLayout ?? {
				name: im_v2_const.Layout.chat
			};
		},
		getFolderIcon(folderCode) {
			return getIconByFolderCode(folderCode);
		},
		// The right to open the screen is decided by the caller, not here.
		openAllFolderSettings() {
			void im_v2_lib_layout.LayoutManager.getInstance().setLayout({
				name: im_v2_const.Layout.folderAllSettings
			});
		}
	};

	const EVENT_NAMESPACE = 'BX.Messenger.v2.Lib.Folder.DeletePopup';
	class FolderDeletePopup extends main_core_events.EventEmitter {
		static events = {
			onConfirm: 'onConfirm',
			onCancel: 'onCancel'
		};
		#dialog;
		#confirmed = false;
		constructor() {
			super();
			this.setEventNamespace(EVENT_NAMESPACE);
			this.#initDialog();
		}
		show() {
			this.#dialog.show();
		}
		#hide() {
			this.#dialog.hide();
		}
		#initDialog() {
			const params = {
				title: main_core.Loc.getMessage('IM_LIB_FOLDER_DELETE_POPUP_TITLE'),
				closeByEsc: true,
				content: this.#getContainer(),
				centerButtons: [this.#getConfirmButton(), this.#getCancelButton()],
				events: {
					onHide: () => this.#onPopupHide()
				}
			};
			this.#dialog = new ui_system_dialog.Dialog(params);
		}
		#getContainer() {
			return main_core.Tag.render`
			<div class="bx-im-folder-delete-popup__container bx-im-messenger__scope" data-testid="folder-delete-popup">
				<div class="bx-im-folder-delete-popup__text">
					${main_core.Loc.getMessage('IM_LIB_FOLDER_DELETE_POPUP_TEXT')}
				</div>
			</div>
		`;
		}
		#getConfirmButton() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('IM_LIB_FOLDER_DELETE_POPUP_CONFIRM'),
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.FILLED_ALERT,
				size: ui_buttons.ButtonSize.LARGE,
				wide: true,
				dataset: {
					testid: 'folder-delete-popup-confirm-btn'
				},
				onclick: () => {
					this.#confirmed = true;
					this.emit(FolderDeletePopup.events.onConfirm);
					this.#hide();
				}
			});
		}
		#getCancelButton() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('IM_LIB_FOLDER_DELETE_POPUP_CANCEL'),
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				size: ui_buttons.ButtonSize.LARGE,
				wide: true,
				dataset: {
					testid: 'folder-delete-popup-cancel-btn'
				},
				onclick: () => this.#hide()
			});
		}
		#onPopupHide() {
			if (this.#confirmed) {
				return;
			}
			this.emit(FolderDeletePopup.events.onCancel);
		}
	}

	exports.FolderDeletePopup = FolderDeletePopup;
	exports.FolderManager = FolderManager;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.UI.IconSet, BX.Event, BX.UI.System, BX.UI);
//# sourceMappingURL=folder.bundle.js.map
