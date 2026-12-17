/**
 * Composition and order are independent: whoever changes the set of visible resources says
 * nothing about their order, so a resource that already has a place keeps it and a resource
 * without one goes to the tail.
 *
 * The callers hand over lists in an order of their own - the resource selector, for one,
 * reports the dialog's selection, which is sorted by identifier.
 */
export const keepPersonalOrder = (ids: number[], order: number[]): number[] => {
	const visible = new Set(ids);
	const placed = order.filter((id: number) => visible.has(id));
	const placedIds = new Set(placed);

	return [...placed, ...ids.filter((id: number) => !placedIds.has(id))];
};
