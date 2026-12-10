import { Dom, Event, Loc, Tag, Text } from 'main.core';
import { Center as NotificationCenter } from 'ui.notification';

import { useQueueStore, type ItemView } from 'disk.docked-uploader.internal.model';
import { UploadTransport } from 'disk.docked-uploader.internal.feature.upload-transport';
import { FileHandleResume } from 'disk.docked-uploader.internal.feature.file-handle-resume';

/**
 * Reselect-file use-case (P3.T3). An `interrupted_needs_file` element lost its live
 * File on reload (a File cannot cross a reload), so restore classified it as needing
 * one. The user picks a local file; it is checked by name/size against the element
 * metadata, bound to the element and the transfer is started from scratch through
 * UploadTransport (P2.T2). A file that does not match is refused (ERR-003): the user is
 * told which file the element waits for, and the element stays `interrupted_needs_file`
 * with its reselect action - another file never lands under the element's name.
 *
 * Where the File System Access API is available (P4.T3) the picker is the native
 * showOpenFilePicker, which yields a persistable handle: a stored handle is re-permissioned
 * and resumed WITHOUT a fresh pick, and a fresh pick's handle is persisted so the next
 * reload can resume. Browsers without FSA (Firefox/Safari) keep the guaranteed `<input>`
 * path - the only one available everywhere, and the server contract is identical either way.
 *
 * There is deliberately no token-resume here: an `interrupted_needs_file` element has
 * no live temp/token on the server (ADR recovery section), so a full re-upload is the
 * only path.
 */
class ReselectFileManager
{
	// Opens the picker from the click handler so the file dialog / permission prompt keep
	// the user gesture.
	execute(item: ItemView): void
	{
		if (FileHandleResume.isSupported())
		{
			void this.#resumeOrPick(item);

			return;
		}

		this.#openInput(item);
	}

	async #resumeOrPick(item: ItemView): Promise<void>
	{
		// A stored handle from a previous session: re-permission it under this gesture and
		// continue without a fresh pick.
		const resumed = await FileHandleResume.tryResume(item.itemId);
		if (resumed !== null)
		{
			if (this.#accepts(item, resumed.file))
			{
				this.#bindAndStart(item, resumed.file);
			}
			else
			{
				// The file behind the stored handle changed since it was picked: the handle is
				// dropped, so the next click opens the picker instead of refusing again.
				void FileHandleResume.forget(item.itemId);
			}

			return;
		}

		// No usable handle: open the native picker and persist the new handle for next time.
		// A cancelled picker is a deliberate user action - no <input> fallback behind it.
		// Only the handle of a file the element accepts is persisted.
		const picked = await FileHandleResume.openPicker();
		if (picked !== null && this.#accepts(item, picked.file))
		{
			void FileHandleResume.persist(item.itemId, picked.handle);
			this.#bindAndStart(item, picked.file);
		}
	}

	#openInput(item: ItemView): void
	{
		const input: HTMLInputElement = Tag.render`<input type="file" style="display: none;"/>`;
		const onChange = (): void => {
			const file = input.files !== null && input.files.length > 0 ? input.files[0] : null;
			if (file !== null && this.#accepts(item, file))
			{
				this.#bindAndStart(item, file);
			}

			Event.unbind(input, 'change', onChange);
			Dom.remove(input);
		};

		Event.bind(input, 'change', onChange);
		Dom.append(input, document.body);
		input.click();
	}

	// ERR-003: a file that differs by name/size from the element is refused, and the user is
	// told which one the element waits for. Nothing is bound, so the element keeps its status.
	#accepts(item: ItemView, file: File): boolean
	{
		if (!this.#isDifferentFile(item, file))
		{
			return true;
		}

		NotificationCenter.notify({
			content: Loc.getMessage('DISK_DOCKED_UPLOADER_RESELECT_MISMATCH_REJECTED', {
				'#NAME#': Text.encode(item.name),
			}) ?? '',
		});

		return false;
	}

	#bindAndStart(item: ItemView, file: File): void
	{
		const store = useQueueStore();
		store.setItemFile(item.itemId, file);

		const bound = store.getItem(item.itemId);
		if (bound !== undefined)
		{
			UploadTransport.upload([bound]);
		}
	}

	#isDifferentFile(item: ItemView, file: File): boolean
	{
		const nameMismatch = item.name !== file.name.normalize('NFC');
		const sizeMismatch = item.size !== null && item.size !== file.size;

		return nameMismatch || sizeMismatch;
	}
}

export const ReselectFile = new ReselectFileManager();
