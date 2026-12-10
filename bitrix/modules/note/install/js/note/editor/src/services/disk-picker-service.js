import { Event, Runtime, Type } from 'main.core';
import { getNoteClient } from 'note.client';
import { NoteThemeContext } from 'note.ui.theme-context';
import { toPositiveInt } from '../utils/normalize';

type PickedFile = {
	diskObjectId: number,
	assetType: 'image' | 'video' | 'file',
};

// A file of Disk to import into an article: the server hands it by its id, the name and size are checked first.
export type DiskImportItem = {
	objectId: number,
	name: string,
	size: number,
};

// `fileType` is the kind Disk's classifier gives the file, as the attachment answers ('image', 'video', ...).
type PickerItem = { objectId: number, name: string, size: number, fileType: string };

const ASSET_TYPES = Object.freeze(['image', 'video', 'file']);

// Disk's own picker is a popup with a hard minimum of this size, so a screen it does not fit is a
// screen it must not be offered on — a phone browser included, where it would open wider than the
// window. Inside the native shell the picker of the app stands in its place.
const DISK_PICKER_MIN_WIDTH = 980;
const DISK_PICKER_MIN_HEIGHT = 538;

export function fitsDiskPickerWindow(): boolean
{
	const view = globalThis.window;

	return Boolean(view)
		&& view.innerWidth >= DISK_PICKER_MIN_WIDTH
		&& view.innerHeight >= DISK_PICKER_MIN_HEIGHT
	;
}

/**
 * Whether files may be taken from the Disk picker here: the portal lets Disk files into articles, the app does not
 * pick them through its own shell, and the window of the picker fits. One rule for the source button of the editor
 * and for the import window; `fits` is passed by the one who follows the size of the window itself.
 */
type DiskPickerConditions = {
	diskAttachmentsEnabled: boolean,
	nativeShell: boolean,
	fits?: boolean,
};

export function isDiskPickerAvailable({ diskAttachmentsEnabled, nativeShell, fits }: DiskPickerConditions): boolean
{
	return Boolean(diskAttachmentsEnabled) && !nativeShell && (fits ?? fitsDiskPickerWindow());
}

/**
 * [API-01] What the document actually holds of what was asked for, each with the kind of block it
 * belongs in. The kind is the server's answer and nobody else's: it reads it with Disk's own
 * classifier, and a second map of the same thing here would drift apart the moment Disk learns a new
 * kind. The block a document shows is decided by the KIND of file, never by where it came from — an
 * image from Disk is the same image block as an uploaded one.
 */
function toPickedFiles(items: mixed): Array<PickedFile>
{
	if (!Type.isArrayFilled(items))
	{
		return [];
	}

	return items
		.map((item: mixed) => {
			const diskObjectId = Type.isPlainObject(item) ? toPositiveInt(item.objectId) : null;
			const assetType = Type.isPlainObject(item) ? String(item.assetType ?? '') : '';

			return (diskObjectId !== null && ASSET_TYPES.includes(assetType))
				? { diskObjectId, assetType }
				: null
			;
		})
		.filter(Boolean)
	;
}

/**
 * A failure of this service itself: there was no document to pick for, or the picker could not be
 * put on screen at all. The message is diagnostics for a developer — unlike a refusal from our own
 * controller, nobody wrote it for a user to read, so a caller that reports the failure must use a
 * localized text of its own and never this one.
 */
export class DiskPickerServiceError extends Error
{
	constructor(message: string)
	{
		super(message);
		this.name = 'DiskPickerServiceError';
	}
}

// A file of Disk over the limit of the field that asked for it.
export class DiskFileTooLargeError extends DiskPickerServiceError
{
	constructor()
	{
		super('Disk file is too large');
		this.name = 'DiskFileTooLargeError';
	}
}

/**
 * Whose text the user sees when picking a file from Disk failed. A refusal from our own server
 * (feature switched off between render and click, lost rights) comes with the message it wrote for
 * the user; our own failure has none, and gets the localized fallback the caller passes in. A
 * request that never reached the server carries its English 'Network error' in the very same place,
 * so it is filtered out here before it can be mistaken for a message written for a user to read.
 */
export function resolveDiskPickerErrorMessage(error: mixed, fallback: string): string
{
	if (error instanceof DiskPickerServiceError)
	{
		return fallback;
	}

	// A request that never reached the controller carries no text written for a user (it is marked
	// with isRequestFailure), so it gets the localized fallback instead of its English wording.
	if (error?.isRequestFailure === true)
	{
		return fallback;
	}

	return Type.isStringFilled(error?.message) ? error.message : fallback;
}

/**
 * Opens Disk's file picker and turns the choice into attachment nodes.
 *
 * The picker is loaded on demand rather than declared as a dependency of the editor bundle: it only
 * exists on portals that have Disk with the universal picker switched on, and everybody else should
 * not pay for its stack. The entry point that calls this is already gated on the same server flag.
 *
 * Nothing about the picker is reimplemented here — no menu, no texts, no error messages. Its errors
 * are its own to show, so an error callback here stays silent by design. A refusal from our own
 * controller is the opposite case: the picker is not open yet and nobody else is going to report it,
 * so it travels to the caller untouched, carrying the message the server wrote for the user.
 */
export class DiskPickerService
{
	/**
	 * @throws the server's own rejection when it refuses to issue a config (feature off, document
	 *   gone, no edit right) — its message is meant to be shown to the user as it came.
	 * @throws DiskPickerServiceError when the refusal is ours and has no such message.
	 */
	static fetchSignedConfig(documentId: number): Promise<Object>
	{
		return this.#fetchConfig('note.infrastructure.FileController.getDiskPickerConfig', documentId);
	}

	static async #fetchConfig(action: string, documentId: number): Promise<Object>
	{
		const id = toPositiveInt(documentId);
		if (id === null)
		{
			throw new DiskPickerServiceError('Document context is required');
		}

		const response = await getNoteClient().run(action, { documentId: id });

		const signedConfig = response?.signedConfig;
		if (!Type.isPlainObject(signedConfig))
		{
			throw new DiskPickerServiceError('Disk picker config is unavailable');
		}

		return signedConfig;
	}

	/**
	 * Resolves with the picked files, or with an empty array when the user cancelled or the picker
	 * failed to open. Cancelling must leave the document exactly as it was.
	 *
	 * What comes back is already attached to the document — see attach(). The caller cannot be left to
	 * remember that: it is what decides whether the other readers of the document can open the file at
	 * all, and the block is inserted right after.
	 */
	static async pick(documentId: number): Promise<Array<PickedFile>>
	{
		const items = await this.#openPicker(await this.fetchSignedConfig(documentId));

		return this.attach(documentId, items.map((item: PickerItem) => item.objectId));
	}

	/**
	 * The files chosen in the picker for the document, not attached yet: the upload field checks them against
	 * what it takes first. Empty when the user cancelled. A refusal to issue the config is thrown as by
	 * fetchSignedConfig.
	 */
	static async pickItems(documentId: number): Promise<Array<PickerItem>>
	{
		return this.#openPicker(await this.fetchSignedConfig(documentId));
	}

	/**
	 * The content of a file of Disk, read on the rights of the current user: the HTML field puts it through its
	 * own upload, as a file chosen on the computer. A file that has grown past `maxSize` since it was picked is
	 * refused by its length before it is read.
	 */
	static async download(objectId: number, { maxSize = 0 }: { maxSize?: number } = {}): Promise<Blob>
	{
		const id = toPositiveInt(objectId);
		if (id === null)
		{
			throw new DiskPickerServiceError('Disk object is required');
		}

		const response = await fetch(`/bitrix/services/main/ajax.php?action=disk.api.file.download&fileId=${id}`, {
			credentials: 'same-origin',
		});
		// A refusal of Disk comes as JSON in place of the file.
		const type = String(response.headers.get('content-type') ?? '');
		if (!response.ok || type.includes('application/json'))
		{
			throw new DiskPickerServiceError('Disk file is unavailable');
		}

		const length = Number(response.headers.get('content-length'));
		if (maxSize > 0 && length > maxSize)
		{
			response.body?.cancel?.();
			throw new DiskFileTooLargeError();
		}

		return response.blob();
	}

	/**
	 * One file of Disk for the import into an article, or null when the user cancelled. The config is the one of
	 * the import, for a single file; the file is not attached to the article — the import reads it, it does not
	 * become a block. A refusal to issue the config is thrown as by fetchSignedConfig.
	 */
	// An aborted signal stands for a window closed meanwhile: no picker opens and no choice is handed.
	static async pickForImport(documentId: number, { signal }: { signal?: ?AbortSignal } = {}): Promise<?DiskImportItem>
	{
		const signedConfig = await this.#fetchConfig(
			'note.infrastructure.ArticleImportController.getDiskPickerConfig',
			documentId,
		);
		if (signal?.aborted)
		{
			return null;
		}

		const [item] = await this.#openPicker(signedConfig, signal);

		return signal?.aborted ? null : (item ?? null);
	}

	// An aborted signal keeps the picker shut, and closes it while it is being set up or is open.
	static async #openPicker(signedConfig: Object, signal: ?AbortSignal = null): Promise<Array<PickerItem>>
	{
		const { DiskPicker } = await Runtime.loadExtension('disk.disk-picker');
		if (!DiskPicker)
		{
			throw new DiskPickerServiceError('Disk picker extension is unavailable');
		}

		if (signal?.aborted)
		{
			return [];
		}

		return new Promise((resolve) => {
			let picked = [];
			let detachTheme = null;
			const picker = new DiskPicker();
			const onAbort = (): void => picker.close();
			const settle = (items: Array<PickerItem>): void => {
				if (signal)
				{
					Event.unbind(signal, 'abort', onAbort);
				}
				detachTheme?.();
				detachTheme = null;
				resolve(items);
			};
			if (signal)
			{
				Event.bind(signal, 'abort', onAbort);
			}

			picker.open({
				signedConfig,
				onOpen: ({ container }) => {
					detachTheme = NoteThemeContext.themeForeignContainer(container);
				},
				onSelect: (result) => {
					picked = (result?.items ?? [])
						.map((item) => ({
							objectId: toPositiveInt(item?.objectId),
							name: Type.isString(item?.name) ? item.name : '',
							size: Math.max(0, Number(item?.size) || 0),
							fileType: Type.isString(item?.fileType) ? item.fileType : '',
						}))
						.filter((item) => item.objectId !== null)
					;
				},
				// onClose fires for every outcome the picker actually opened for — selection and cancel —
				// so the theme subscription is dropped in exactly one place and repeated opens cannot
				// pile them up.
				onClose: () => settle(picked),
				// A picker that never opened (its bootstrap failed, or a session is already running)
				// reports the failure here and never reaches onClose. Without this the promise would
				// hang forever and every click would leave another one pending. The picker has already
				// told the user what happened; we only make sure the document stays as it was.
				onError: () => settle([]),
			});
		});
	}

	/**
	 * Attaches the chosen files to the document at once, without waiting for their tokens to reach the
	 * stored text, and answers with what the document actually holds of them.
	 *
	 * The attachment is what routes the permission question to the document: until it exists, Disk asks
	 * whether the reader may read somebody else's file and answers no, so every reader but the person
	 * who picked it sees the block as unavailable. Doing it here also means it is done on the rights of
	 * that person, at the one moment we know it is them asking.
	 *
	 * Done before the nodes are inserted, and awaited: the batch resolve is triggered by a block
	 * appearing, and its answer is remembered per object — resolved a moment too early, the block would
	 * keep the url that only its picker can open until something dropped that cache. It is also what
	 * says which kind of block each file belongs in, so there is nothing to insert before it answers.
	 *
	 * An object the server left out — unreadable to this reader, or past the document's own ceiling —
	 * gets no block and no word about it, exactly as before. A request that never reached the server is
	 * a different matter and is thrown on: nothing is inserted either way, but the reader who picked the
	 * files is told why nothing happened. Guessing a kind of block for such a file would be worse than
	 * the wait — for a file of Disk nothing ever recomputes it, and the wrong block would stay wrong.
	 *
	 * Both ways of picking pass through here: the picker of the browser above, and the picker of the
	 * app through the shell.
	 *
	 * @param objectIds ids of Disk objects, as the picker of either side reports them.
	 */
	static async attach(documentId: number, objectIds: Array<number>): Promise<Array<PickedFile>>
	{
		const id = toPositiveInt(documentId);
		const ids = [...new Set(
			(Array.isArray(objectIds) ? objectIds : [])
				.map((objectId) => toPositiveInt(objectId))
				.filter((objectId) => objectId !== null),
		)];
		if (id === null || ids.length === 0)
		{
			return [];
		}

		const response = await getNoteClient().run('note.infrastructure.FileController.attachDiskObjects', {
			documentId: id,
			objectIds: ids,
		});

		return toPickedFiles(response?.items);
	}
}
