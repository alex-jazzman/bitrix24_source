export function resolveCanvasEscape(initial: Object): string
{
	if (!initial.lane && !initial.pool)
	{
		return initial.root && initial.notesMode ? 'notes' : 'baseline';
	}

	if (!initial.root || initial.owner)
	{
		return 'owner';
	}

	return initial.lane ? 'lane' : 'pool';
}
