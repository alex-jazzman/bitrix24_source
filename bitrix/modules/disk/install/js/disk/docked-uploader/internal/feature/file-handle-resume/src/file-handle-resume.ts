import { Loc, Type } from 'main.core';

import { type FsDirectoryHandle } from 'disk.docked-uploader.internal.lib.directory-walk';
import { HandleStore } from 'disk.docked-uploader.internal.infrastructure.service.handle-store';

const MARKS_KEY_PREFIX = 'bx-disk-docked-uploader-fsa-handles:';

// The list grows only on the FSA reselect path and shrinks on commit or cancel, so the cap
// guards against a tab abandoned mid-transfer leaving entries behind forever. Past it the
// oldest item loses its mark and the handle behind it, falling back to the reselect path it
// would take anyway.
const MAX_MARKS = 200;

type FsPermissionMode = 'read' | 'readwrite';
type FsPermissionState = 'granted' | 'denied' | 'prompt';

// FileSystemFileHandle permission methods are not yet in the ambient DOM lib types.
type FsFileHandle = FileSystemFileHandle & {
	queryPermission?: (descriptor: { mode: FsPermissionMode }) => Promise<FsPermissionState>;
	requestPermission?: (descriptor: { mode: FsPermissionMode }) => Promise<FsPermissionState>;
};

type FsWindow = typeof window & {
	showOpenFilePicker?: (options?: { multiple?: boolean }) => Promise<FsFileHandle[]>;
	showDirectoryPicker?: (options?: { mode?: FsPermissionMode }) => Promise<FsDirectoryHandle>;
};

/** A picked file together with its persistable File System Access handle. */
export type FileHandlePick = { file: File; handle: FsFileHandle };

/**
 * File System Access docking (P4.T3): a progressive enhancement over the guaranteed
 * reselect path (P3.T3). Where the browser supports it (Chromium), a FileSystemFileHandle
 * captured at pick time is persisted by server itemId and, after a reload, re-permissioned
 * so an interrupted_needs_file element continues without a fresh file pick. Where it is not
 * supported, or permission is refused, everything falls back to reselect - the server
 * contract is untouched (ADR Q-002).
 *
 * The permission prompt must run inside a user gesture (browser rule), so resume is only
 * ever driven from the reselect click, never silently on restore.
 *
 * The same window API carries the FOLDER picker the reselect of a folder element opens.
 * That handle is walked once and dropped - the handle store below keeps file handles.
 *
 * Which items have a stored handle is mirrored in localStorage, so the question "is there
 * anything to delete?" is answered without opening the store: every successful commit calls
 * forget(), and the store would otherwise pull ui.dexie into the ordinary upload path.
 */
class FileHandleResumeManager
{
	isSupported(): boolean
	{
		return typeof window !== 'undefined' && 'showOpenFilePicker' in window;
	}

	// Opens the native picker (FSA path). Returns the file and its handle, or null on
	// cancel / unsupported so the caller falls back to the <input> reselect.
	async openPicker(): Promise<FileHandlePick | null>
	{
		if (!this.isSupported())
		{
			return null;
		}

		try
		{
			const picker = (window as FsWindow).showOpenFilePicker;
			const handles = picker !== undefined ? await picker({ multiple: false }) : [];
			const handle = handles[0];
			if (handle === undefined)
			{
				return null;
			}

			return { file: await handle.getFile(), handle };
		}
		catch
		{
			return null; // AbortError (user cancelled) or any picker failure -> reselect
		}
	}

	// Whether the browser can open the native FOLDER picker. A capability of its own: the
	// file picker above does not promise it, and the reselect of a folder element needs
	// exactly this one (a file dialog cannot pick a folder).
	isDirectorySupported(): boolean
	{
		return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
	}

	// Opens the native folder picker (FSA path). Returns the picked directory handle for the
	// caller to walk, or null on cancel / unsupported. Read-only: the reselect of a folder
	// only ever reads the files back out of it.
	async openDirectoryPicker(): Promise<FsDirectoryHandle | null>
	{
		if (!this.isDirectorySupported())
		{
			return null;
		}

		try
		{
			const picker = (window as FsWindow).showDirectoryPicker;

			return picker !== undefined ? await picker({ mode: 'read' }) : null;
		}
		catch
		{
			return null; // AbortError (user cancelled) or any picker failure
		}
	}

	async persist(itemId: string, handle: FsFileHandle): Promise<void>
	{
		// Marked before the write, never after: a mark without a handle costs one store call,
		// a handle without a mark would never be deleted.
		const evicted = this.#mark(itemId);

		await HandleStore.put(itemId, handle);

		try
		{
			// An itemId the cap pushed out of the marks is out of forget()'s reach, so its
			// handle leaves the store together with its mark.
			await Promise.all(evicted.map((evictedId) => HandleStore.delete(evictedId)));
		}
		catch
		{
			// The caller does not await persist(), so a store failure must not surface as an
			// unhandled rejection.
		}
	}

	async forget(itemId: string): Promise<void>
	{
		if (!this.isSupported() || !this.#mayHaveHandle(itemId))
		{
			return;
		}

		await HandleStore.delete(itemId);
		this.#unmark(itemId);
	}

	/**
	 * Attempts to resume from a stored handle under the current user gesture. Returns the
	 * file (handle re-permissioned) or null when there is no handle, permission is refused,
	 * or the underlying file is gone - every null is a signal to fall back to reselect.
	 */
	async tryResume(itemId: string): Promise<FileHandlePick | null>
	{
		if (!this.isSupported() || !this.#mayHaveHandle(itemId))
		{
			return null;
		}

		const handle = (await HandleStore.get(itemId)) as FsFileHandle | null;
		if (handle === null)
		{
			return null;
		}

		if (!(await this.#ensureReadPermission(handle)))
		{
			return null;
		}

		try
		{
			return { file: await handle.getFile(), handle };
		}
		catch
		{
			// The file was moved or deleted since it was picked - drop the dead handle.
			await this.forget(itemId);

			return null;
		}
	}

	async #ensureReadPermission(handle: FsFileHandle): Promise<boolean>
	{
		const descriptor = { mode: 'read' as FsPermissionMode };
		try
		{
			if (handle.queryPermission !== undefined && (await handle.queryPermission(descriptor)) === 'granted')
			{
				return true;
			}

			// 'prompt' (and 'denied', which re-prompts): request under the user gesture.
			return handle.requestPermission !== undefined
				&& (await handle.requestPermission(descriptor)) === 'granted';
		}
		catch
		{
			return false;
		}
	}

	// A handle only ever reaches the store through persist() above, so an itemId missing from
	// the marks cannot have one. Unreadable marks answer "maybe", which is the behaviour that
	// was there before them: ask the store itself.
	#mayHaveHandle(itemId: string): boolean
	{
		const marks = this.#readMarks();

		return marks === null || marks.includes(itemId);
	}

	// Returns the itemIds the cap pushed out of the list. Nothing marks them any more, so
	// #mayHaveHandle() answers "no" for them and forget() would never open the store again.
	#mark(itemId: string): string[]
	{
		const marks = this.#readMarks();
		if (marks === null || marks.includes(itemId))
		{
			return [];
		}

		const marked = [...marks, itemId];
		const kept = marked.slice(-MAX_MARKS);
		this.#writeMarks(kept);

		return marked.slice(0, marked.length - kept.length);
	}

	#unmark(itemId: string): void
	{
		const marks = this.#readMarks();
		if (marks !== null)
		{
			this.#writeMarks(marks.filter((marked) => marked !== itemId));
		}
	}

	// null is "cannot tell" (blocked, full or corrupted storage), told apart from the empty
	// list, which is a definite "nothing is stored".
	#readMarks(): string[] | null
	{
		try
		{
			const raw = window.localStorage.getItem(this.#marksKey());
			if (raw === null)
			{
				return [];
			}

			const parsed: unknown = JSON.parse(raw);

			return Array.isArray(parsed) ? parsed.filter((itemId): itemId is string => Type.isStringFilled(itemId)) : null;
		}
		catch
		{
			return null;
		}
	}

	#writeMarks(itemIds: string[]): void
	{
		try
		{
			if (itemIds.length === 0)
			{
				window.localStorage.removeItem(this.#marksKey());

				return;
			}

			window.localStorage.setItem(this.#marksKey(), JSON.stringify(itemIds));
		}
		catch
		{
			// Losing a write only costs the shortcut: forget() goes to the store, as before.
		}
	}

	// localStorage is origin-scoped; the user is named on top of that so two accounts sharing
	// one browser do not read each other's marks.
	#marksKey(): string
	{
		return `${MARKS_KEY_PREFIX}${Loc.getMessage('USER_ID') ?? '0'}`;
	}
}

export const FileHandleResume = new FileHandleResumeManager();
