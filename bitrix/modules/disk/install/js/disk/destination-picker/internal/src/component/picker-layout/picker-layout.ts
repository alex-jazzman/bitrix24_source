import { defineComponent } from 'ui.vue3';

import './picker-layout.css';

// The popup frame: a destination column down the left side, the path to the chosen folder
// across the top, and a plate under it holding the name of what is being moved, the folder
// tree, the message card and the footer. Everything inside the frame arrives through slots;
// the frame itself owns nothing.
//
// There is no close control of its own: the popup of the facade closes on Escape and on a
// click outside it, and the footer carries the cancel button.
//
// Token contexts follow the surfaces. The popup around this frame is mounted in the edge
// context, where its glass is coloured, and the frame keeps that context for what stands
// on the glass itself - the destination column and the header. Only the plate steps into
// the content context, where its text reads dark on a light surface.
//
// The row on the glass holds `breadcrumbs` and, at its right end, `breadcrumbsActions` -
// the controls that act on the folder the path points at. The first row of the plate holds
// `header` for what the popup is about and `headerActions` for the controls beside it.

export const PickerLayout = defineComponent({
	name: 'DiskDestinationPickerLayout',
	props: {
		// On a narrow window the destination column stands as a rail; while its search is
		// open it asks for its full width back, and the frame is what owns that width.
		navExpanded: {
			type: Boolean,
			default: false,
		},
		// The id of the column, for the control of a phone that opens it to point at.
		navId: {
			type: String,
			default: undefined,
		},
		// While the tree is a drawing, the scroll area holds nothing to focus, and Chromium
		// would make the scroller itself a Tab stop; the host asks to keep it out of the order.
		treeOutOfTabOrder: {
			type: Boolean,
			default: false,
		},
	},
	template: `
		<div
			class="disk-destination-picker-layout --ui-context-edge-dark"
			:class="{ '--nav-expanded': navExpanded }"
			data-testid="disk-move-copy-picker-dialog"
		>
			<div
				:id="navId"
				class="disk-destination-picker-layout__nav"
				data-testid="disk-move-copy-nav-panel"
			>
				<slot name="sidebar"/>
			</div>
			<div
				v-if="$slots.breadcrumbs"
				class="disk-destination-picker-layout__header"
				data-testid="disk-move-copy-picker-header-target"
			>
				<div class="disk-destination-picker-layout__header-body">
					<slot name="breadcrumbs"/>
				</div>
				<div
					v-if="$slots.breadcrumbsActions"
					class="disk-destination-picker-layout__header-actions"
				>
					<slot name="breadcrumbsActions"/>
				</div>
			</div>
			<div class="disk-destination-picker-layout__content --ui-context-content-light" data-testid="disk-move-copy-picker-content">
				<div class="disk-destination-picker-layout__object" data-testid="disk-move-copy-picker-header">
					<div class="disk-destination-picker-layout__object-body">
						<slot name="header"/>
					</div>
					<div
						v-if="$slots.headerActions"
						class="disk-destination-picker-layout__object-actions"
					>
						<slot name="headerActions"/>
					</div>
				</div>
				<div
					class="disk-destination-picker-layout__tree"
					data-testid="disk-move-copy-tree-scroll-area"
					data-scroll-container
					:tabindex="treeOutOfTabOrder ? '-1' : null"
				>
					<slot name="tree"/>
				</div>
				<div
					v-if="$slots.alert"
					class="disk-destination-picker-layout__alert"
					data-testid="disk-move-copy-alert-area"
				>
					<slot name="alert"/>
				</div>
				<div class="disk-destination-picker-layout__footer" data-testid="disk-move-copy-picker-footer">
					<slot name="footer"/>
				</div>
			</div>
		</div>
	`,
});
