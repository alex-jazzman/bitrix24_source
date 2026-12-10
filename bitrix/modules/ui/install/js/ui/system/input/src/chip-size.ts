import { ChipSize } from 'ui.system.chip';

import { InputSize } from './const';

const CHIP_SIZES: Map<string, string> = new Map([
	[InputSize.Lg, ChipSize.Md],
	[InputSize.Md, ChipSize.Md],
	[InputSize.Sm, ChipSize.Xs],
]);

// The size of the chips inside a field of the given size; an unknown size gets the chips of a large field.
export function getChipSize(size: string): string
{
	return CHIP_SIZES.get(size) ?? ChipSize.Md;
}
