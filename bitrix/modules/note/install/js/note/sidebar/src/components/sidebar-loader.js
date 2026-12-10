import { Loader } from 'note.ui.loader';

// The step of a level is the token --ui-space-inline-xs (8px), the step of the chevrons in tree-node.js.
// It is kept here and not imported: tree-node.js imports this loader.
const INDENT_STEP = 8;

export const SidebarLoader = {
	name: 'SidebarLoader',
	components: {
		Loader,
	},
	props: {
		level: { type: Number, default: 0 },
		// A loader standing among the items of a tree is an item of it, at the level of the rows it waits for.
		treeLevel: { type: Number, default: null },
	},
	computed: {
		indentStyle(): Object
		{
			const normalized = Number.isFinite(Number(this.level)) ? Math.max(Number(this.level), 0) : 0;
			const padding = 16 + normalized * INDENT_STEP;

			return { paddingLeft: `${padding}px` };
		},
		treeItemAttrs(): Object
		{
			if (!Number.isFinite(this.treeLevel))
			{
				return {};
			}

			return { role: 'treeitem', 'aria-level': this.treeLevel };
		},
	},
	template: `
		<div class="sidebar-loader" :style="indentStyle" v-bind="treeItemAttrs">
			<Loader />
		</div>
	`,
};
