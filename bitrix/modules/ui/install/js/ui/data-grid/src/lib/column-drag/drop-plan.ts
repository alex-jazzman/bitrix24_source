/** A column of the part being dragged as it stood when the drag began: its edges on the screen, px. */
export type ColumnSlot = {
	id: string,
	left: number,
	width: number,
};

export type DropPlan = {
	/** The index in the part of the place the taken column lands in. */
	targetIndex: number,
	/** How far each column of the part goes sideways, px: the taken one to its place, the passed ones aside. */
	shifts: number[],
};

/** Keeps the taken column between the first and the last place of its part, however far the pointer goes. */
export function clampDragOffset(slots: ColumnSlot[], index: number, offset: number): number
{
	const taken = slots[index];
	const first = Math.min(...slots.map((slot: ColumnSlot): number => slot.left));
	const last = Math.max(...slots.map((slot: ColumnSlot): number => slot.left + slot.width));

	return Math.min(Math.max(offset, first - taken.left), last - taken.left - taken.width);
}

/**
 * Where the taken column lands when moved by `offset` px, and how the others make way for it. It passes another
 * column once its leading edge passes the middle of that one, so it takes the place nearest to it and reaches
 * the last place even past a narrower column. The slots go in the order of the part, which a right-to-left table
 * lays out from right to left; the edges and the shifts are those of the screen.
 */
export function getDropPlan(slots: ColumnSlot[], index: number, offset: number, isRtl: boolean): DropPlan
{
	const taken = slots[index];
	const start = taken.left + offset;
	const end = start + taken.width;
	// The columns passed on the screen: to the right counted up, to the left counted down.
	let passed = 0;
	slots.forEach((slot: ColumnSlot, slotIndex: number): void => {
		const middle = slot.left + slot.width / 2;
		if (slotIndex !== index && slot.left > taken.left && middle < end)
		{
			passed += 1;
		}
		else if (slotIndex !== index && slot.left < taken.left && middle > start)
		{
			passed -= 1;
		}
	});
	const targetIndex = index + (isRtl ? -passed : passed);

	// The passed columns step back by the width of the taken one, towards the place it left.
	const aside = (isRtl === index < targetIndex) ? taken.width : -taken.width;
	const shifts = slots.map((slot: ColumnSlot, slotIndex: number): number => {
		const isPassed = (slotIndex > index && slotIndex <= targetIndex) || (slotIndex < index && slotIndex >= targetIndex);

		return isPassed ? aside : 0;
	});

	// The taken column stands where the passed ones were: at the far edge of them on the side it goes to.
	const target = slots[targetIndex];
	if (target.left > taken.left)
	{
		shifts[index] = target.left + target.width - taken.left - taken.width;
	}
	else if (target.left < taken.left)
	{
		shifts[index] = target.left - taken.left;
	}

	return { targetIndex, shifts };
}
