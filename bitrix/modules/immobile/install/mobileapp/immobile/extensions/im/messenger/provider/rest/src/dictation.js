/* eslint-disable flowtype/require-return-type */

/**
 * @module im/messenger/provider/rest/src/dictation
 */
jn.define('im/messenger/provider/rest/src/dictation', (require, exports, module) => {
	const { Type } = require('type');
	const { runAction } = require('im/messenger/lib/rest');
	const { RestMethod } = require('im/messenger/const');

	/**
	 * @class DictationRest
	 */
	class DictationRest
	{
		/**
		 * @desc Sends a voice record for recognition. The answer only names the queued job:
		 * the recognised text arrives later by a pull event of its own.
		 * The name of the record is not sent - the format is fixed and the server names the file.
		 * @param {object} options
		 * @param {string|number} options.dialogId
		 * @param {string} options.content m4a record in base64
		 * @return {Promise<{dictationId: string}>}
		 */
		transcribe(options = {})
		{
			if (!options.dialogId)
			{
				throw new Error('DictationRest: options.dialogId is required.');
			}

			if (!Type.isStringFilled(options.content))
			{
				throw new TypeError('DictationRest: options.content must be a filled string.');
			}

			const data = {
				dialogId: options.dialogId,
				fields: {
					content: options.content,
				},
			};

			// the record itself must never reach the device log
			return runAction(
				RestMethod.imV2ChatDictationTranscribe,
				{ data },
				{ maskDataKeysInLog: ['fields'] },
			);
		}
	}

	module.exports = {
		DictationRest,
	};
});
