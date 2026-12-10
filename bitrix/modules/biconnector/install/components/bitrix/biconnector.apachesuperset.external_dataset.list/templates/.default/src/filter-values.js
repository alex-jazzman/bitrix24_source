type FilterValues = {
	values: Array<string | number>,
	labels: Array<string>,
};

/**
 * Values and labels of a filter field are parallel arrays, so the label goes by the value position:
 * a label saved before an update may differ from the current title.
 */
export function removeFilterValue(values: Array<string | number>, labels: Array<string>, id: number): FilterValues
{
	const isKept = (value) => parseInt(value, 10) !== id;
	const keptLabels = labels.length === values.length
		? labels.filter((label, index) => isKept(values[index]))
		: labels
	;

	return {
		values: values.filter((value) => isKept(value)),
		labels: keptLabels,
	};
}
