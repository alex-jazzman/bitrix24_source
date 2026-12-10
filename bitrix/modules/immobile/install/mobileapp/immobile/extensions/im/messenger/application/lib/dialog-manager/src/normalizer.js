/**
 * @module im/messenger/application/lib/dialog-manager/src/normalizer
 */
jn.define('im/messenger/application/lib/dialog-manager/src/normalizer', (require, exports, module) => {
	const { Type } = require('type');
	const { clone } = require('utils/object');

	/**
	 * @param {DialogOpenOptions} options
	 * @return {DialogOpenOptions}
	 */
	function normalizeOpenDialogOptions(options)
	{
		/**
		 * @type {DialogOpenOptions}
		 */
		const normalizedOptions = clone(options);
		if (options.dialogId)
		{
			normalizedOptions.dialogId = String(options.dialogId);
		}

		if (!Type.isFunction(options.onClose))
		{
			normalizedOptions.onClose = () => {};
		}

		// declining by default: a caller that does not handle the error itself keeps the
		// standard toast of the manager
		if (!Type.isFunction(options.onOpenError))
		{
			normalizedOptions.onOpenError = () => false;
		}

		if (Type.isUndefined(options.actionsAfterOpen))
		{
			normalizedOptions.actionsAfterOpen = [];
		}

		if (!Type.isBoolean(options.makeTabActive))
		{
			normalizedOptions.makeTabActive = true;
		}

		return normalizedOptions;
	}

	module.exports = { normalizeOpenDialogOptions };
});
