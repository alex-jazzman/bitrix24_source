function nextId(properties, prefix)
{
	const pattern = new RegExp(`^${prefix}_(\\d+)$`);
	const numbers = Object.keys(properties ?? {}).map((id) => Number(pattern.exec(id)?.[1] ?? 0));

	return `${prefix}_${Math.max(0, ...numbers) + 1}`;
}

export const nextInputId = (properties) => nextId(properties?.Inputs, 'In');
export const nextOutputId = (properties) => nextId(properties?.Outputs, 'Out');
