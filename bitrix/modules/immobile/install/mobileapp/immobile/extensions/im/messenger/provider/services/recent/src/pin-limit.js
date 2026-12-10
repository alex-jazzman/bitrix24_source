/**
 * @module im/messenger/provider/services/recent/pin-limit
 */
jn.define('im/messenger/provider/services/recent/pin-limit', (require, exports, module) => {
	const { Alert, ButtonType } = require('alert');
	const { Type } = require('type');
	const { Loc } = require('im/messenger/loc');
	const { ErrorType, getMaxPinnedChats } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');

	const PinLimitScope = Object.freeze({
		folder: 'folder',
		project: 'project',
	});

	/**
	 * Phrase codes of one point of pinning: the scoped pair plus the general text. Every caller keeps
	 * its own codes in its own lang file, while the choice between them is made here alone.
	 *
	 * @typedef {object} PinLimitPhraseCodes
	 * @property {string} general
	 * @property {string} folder
	 * @property {string} project
	 */

	/**
	 * Title of the scope the refusal names, taken from the model that owns it. The project comes as
	 * the chat id of the parent, not as the dialog id the collection of dialogs is keyed by.
	 *
	 * @param {object} scopeData
	 * @return {?string}
	 */
	const getScopeName = (scopeData) => {
		const { getters } = serviceLocator.get('core').getStore();

		if (scopeData.scope === PinLimitScope.folder)
		{
			return getters['folderModel/getById'](scopeData.folderId)?.title;
		}

		if (scopeData.scope === PinLimitScope.project)
		{
			return getters['dialoguesModel/getByChatId'](scopeData.parentChatId)?.name;
		}

		return null;
	};

	/**
	 * The general text is the answer to a refusal that names no scope: with folder-scoped pins off
	 * the server counts one set for the whole messenger and says so without scope data. It answers
	 * the unnamed scope as well - a set the models do not know yet has no name to put in the text.
	 *
	 * The number of the limit comes from the folder limits of the portal, not from the text of the
	 * phrase, so one value serves every screen that names it.
	 *
	 * @param {?object} scopeData
	 * @param {PinLimitPhraseCodes} phraseCodes
	 * @return {string}
	 */
	const getPinLimitMessage = (scopeData, phraseCodes) => {
		const scopedPhraseCode = phraseCodes[scopeData?.scope];
		const scopeName = Type.isStringFilled(scopedPhraseCode) ? getScopeName(scopeData) : null;

		if (!Type.isStringFilled(scopeName))
		{
			return Loc.getMessage(phraseCodes.general);
		}

		return Loc.getMessage(scopedPhraseCode, {
			'#NAME#': scopeName,
			'#LIMIT#': getMaxPinnedChats(),
		});
	};

	/**
	 * Tells the user which set is full, and stays silent on every other refusal: the caller rolls the
	 * pin back either way.
	 *
	 * @param {RunActionError[]} errors
	 * @param {PinLimitPhraseCodes} phraseCodes
	 */
	const showPinLimitAlert = (errors, phraseCodes) => {
		const limitError = (Type.isArray(errors) ? errors : [])
			.find((item) => item?.code === ErrorType.folder.pinsLimitExceeded)
		;

		if (!limitError)
		{
			return;
		}

		Alert.confirm(
			null,
			getPinLimitMessage(limitError.customData, phraseCodes),
			[
				{
					type: ButtonType.DEFAULT,
				},
			],
		);
	};

	module.exports = { showPinLimitAlert };
});
