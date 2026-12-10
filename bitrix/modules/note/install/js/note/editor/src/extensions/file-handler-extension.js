import { FileHandler } from '@tiptap/extension-file-handler';

export function createFileHandlerExtension(): Object
{
	return FileHandler.configure({
		allowedMimeTypes: undefined,
		onDrop: (editor, files, pos) => {
			editor.storage.clipboardPasteCoordinator?.uploadRegistry?.insertFiles(files, pos);
		},
	});
}
