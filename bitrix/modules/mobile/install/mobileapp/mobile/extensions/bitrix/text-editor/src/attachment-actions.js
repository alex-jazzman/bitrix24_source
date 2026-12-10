/**
 * @module text-editor/src/attachment-actions
 */
jn.define('text-editor/src/attachment-actions', (require, exports, module) => {
	const { Loc } = require('loc');
	const { Type } = require('type');

	const createAttachmentActions = (file, { allowInsertToText, onInsertAttachmentIntoText, openFileViewer }) => {
		return [
			allowInsertToText && {
				id: 'insert-to-text',
				title: Loc.getMessage('MOBILEAPP_TEXT_EDITOR_FILE_INSERT_TO_TEXT'),
				onClickCallback: () => {
					if (!Type.isArray(file.files) || Type.isNil(file.id) || file.id === '')
					{
						return;
					}

					const currentFile = file.files.find((item) => {
						return Type.isPlainObject(item) && !Type.isNil(item.id) && String(item.id) === String(file.id);
					});

					if (currentFile)
					{
						void onInsertAttachmentIntoText(currentFile);
					}
				},
			},
			{
				id: 'show-file',
				title: Loc.getMessage('MOBILEAPP_TEXT_EDITOR_FILE_SHOW'),
				onClickCallback: () => {
					void openFileViewer(file);
				},
			},
			!file.readOnly && {
				id: 'remove',
				title: Loc.getMessage('MOBILEAPP_TEXT_EDITOR_FILE_REMOVE'),
				onClickCallback: () => {
					file.onDeleteAttachmentItem();
				},
			},
		].filter(Boolean);
	};

	const getAttachmentFileId = (file) => {
		if (!Type.isPlainObject(file) || Type.isNil(file.id) || file.id === '')
		{
			return null;
		}

		return String(file.id).startsWith('mobile')
			? (file.token || file.serverFileId || file.id)
			: file.id
		;
	};

	module.exports = { createAttachmentActions, getAttachmentFileId };
});
