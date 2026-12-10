/**
 * @module layout/ui/field-filter/analytics/src/filter-type
 */
jn.define('layout/ui/field-filter/analytics/src/filter-type', (require, exports, module) => {
	const { Type } = require('type');
	const { isEqual } = require('utils/object');
	const {
		buildRows,
		serializeValues,
		deserializeValues,
	} = require('layout/ui/field-filter/values');

	/**
	 * What the applied filter is, in the words of the analytics markup (`p2` of `filter_apply`).
	 */
	const FilterType = Object.freeze({
		NONE: 'filter_none',
		PRESET: 'filter_preset',
		CUSTOM: 'filter_custom',
		CURRENT: 'filter_current',
	});

	/**
	 * A preset the user saved: the web storage mints its id from a timestamp (`filter_1695645000000`),
	 * while the presets of a module carry a word (`filter_my`, `filter_in_work`).
	 */
	const CUSTOM_PRESET_ID = /^filter_\d+$/;

	/**
	 * @param {unknown} presetId
	 * @return {boolean}
	 */
	const isCustomPresetId = (presetId) => Type.isString(presetId) && CUSTOM_PRESET_ID.test(presetId);

	/**
	 * The form holds a preset only while it says exactly what the preset says: both sides are
	 * compared in the serialized shape, the one the request carries.
	 *
	 * @param {FieldDescriptor[]} descriptors
	 * @param {SavedFilter} preset
	 * @param {FilterValues} values
	 * @param {string} search
	 * @return {boolean}
	 */
	const isPresetUntouched = (descriptors, preset, values, search) => {
		const restored = deserializeValues(descriptors, preset.fields);

		return isEqual(
			serializeValues(descriptors, values, search),
			serializeValues(descriptors, restored.values, restored.search),
		);
	};

	/**
	 * @param {FilterTypeParams} params
	 * @return {AppliedFilterType}
	 */
	const classifyFilterType = ({
		descriptors,
		values,
		search,
		currentFilterId,
		presets,
		presetsLoaded = true,
		presetSnapshot,
	}) => {
		if (buildRows(descriptors, values, search).length === 0)
		{
			return FilterType.NONE;
		}

		if (!presetsLoaded && Type.isStringFilled(currentFilterId))
		{
			const untouched = presetSnapshot?.currentFilterId === currentFilterId
				&& isEqual(
					serializeValues(descriptors, values, search),
					serializeValues(descriptors, presetSnapshot.values, presetSnapshot.search),
				);

			return untouched
				? (isCustomPresetId(currentFilterId) ? FilterType.CUSTOM : FilterType.PRESET)
				: FilterType.CURRENT;
		}

		const preset = (
			Type.isStringFilled(currentFilterId) && Type.isArray(presets)
				? presets.find((item) => item?.id === currentFilterId)
				: null
		);

		if (!preset || !isPresetUntouched(descriptors, preset, values, search))
		{
			return FilterType.CURRENT;
		}

		return isCustomPresetId(preset.id) ? FilterType.CUSTOM : FilterType.PRESET;
	};

	module.exports = {
		FilterType,
		isCustomPresetId,
		classifyFilterType,
	};
});
