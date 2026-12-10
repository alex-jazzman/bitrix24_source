import { type DropCapture, type FsEntry } from './types';

type EntryItem = DataTransferItem & { webkitGetAsEntry?: () => FsEntry | null };

/**
 * Takes the snapshot of a drop while the event is still live (P17.T1).
 *
 * `dataTransfer.items` is emptied by the browser the moment the drop handler returns, so
 * `webkitGetAsEntry` has to be called here and now - a caller that awaits anything first
 * (a lazy bundle load between the gesture and the parsing) would find an empty list and
 * lose every dropped folder. The flat files are taken along in the same breath: they are
 * the fallback for a browser without the entry API and die with the same object.
 */
export function captureDrop(dataTransfer: DataTransfer): DropCapture
{
	const items = dataTransfer.items ? [...dataTransfer.items] as EntryItem[] : [];
	const entries: FsEntry[] = [];
	items.forEach((item) => {
		// No webkitGetAsEntry at all: a browser without the entry API, where the flat files
		// below are the only thing left of the drop.
		if (item.kind !== 'file' || item.webkitGetAsEntry === undefined)
		{
			return;
		}

		const entry = item.webkitGetAsEntry();
		if (entry !== null)
		{
			entries.push(entry);
		}
	});

	return { entries, files: dataTransfer.files ? [...dataTransfer.files] : [] };
}

/**
 * Takes the snapshot of an `<input>` selection (P17.T1).
 *
 * A FileList is a live view of the input: `input.value = ''` (which the folder.list
 * template does right after handing the selection over, so the same file can be picked
 * twice) empties it. The File objects themselves are independent and survive, so copying
 * the list out is all it takes to make the selection outlive the change event.
 */
export function captureFileList(fileList: FileList): File[]
{
	return [...fileList];
}
