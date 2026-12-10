/**
 * The output port a button branches by (MAP-01). The single place the rule lives: a button keeps its
 * slot for good, so the port keeps its identity through renaming and reordering.
 */
export function buttonPortId(slot: number): string
{
	return `o${slot}`;
}
