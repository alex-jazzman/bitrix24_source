// The vertical places of the panel by slot number: the top of a slot, its middle, the height of its item.
export type SlotGeometry = {
	tops: number[],
	middles: number[],
	heights: number[],
};

// The pointer in window coordinates, the ones the library reports it in.
export type Point = {
	x: number,
	y: number,
};

// The box of the list in the same window coordinates.
export type ListRect = {
	top: number,
	bottom: number,
	left: number,
	right: number,
};

// One rect per item: the top is primary, the middle follows from it.
export const readSlotGeometry = (items: HTMLElement[]): SlotGeometry => {
	const tops = [];
	const middles = [];
	const heights = [];

	items.forEach((item: HTMLElement) => {
		const { top, height } = item.getBoundingClientRect();

		tops.push(top);
		middles.push(top + (height / 2));
		heights.push(height);
	});

	return { tops, middles, heights };
};

// The top of the dragged item where the pointer holds it; the grab offset is where inside the item the
// press landed. Thresholds run off the item and not off the pointer, which the grab would otherwise skew.
// The slots were measured once, in the window as it stood at the press, and scrolling the list moves all
// of them by the same distance - so adding that distance back brings the item into the system the slots
// are kept in, and no rect has to be read a second time.
export const getDraggedTop = (pointerY: number, grabOffsetY: number, scrolledDistance: number): number => {
	return pointerY - grabOffsetY + scrolledDistance;
};

export const getDraggedMiddle = (draggedTop: number, itemHeight: number): number => {
	return draggedTop + (itemHeight / 2);
};

// Both axes of the box, edges included. Off beside the strip, or up over the header and down onto the
// footer that stand above and below it, the hand holds the folder over none of the list: there is no
// place of the panel under it to land the folder in, and nothing for the list to scroll it to. Both
// halves of the gesture ask this one question, so the reorder and the scroll keep to one border.
export const isInsideList = (pointer: Point, listRect: ListRect): boolean => {
	const { top, bottom, left, right } = listRect;

	return pointer.x >= left && pointer.x <= right && pointer.y >= top && pointer.y <= bottom;
};

// Walked from the slot the dragged item stands in. A slot is given up only once the dragged middle has
// passed the middle of that slot, so two items do not swap back and forth while the dragged item stands
// on the border between them. `while` and not `if`: a fast move passes several middles at once.
export const getLandingSlot = (draggedMiddle: number, slotMiddles: number[], fromSlot: number): number => {
	let landingSlot = fromSlot;

	while (landingSlot + 1 < slotMiddles.length && draggedMiddle > slotMiddles[landingSlot + 1])
	{
		landingSlot += 1;
	}

	while (landingSlot > 0 && draggedMiddle < slotMiddles[landingSlot - 1])
	{
		landingSlot -= 1;
	}

	return landingSlot;
};

export const moveToSlot = (folderIdsBySlot: number[], fromSlot: number, toSlot: number): number[] => {
	const reordered = [...folderIdsBySlot];
	const [moved] = reordered.splice(fromSlot, 1);
	reordered.splice(toSlot, 0, moved);

	return reordered;
};
