/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, im_v2_application_core, im_v2_const, im_v2_lib_folder, im_v2_lib_logger, im_v2_lib_notifier, im_v2_lib_rest, im_v2_lib_uuid) {
	'use strict';

	// An item of the composite folder setup screen. It carries no texts: the title and the description
	// come from the folder object it points at, and the link between the two is `folderId` alone -
	// the stored code of the showcase source differs from the one on the wire.
	// SystemFolderCodeItem is a client mirror: it can lag behind the server and nothing checks it at runtime.
	// Declared here and nowhere else: the shape belongs to the answer of the server, and the screen that
	// draws it reads it from here.

	// The answer of a hide: the folder list as a snapshot and the sources that hide switched on in the
	// general list, counted by the server. The undo switches off exactly those.

	// The order of the visible folders as the client knew it, the folders coming back to it and the
	// folders leaving it: one screen, one save.

	const CLEAR_COMPOSITION_FLAG = 'N';
	class FolderService {
		async add(fields) {
			im_v2_lib_logger.Logger.warn('FolderService: add', fields);
			const queryParams = {
				data: {
					fields
				}
			};
			const addResult = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2FolderAdd, queryParams).catch(([error]) => {
				console.error('FolderService: add error:', error);
				im_v2_lib_notifier.Notifier.folder.handleCompositionError(error);
				throw error;
			});
			const {
				folder
			} = addResult;
			await im_v2_application_core.Core.getStore().dispatch('recent/folders/add', folder);
			return folder;
		}
		async update(folderId, fields) {
			im_v2_lib_logger.Logger.warn('FolderService: update', folderId, fields);
			const queryParams = {
				data: prepareUpdateParams(folderId, fields)
			};
			const updateResult = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2FolderUpdate, queryParams).catch(([error]) => {
				console.error('FolderService: update error:', error);
				im_v2_lib_notifier.Notifier.folder.handleCompositionError(error);
				throw error;
			});
			const {
				folder
			} = updateResult;
			await im_v2_application_core.Core.getStore().dispatch('recent/folders/update', folder);
			return folder;
		}
		async delete(folderId) {
			im_v2_lib_logger.Logger.warn('FolderService: delete', folderId);
			const queryParams = {
				data: {
					folderId
				}
			};
			await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2FolderDelete, queryParams).catch(([error]) => {
				console.error('FolderService: delete error:', error);
				throw error;
			});
			im_v2_lib_folder.FolderManager.handleOpenedFolder(folderId);
			await im_v2_application_core.Core.getStore().dispatch('recent/folders/delete', {
				id: folderId
			});
		}

		// The model gets the answer and not the request: the client knows neither the resulting
		// `hiddenByUser`, published against an invariant of the server, nor the composition that invariant
		// may have given back to the general list. That new composition arrives as an ordinary folder of
		// the same set, so one action applies the whole answer and no branch tells the two apart.
		async hide(folderId) {
			im_v2_lib_logger.Logger.warn('FolderService: hide', folderId);
			const store = im_v2_application_core.Core.getStore();
			const folder = store.getters['recent/folders/getById'](folderId);
			const queryParams = {
				data: {
					folderId
				}
			};
			const hideResult = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2FolderHide, queryParams).catch(([error]) => {
				console.error('FolderService: hide error:', error);
				// The right to hide is decided by the server anew, so the refusal of the invariant is
				// the likely one here and is named by the same reader the save of the list uses.
				im_v2_lib_notifier.Notifier.folder.handleSaveListError(error);
				throw error;
			});

			// Before the answer reaches the model, as in `delete` above: the exit is resolved against the
			// registry the user was looking at, and the rail loses the folder only once the screen has moved.
			im_v2_lib_folder.FolderManager.handleOpenedFolder(folderId);
			await this.#applyFolderList(hideResult.folders);
			im_v2_lib_notifier.Notifier.folder.onHideComplete(folder?.code, (event, balloon) => {
				void this.#undoHide(folderId, hideResult.returnedSourceCodes, balloon).catch(() => {});
			});
		}

		// The pair of the hide: the same answer, the whole folder list as a snapshot, applied the very same
		// way. It carries no order and no source - the source the hide switched on is switched off apart.
		async show(folderId) {
			im_v2_lib_logger.Logger.warn('FolderService: show', folderId);
			const queryParams = {
				data: {
					folderId
				}
			};
			const showResult = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2FolderShow, queryParams).catch(([error]) => {
				console.error('FolderService: show error:', error);
				// The general phrase and not the reader the save of the list uses: that one speaks of a
				// folder list the user of the notification never opened.
				im_v2_lib_notifier.Notifier.onDefaultError();
				throw error;
			});
			await this.#applyFolderList(showResult.folders);
		}

		// The rule of the folder goes to the model first and the request follows it: both menus and the card
		// of the rail read the folder itself, so a click waiting for the answer would show nothing at all.
		// A refusal puts the folder back the way it stood before the click; the answer of the success is not
		// applied - the same folder arrives again as its own `folderUpdate`.
		async setMuted(folderId, isMuted) {
			im_v2_lib_logger.Logger.warn('FolderService: setMuted', folderId, isMuted);
			const store = im_v2_application_core.Core.getStore();
			const folder = store.getters['recent/folders/getById'](folderId);
			if (!folder) {
				return;
			}
			const previousValue = folder.isMuted === true;
			await store.dispatch('recent/folders/update', {
				id: folderId,
				isMuted
			});
			const method = isMuted ? im_v2_const.RestMethod.imV2FolderMute : im_v2_const.RestMethod.imV2FolderUnmute;
			await im_v2_lib_rest.runAction(method, {
				data: {
					folderId
				}
			}).catch(async ([error]) => {
				console.error('FolderService: setMuted error:', error);
				await store.dispatch('recent/folders/update', {
					id: folderId,
					isMuted: previousValue
				});
				throw error;
			});
		}

		// The order goes to the server and no further: when it reaches the model is the caller's to say.
		// The one caller is the drag of the strip, which applies the order while it lasts.
		async sort(orderedIds) {
			im_v2_lib_logger.Logger.warn('FolderService: sort', orderedIds);
			const queryParams = {
				data: {
					folderIds: orderedIds,
					actionUuid: im_v2_lib_uuid.UuidManager.getInstance().getActionUuid()
				}
			};
			await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2FolderSort, queryParams).catch(([error]) => {
				console.error('FolderService: sort error:', error);
				throw error;
			});
		}

		// The model gets the answer and not the request, as in `hide` above: the folders the save touched
		// are not in the order it sent, and a folder coming back would stay marked invisible. The order and
		// the new composition of the general list arrive inside the folders themselves.
		async saveList(fields) {
			im_v2_lib_logger.Logger.warn('FolderService: saveList', fields);
			const queryParams = {
				data: {
					folderIds: fields.order,
					showFolderIds: fields.restore,
					hideFolderIds: fields.hide
				}
			};
			const saveResult = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2FolderSaveList, queryParams).catch(([error]) => {
				console.error('FolderService: saveList error:', error);
				throw error;
			});

			// Before the answer reaches the model: after the write there is nothing left to compare with.
			fields.hide.forEach(folderId => im_v2_lib_folder.FolderManager.handleOpenedFolder(folderId));
			await this.#applyFolderList(saveResult.folders);
		}
		async addChats(folderId, chats) {
			im_v2_lib_logger.Logger.warn('FolderService: addChats', folderId, chats);
			const queryParams = {
				data: {
					folderId,
					dialogIds: chats.map(chat => chat.dialogId)
				}
			};
			await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2FolderAddChats, queryParams).catch(([error]) => {
				console.error('FolderService: addChats error:', error);
				im_v2_lib_notifier.Notifier.folder.handleCompositionError(error);
				throw error;
			});
			await im_v2_application_core.Core.getStore().dispatch('recent/folders/addChats', {
				folderId,
				chats
			});
			im_v2_lib_notifier.Notifier.folder.onAddChatComplete();
		}

		// The answer belongs to the setup screen alone and stays in its local state: the folder registry
		// holds only the folders `Folder.list` gives out, and the codes here are not checked against the
		// client mirror of the system codes.
		async getSources(folderId) {
			im_v2_lib_logger.Logger.warn('FolderService: getSources', folderId);
			const queryParams = {
				data: {
					folderId
				}
			};
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2FolderGetSources, queryParams).catch(([error]) => {
				console.error('FolderService: getSources error:', error);
				im_v2_lib_notifier.Notifier.folder.onSourcesLoadError();
				throw error;
			});
		}

		// `sourceCodes` is the whole set of the sources that stay on, not a delta.
		async updateSources(folderId, sourceCodes) {
			im_v2_lib_logger.Logger.warn('FolderService: updateSources', folderId, sourceCodes);
			const queryParams = {
				data: {
					folderId,
					sourceCodes
				}
			};
			const updateResult = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2FolderUpdateSources, queryParams).catch(([error]) => {
				console.error('FolderService: updateSources error:', error);
				im_v2_lib_notifier.Notifier.folder.onSourcesSaveError();
				throw error;
			});

			// the server normalizes the set silently, so the folder gets the codes of the answer and not
			// the ones sent; the `folderUpdate` push carrying the same set arrives later and repeats this
			const {
				sourceFolders: codes
			} = updateResult;

			// An empty set is a legitimate answer, a missing one is no answer at all. The write went through
			// on the server all the same, so the folder is left with the composition it has and the push
			// above brings the new one: a set of nothing here would cost the folder the mark of a composite
			// one, and with it the way back to this very screen.
			if (!Array.isArray(codes)) {
				return;
			}
			const store = im_v2_application_core.Core.getStore();
			const folder = store.getters['recent/folders/getById'](folderId);
			const definition = {
				...folder.definition,
				sourceFolders: codes
			};
			await store.dispatch('recent/folders/update', {
				id: folderId,
				definition
			});
		}

		// The answer of the hide and of the save is the whole folder list, so the model takes it as a
		// snapshot. A folder missing from it was deleted from another device and its own event has not come
		// yet: the screen leaves it first, as it does for a hidden one. An empty list is never a legal
		// answer - the system sections are always there - and would empty the whole rail.
		async #applyFolderList(folders) {
			if (!main_core.Type.isArrayFilled(folders)) {
				return;
			}
			const answerIds = new Set(folders.map(folder => Number(folder.id)));
			const storedFolders = im_v2_application_core.Core.getStore().getters['recent/folders/getList'];
			storedFolders.filter(folder => !answerIds.has(folder.id)).forEach(folder => im_v2_lib_folder.FolderManager.handleOpenedFolder(folder.id));
			await im_v2_application_core.Core.getStore().dispatch('recent/folders/replace', folders);
		}

		// The notice leaves with the press, and that is the whole guard against a second one: no element,
		// no second click. The two steps go in this order and no other - while the folder stays hidden the
		// server keeps the source of its section in the composition, so taking it out any earlier writes
		// nothing.
		async #undoHide(folderId, returnedSourceCodes, balloon) {
			balloon?.close();
			await this.show(folderId);
			if (returnedSourceCodes.length === 0) {
				return;
			}
			const allFolder = im_v2_application_core.Core.getStore().getters['recent/folders/getByCode'](im_v2_const.SystemFolderCode.all);
			if (!allFolder) {
				return;
			}

			// Read again and never taken from before the hide: the window of the undo has no upper bound,
			// and a set from back then would overwrite whatever was changed meanwhile.
			const remainingSources = (allFolder.definition?.sourceFolders ?? []).filter(code => !returnedSourceCodes.includes(code));
			await this.updateSources(allFolder.id, remainingSources);
		}
	}
	const prepareUpdateParams = (folderId, fields) => {
		const dialogIds = fields.dialogIds.length > 0 ? fields.dialogIds : CLEAR_COMPOSITION_FLAG;
		return {
			folderId,
			fields: {
				title: fields.title,
				dialogIds
			}
		};
	};

	exports.FolderService = FolderService;
})(this.BX.Messenger.v2.Service = this.BX.Messenger.v2.Service || {}, BX??{}, BX?.Messenger?.v2?.Application??{}, BX?.Messenger?.v2?.Const??{}, BX?.Messenger?.v2?.Lib??{}, BX?.Messenger?.v2?.Lib??{}, BX?.Messenger?.v2?.Lib??{}, BX?.Messenger?.v2?.Lib??{}, BX?.Messenger?.v2?.Lib??{});;
//# sourceMappingURL=folder.bundle.js.map
