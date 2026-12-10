const COLLAPSED_VALUE_LENGTH = 80;
const CONTEXT_LENGTH = 20;
const CHANGED_PREVIEW_LENGTH = 40;
const ELLIPSIS = '…';

function findDifferenceBounds(left, right)
{
	const shortestLength = Math.min(left.length, right.length);
	let prefixLength = 0;
	while (prefixLength < shortestLength && left[prefixLength] === right[prefixLength])
	{
		prefixLength++;
	}

	if (prefixLength === left.length && prefixLength === right.length)
	{
		return { prefixLength, suffixLength: 0, isEqual: true };
	}

	let suffixLength = 0;
	while (
		suffixLength < shortestLength - prefixLength
		&& left[left.length - suffixLength - 1] === right[right.length - suffixLength - 1]
	)
	{
		suffixLength++;
	}

	return { prefixLength, suffixLength, isEqual: false };
}

function fullParts(value, bounds)
{
	if (bounds.isEqual)
	{
		return value.length > 0 ? [{ text: value.join(''), changed: false }] : [];
	}

	const changedEnd = value.length - bounds.suffixLength;
	const before = value.slice(0, bounds.prefixLength).join('');
	const changed = value.slice(bounds.prefixLength, changedEnd).join('');
	const after = value.slice(changedEnd).join('');

	return [
		...(before === '' ? [] : [{ text: before, changed: false }]),
		{ text: changed, changed: true, empty: changed === '' },
		...(after === '' ? [] : [{ text: after, changed: false }]),
	];
}

function previewChanged(value)
{
	if (value.length <= CHANGED_PREVIEW_LENGTH)
	{
		return value.join('');
	}

	const sideLength = CHANGED_PREVIEW_LENGTH / 2;

	return `${value.slice(0, sideLength).join('')}${ELLIPSIS}${value.slice(-sideLength).join('')}`;
}

function previewParts(value, bounds)
{
	if (bounds.isEqual)
	{
		const text = value.length > COLLAPSED_VALUE_LENGTH
			? `${value.slice(0, COLLAPSED_VALUE_LENGTH).join('')}${ELLIPSIS}`
			: value.join('')
		;

		return text === '' ? [] : [{ text, changed: false }];
	}

	const changedEnd = value.length - bounds.suffixLength;
	const beforeStart = Math.max(0, bounds.prefixLength - CONTEXT_LENGTH);
	const afterEnd = Math.min(value.length, changedEnd + CONTEXT_LENGTH);
	const before = value.slice(beforeStart, bounds.prefixLength).join('');
	const changed = value.slice(bounds.prefixLength, changedEnd);
	const after = value.slice(changedEnd, afterEnd).join('');

	return [
		...(beforeStart > 0 ? [{ text: ELLIPSIS, changed: false }] : []),
		...(before === '' ? [] : [{ text: before, changed: false }]),
		{ text: previewChanged(changed), changed: true, empty: changed.length === 0 },
		...(after === '' ? [] : [{ text: after, changed: false }]),
		...(afterEnd < value.length ? [{ text: ELLIPSIS, changed: false }] : []),
	];
}

function buildValue(value, bounds)
{
	return {
		fullParts: fullParts(value, bounds),
		previewParts: previewParts(value, bounds),
		isEmpty: value.length === 0,
	};
}

export function buildVersionDiffValuePair(viewedValue, currentValue)
{
	const viewed = [...viewedValue];
	const current = [...currentValue];
	const bounds = findDifferenceBounds(viewed, current);

	return {
		viewed: buildValue(viewed, bounds),
		current: buildValue(current, bounds),
		isCollapsible: Math.max(viewed.length, current.length) > COLLAPSED_VALUE_LENGTH,
	};
}
