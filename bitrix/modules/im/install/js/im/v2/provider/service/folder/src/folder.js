import { Type } from 'main.core';

import { Core } from 'im.v2.application.core';
import { RestMethod, SystemFolderCode, type SystemFolderCodeItem } from 'im.v2.const';
import { FolderManager } from 'im.v2.lib.folder';
import { Logger } from 'im.v2.lib.logger';
import { Notifier } from 'im.v2.lib.notifier';
import { runAction } from 'im.v2.lib.rest';
import { UuidManager } from 'im.v2.lib.uuid';
import { type ImModelFolder, type ImModelFolderChat } from 'im.v2.model';

type FolderFields = {
	title: string,
	dialogIds: string[],
};

type FolderUpdateParams = {
	folderId: number,
	fields: {
		title: string,
		dialogIds: string[] | typeof CLEAR_COMPOSITION_FLAG,
	},
};

// An item of the composite folder setup screen. It carries no texts: the title and the description
// come from the folder object it points at, and the link between the two is `folderId` alone -
// the stored code of the showcase source differs from the one on the wire.
// SystemFolderCodeItem is a client mirror: it can lag behind the server and nothing checks it at runtime.
// Declared here and nowhere else: the shape belongs to the answer of the server, and the screen that
// draws it reads it from here.
export type FolderSourceItem = {
	folderId: number,
	code: SystemFolderCodeItem,
	enabled: boolean,
	togglable: boolean,
	lockReason?: string,
};

type FolderSourcesResult = {
	sources: FolderSourceItem[],
	folders: ImModelFolder[],
};

// The answer of a hide: the folder list as a snapshot and the sources that hide switched on in the
// general list, counted by the server. The undo switches off exactly those.
type FolderHideResult = {
	folders: ImModelFolder[],
	returnedSourceCodes: SystemFolderCodeItem[],
};

// The order of the visible folders as the client knew it, the folders coming back to it and the
// folders leaving it: one screen, one save.
export type FolderListSaveFields = {
	order: number[],
	restore: number[],
	hide: number[],
};

const CLEAR_COMPOSITION_FLAG = 'N';

export class FolderService
{
	async add(fields: FolderFields): Promise<ImModelFolder>
	{
		Logger.warn('FolderService: add', fields);

		const queryParams = { data: { fields } };
		const addResult: { folder: ImModelFolder } = await runAction(RestMethod.imV2FolderAdd, queryParams)
			.catch(([error]) => {
				console.error('FolderService: add error:', error);
				Notifier.folder.handleCompositionError(error);
				throw error;
			});

		const { folder } = addResult;

		await Core.getStore().dispatch('recent/folders/add', folder);

		return folder;
	}

	async update(folderId: number, fields: FolderFields): Promise<ImModelFolder>
	{
		Logger.warn('FolderService: update', folderId, fields);

		const queryParams = { data: prepareUpdateParams(folderId, fields) };
		const updateResult: { folder: ImModelFolder } = await runAction(RestMethod.imV2FolderUpdate, queryParams)
			.catch(([error]) => {
				console.error('FolderService: update error:', error);
				Notifier.folder.handleCompositionError(error);
				throw error;
			});

		const { folder } = updateResult;

		await Core.getStore().dispatch('recent/folders/update', folder);

		return folder;
	}

	async delete(folderId: number): Promise<void>
	{
		Logger.warn('FolderService: delete', folderId);

		const queryParams = { data: { folderId } };
		await runAction(RestMethod.imV2FolderDelete, queryParams)
			.catch(([error]) => {
				console.error('FolderService: delete error:', error);
				throw error;
			});

		FolderManager.handleOpenedFolder(folderId);

		await Core.getStore().dispatch('recent/folders/delete', { id: folderId });
	}

	// The model gets the answer and not the request: the client knows neither the resulting
	// `hiddenByUser`, published against an invariant of the server, nor the composition that invariant
	// may have given back to the general list. That new composition arrives as an ordinary folder of
	// the same set, so one action applies the whole answer and no branch tells the two apart.
	async hide(folderId: number): Promise<void>
	{
		Logger.warn('FolderService: hide', folderId);

		const store = Core.getStore();
		const folder: ?ImModelFolder = store.getters['recent/folders/getById'](folderId);

		const queryParams = { data: { folderId } };
		const hideResult: FolderHideResult = await runAction(RestMethod.imV2FolderHide, queryParams)
			.catch(([error]) => {
				console.error('FolderService: hide error:', error);
				// The right to hide is decided by the server anew, so the refusal of the invariant is
				// the likely one here and is named by the same reader the save of the list uses.
				Notifier.folder.handleSaveListError(error);
				throw error;
			});

		// Before the answer reaches the model, as in `delete` above: the exit is resolved against the
		// registry the user was looking at, and the rail loses the folder only once the screen has moved.
		FolderManager.handleOpenedFolder(folderId);

		await this.#applyFolderList(hideResult.folders);

		Notifier.folder.onHideComplete(folder?.code, (event: Event, balloon: { close: () => void }): void => {
			void this.#undoHide(folderId, hideResult.returnedSourceCodes, balloon).catch(() => {});
		});
	}

	// The pair of the hide: the same answer, the whole folder list as a snapshot, applied the very same
	// way. It carries no order and no source - the source the hide switched on is switched off apart.
	async show(folderId: number): Promise<void>
	{
		Logger.warn('FolderService: show', folderId);

		const queryParams = { data: { folderId } };
		const showResult: { folders: ImModelFolder[] } = await runAction(RestMethod.imV2FolderShow, queryParams)
			.catch(([error]) => {
				console.error('FolderService: show error:', error);
				// The general phrase and not the reader the save of the list uses: that one speaks of a
				// folder list the user of the notification never opened.
				Notifier.onDefaultError();
				throw error;
			});

		await this.#applyFolderList(showResult.folders);
	}

	// The rule of the folder goes to the model first and the request follows it: both menus and the card
	// of the rail read the folder itself, so a click waiting for the answer would show nothing at all.
	// A refusal puts the folder back the way it stood before the click; the answer of the success is not
	// applied - the same folder arrives again as its own `folderUpdate`.
	async setMuted(folderId: number, isMuted: boolean): Promise<void>
	{
		Logger.warn('FolderService: setMuted', folderId, isMuted);

		const store = Core.getStore();
		const folder: ?ImModelFolder = store.getters['recent/folders/getById'](folderId);
		if (!folder)
		{
			return;
		}

		const previousValue = folder.isMuted === true;

		await store.dispatch('recent/folders/update', { id: folderId, isMuted });

		const method = isMuted ? RestMethod.imV2FolderMute : RestMethod.imV2FolderUnmute;
		await runAction(method, { data: { folderId } })
			.catch(async ([error]) => {
				console.error('FolderService: setMuted error:', error);
				await store.dispatch('recent/folders/update', { id: folderId, isMuted: previousValue });

				throw error;
			});
	}

	// The order goes to the server and no further: when it reaches the model is the caller's to say.
	// The one caller is the drag of the strip, which applies the order while it lasts.
	async sort(orderedIds: number[]): Promise<void>
	{
		Logger.warn('FolderService: sort', orderedIds);

		const queryParams = {
			data: {
				folderIds: orderedIds,
				actionUuid: UuidManager.getInstance().getActionUuid(),
			},
		};
		await runAction(RestMethod.imV2FolderSort, queryParams)
			.catch(([error]) => {
				console.error('FolderService: sort error:', error);
				throw error;
			});
	}

	// The model gets the answer and not the request, as in `hide` above: the folders the save touched
	// are not in the order it sent, and a folder coming back would stay marked invisible. The order and
	// the new composition of the general list arrive inside the folders themselves.
	async saveList(fields: FolderListSaveFields): Promise<void>
	{
		Logger.warn('FolderService: saveList', fields);

		const queryParams = {
			data: {
				folderIds: fields.order,
				showFolderIds: fields.restore,
				hideFolderIds: fields.hide,
			},
		};
		const saveResult: { folders: ImModelFolder[] } = await runAction(RestMethod.imV2FolderSaveList, queryParams)
			.catch(([error]) => {
				console.error('FolderService: saveList error:', error);
				throw error;
			});

		// Before the answer reaches the model: after the write there is nothing left to compare with.
		fields.hide.forEach((folderId) => FolderManager.handleOpenedFolder(folderId));

		await this.#applyFolderList(saveResult.folders);
	}

	async addChats(folderId: number, chats: ImModelFolderChat[]): Promise<void>
	{
		Logger.warn('FolderService: addChats', folderId, chats);

		const queryParams = { data: { folderId, dialogIds: chats.map((chat) => chat.dialogId) } };
		await runAction(RestMethod.imV2FolderAddChats, queryParams)
			.catch(([error]) => {
				console.error('FolderService: addChats error:', error);
				Notifier.folder.handleCompositionError(error);
				throw error;
			});

		await Core.getStore().dispatch('recent/folders/addChats', { folderId, chats });

		Notifier.folder.onAddChatComplete();
	}

	// The answer belongs to the setup screen alone and stays in its local state: the folder registry
	// holds only the folders `Folder.list` gives out, and the codes here are not checked against the
	// client mirror of the system codes.
	async getSources(folderId: number): Promise<FolderSourcesResult>
	{
		Logger.warn('FolderService: getSources', folderId);

		const queryParams = { data: { folderId } };

		return runAction(RestMethod.imV2FolderGetSources, queryParams)
			.catch(([error]) => {
				console.error('FolderService: getSources error:', error);
				Notifier.folder.onSourcesLoadError();
				throw error;
			});
	}

	// `sourceCodes` is the whole set of the sources that stay on, not a delta.
	async updateSources(folderId: number, sourceCodes: SystemFolderCodeItem[]): Promise<void>
	{
		Logger.warn('FolderService: updateSources', folderId, sourceCodes);

		const queryParams = { data: { folderId, sourceCodes } };
		const updateResult: { sourceFolders: SystemFolderCodeItem[] } = await runAction(
			RestMethod.imV2FolderUpdateSources,
			queryParams,
		).catch(([error]) => {
			console.error('FolderService: updateSources error:', error);
			Notifier.folder.onSourcesSaveError();
			throw error;
		});

		// the server normalizes the set silently, so the folder gets the codes of the answer and not
		// the ones sent; the `folderUpdate` push carrying the same set arrives later and repeats this
		const { sourceFolders: codes } = updateResult;

		// An empty set is a legitimate answer, a missing one is no answer at all. The write went through
		// on the server all the same, so the folder is left with the composition it has and the push
		// above brings the new one: a set of nothing here would cost the folder the mark of a composite
		// one, and with it the way back to this very screen.
		if (!Array.isArray(codes))
		{
			return;
		}

		const store = Core.getStore();
		const folder: ImModelFolder = store.getters['recent/folders/getById'](folderId);
		const definition = { ...folder.definition, sourceFolders: codes };

		await store.dispatch('recent/folders/update', { id: folderId, definition });
	}

	// The answer of the hide and of the save is the whole folder list, so the model takes it as a
	// snapshot. A folder missing from it was deleted from another device and its own event has not come
	// yet: the screen leaves it first, as it does for a hidden one. An empty list is never a legal
	// answer - the system sections are always there - and would empty the whole rail.
	async #applyFolderList(folders: ImModelFolder[]): Promise<void>
	{
		if (!Type.isArrayFilled(folders))
		{
			return;
		}

		const answerIds = new Set(folders.map((folder) => Number(folder.id)));
		const storedFolders: ImModelFolder[] = Core.getStore().getters['recent/folders/getList'];
		storedFolders
			.filter((folder) => !answerIds.has(folder.id))
			.forEach((folder) => FolderManager.handleOpenedFolder(folder.id));

		await Core.getStore().dispatch('recent/folders/replace', folders);
	}

	// The notice leaves with the press, and that is the whole guard against a second one: no element,
	// no second click. The two steps go in this order and no other - while the folder stays hidden the
	// server keeps the source of its section in the composition, so taking it out any earlier writes
	// nothing.
	async #undoHide(
		folderId: number,
		returnedSourceCodes: SystemFolderCodeItem[],
		balloon: { close: () => void },
	): Promise<void>
	{
		balloon?.close();

		await this.show(folderId);

		if (returnedSourceCodes.length === 0)
		{
			return;
		}

		const allFolder: ?ImModelFolder = Core.getStore().getters['recent/folders/getByCode'](SystemFolderCode.all);
		if (!allFolder)
		{
			return;
		}

		// Read again and never taken from before the hide: the window of the undo has no upper bound,
		// and a set from back then would overwrite whatever was changed meanwhile.
		const remainingSources = (allFolder.definition?.sourceFolders ?? [])
			.filter((code: SystemFolderCodeItem) => !returnedSourceCodes.includes(code))
		;

		await this.updateSources(allFolder.id, remainingSources);
	}
}

const prepareUpdateParams = (folderId: number, fields: FolderFields): FolderUpdateParams => {
	const dialogIds = fields.dialogIds.length > 0 ? fields.dialogIds : CLEAR_COMPOSITION_FLAG;

	return {
		folderId,
		fields: {
			title: fields.title,
			dialogIds,
		},
	};
};
