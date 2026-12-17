/**
 * @module im/messenger/controller/dialog/lib/attach-preview/src/native-api
 */
jn.define('im/messenger/controller/dialog/lib/attach-preview/src/native-api', (require, exports, module) => {
	/**
	 * The only place that knows where the attachment API lives: the picker and the system source
	 * belong to the `dialogs` global, the preview belongs to the `chat.dialog` widget of the open chat.
	 * A missing method is an integration error; the native flag `chat_attach_surface_v1` is checked
	 * by `Feature.isAttachSurfaceAvailable`, not here.
	 *
	 * @param {AttachPreviewNativeHost} host
	 * @return {AttachPreviewNativeApi | null}
	 */
	function getNativeApi({ chatDialog = null, dialogs = globalThis.dialogs } = {})
	{
		if (
			typeof dialogs?.openAttachmentPicker !== 'function'
			|| typeof dialogs?.openSystemSource !== 'function'
			|| typeof chatDialog?.openAttachmentPreview !== 'function'
		)
		{
			return null;
		}

		return {
			openAttachmentPicker: (params) => dialogs.openAttachmentPicker(params),
			openSystemSource: (params) => dialogs.openSystemSource(params),
			openAttachmentPreview: (params) => chatDialog.openAttachmentPreview(params),
		};
	}

	module.exports = { getNativeApi };
});
