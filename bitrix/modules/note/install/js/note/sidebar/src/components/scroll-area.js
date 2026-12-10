import { moveTreeFocus } from '../utils/tree-keyboard';

// No wrapper around the scrolling box: it would take the pointer that the scrollbar visibility depends on.
export const ScrollArea = {
	name: 'ScrollArea',
	inheritAttrs: false,
	props: {
		modifier: { type: String, default: '' },
		// The id of the header that names the section: given, the scrolling box is the tree of the section.
		treeLabelledBy: { type: String, default: '' },
	},
	computed: {
		areaClass(): Array<string>
		{
			return this.modifier === ''
				? ['tree-scroll']
				: ['tree-scroll', `tree-scroll--${this.modifier}`]
			;
		},
		treeAttrs(): Object
		{
			return this.treeLabelledBy === ''
				? {}
				: { role: 'tree', 'aria-labelledby': this.treeLabelledBy }
			;
		},
	},
	methods: {
		onTreeKeydown(event: KeyboardEvent): void
		{
			if (this.treeLabelledBy !== '' && moveTreeFocus(event.currentTarget, event))
			{
				event.preventDefault();
			}
		},
	},
	template: `
		<div :class="areaClass" v-bind="$attrs">
			<slot name="beside"></slot>
			<div class="tree-scroll__frame">
				<div class="tree-scroll__inner" v-bind="treeAttrs" @keydown="onTreeKeydown"><slot></slot></div>
			</div>
		</div>
	`,
};
