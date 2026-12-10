/**
 * @typedef {import('../../../entities/test-run').ProductionValuesResponse} ProductionValuesResponse
 * @typedef {import('../../../entities/test-run').RunForm} RunForm
 * @typedef {import('../../../entities/test-run').TestRunField} TestRunField
 * @typedef {Object} ManualValues
 * @property {Record<string, unknown> | null} returnValues
 * @property {Record<string, unknown> | null} documentFields
 */

/**
 * @param {TestRunField[]} fields
 * @param {Record<string, unknown>} values
 * @param {Record<string, unknown> | null} manual - null when the group was not rendered
 * @returns {TestRunField[]}
 */
function fillFields(fields, values, manual)
{
	return fields.map((field) => {
		if (Object.prototype.hasOwnProperty.call(values, field.name))
		{
			return { ...field, value: values[field.name], valueSource: 'production' };
		}

		if (manual === null)
		{
			return field;
		}

		return {
			...field,
			value: Object.prototype.hasOwnProperty.call(manual, field.name) ? manual[field.name] : null,
		};
	});
}

/**
 * @param {RunForm} form
 * @param {ManualValues} manual
 * @param {ProductionValuesResponse} response
 * @returns {RunForm | null}
 */
export function applyProductionValues(form, manual, response)
{
	if (response.patch === null || response.state === 'unavailable')
	{
		return null;
	}

	const { returnValues, documentFields, documentSource } = response.patch;

	return {
		...form,
		returnFields: fillFields(form.returnFields, returnValues, manual.returnValues),
		document: documentSource === 'create'
			? {
				...form.document,
				createFields: fillFields(form.document.createFields, documentFields, manual.documentFields),
				source: 'create',
				canSelect: false,
				savedDocumentId: null,
			}
			: form.document,
	};
}
