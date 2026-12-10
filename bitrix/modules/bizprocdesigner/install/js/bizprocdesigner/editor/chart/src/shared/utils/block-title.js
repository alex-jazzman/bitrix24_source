import { type Block } from '../types';

export function getBlockUserTitle(block: Block): ?string
{
	const activityTitle = block.activity?.Properties?.Title;
	const defaultNodeTitle = block.node?.title;

	return activityTitle === defaultNodeTitle ? null : activityTitle;
}
