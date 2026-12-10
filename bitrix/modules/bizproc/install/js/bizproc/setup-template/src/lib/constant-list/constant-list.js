export function resolveListOptionValue(value: string, options: { [key: string]: string }): string
{
	if (value === '' || Object.hasOwn(options, value))
	{
		return value;
	}

	const legacyOption = Object.entries(options).find(([, label]) => label === value);

	return legacyOption ? legacyOption[0] : value;
}

export function resolveListDefault(
	value: string | Array<string>,
	options: { [key: string]: string },
): { keys: Array<string>, missing: Array<string>, labels: Array<string> }
{
	const result = { keys: [], missing: [], labels: [] };
	const values = Array.isArray(value) ? value : [value];

	values.forEach((entry) => {
		if (entry === '')
		{
			return;
		}

		const key = resolveListOptionValue(entry, options);
		if (Object.hasOwn(options, key))
		{
			result.keys.push(key);
			result.labels.push(options[key]);
		}
		else
		{
			result.missing.push(entry);
			result.labels.push(entry);
		}
	});

	return result;
}
