// a container stores the value it is given rounded, so only a wider gap means it could not take it
const scrollMismatchTolerance = 1;

export function scrollFellShort(actual: number, wanted: number): boolean
{
	return Math.abs(actual - wanted) > scrollMismatchTolerance;
}
