// Splits the panel height between sections: each gets min(content, even slice), leftovers go to the
// others. Never below `minimum` unless the room is too small, since the panel itself does not scroll.
export function shareSectionRoom(contents: number[], room: number, minimum: number): number[]
{
	const shares = Array.from({ length: contents.length }, () => 0);
	if (contents.length === 0)
	{
		return shares;
	}

	const slice = Math.min(minimum, room / contents.length);
	const order = contents.map((content, index) => index).sort((a, b) => contents[a] - contents[b]);

	let remaining = room;
	let unserved = contents.length;
	for (const index of order)
	{
		const share = Math.min(contents[index], Math.max(remaining / unserved, slice));
		shares[index] = share;
		remaining = Math.max(0, remaining - share);
		unserved -= 1;
	}

	return shares;
}
