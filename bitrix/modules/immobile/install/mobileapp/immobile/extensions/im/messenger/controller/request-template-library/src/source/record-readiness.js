/**
 * @module im/messenger/controller/request-template-library/src/source/record-readiness
 */
jn.define('im/messenger/controller/request-template-library/src/source/record-readiness', (require, exports, module) => {
	const { Type } = require('type');

	/**
	 * @desc What the library hands over to the one who opened it. The full text travels as the text of
	 *       the message, the version — so the catalog can reject an outdated launch on its own, the
	 *       section — so the receiver knows where the person started the launch from.
	 *
	 *       A section that is not known does not travel at all: there is no default value for it, and
	 *       an empty one would read as a section of its own.
	 * @param {ScenarioRecord} record
	 * @param {string} instruction
	 * @param {?string} [section]
	 * @return {{id: string, type: string, version: number, instruction: string, section?: string}}
	 */
	const toLaunchPayload = (record, instruction, section = null) => {
		const payload = {
			id: record.id,
			type: record.type,
			version: record.version,
			instruction,
		};

		if (section)
		{
			payload.section = section;
		}

		return payload;
	};

	/**
	 * Lists carry the preview only, so the full instruction is asked for separately and may not come
	 * back: the record could be gone from another device. A missing text and a blank one are the same
	 * answer here — neither can be launched, and an empty edit form would overwrite the real one.
	 *
	 * @param {ScenarioRecord | null} record
	 * @param {string | null} instruction
	 * @return {boolean}
	 */
	const isRecordReady = (record, instruction) => {
		return Boolean(record) && Type.isString(instruction) && instruction.trim() !== '';
	};

	module.exports = { isRecordReady, toLaunchPayload };
});
