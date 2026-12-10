import { BCircle, BLine } from 'ui.system.skeleton.vue';
import { defineComponent } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { PickerLayout } from '../picker-layout/picker-layout';

import './loading-skeleton.css';

type NavRow = {
	index: number,
	width: number,
};

type NavGroup = {
	index: number,
	titleWidth: number,
	rows: NavRow[],
};

type TreeRow = {
	index: number,
	indent: number,
	width: number,
};

// Line widths come from the loading mockup, where they are percentages of the row.
// Resolved once against the design-width popup (210px nav column, 980px frame) so
// the DS skeleton, which sizes in pixels, keeps the proportions of the mockup.
const NAV_LEAD_WIDTH = 77;
const NAV_GROUPS: NavGroup[] = [
	{
		index: 0,
		titleWidth: 75,
		rows: [
			{ index: 1, width: 97 },
			{ index: 2, width: 66 },
			{ index: 3, width: 86 },
		],
	},
	{
		index: 1,
		titleWidth: 99,
		rows: [
			{ index: 4, width: 72 },
			{ index: 5, width: 102 },
			{ index: 6, width: 55 },
			{ index: 7, width: 91 },
		],
	},
];

const TREE_ROWS: TreeRow[] = [
	{ index: 0, indent: 8, width: 256 },
	{ index: 1, indent: 28, width: 340 },
	{ index: 2, indent: 28, width: 222 },
	{ index: 3, indent: 48, width: 279 },
	{ index: 4, indent: 28, width: 392 },
	{ index: 5, indent: 8, width: 202 },
	{ index: 6, indent: 28, width: 314 },
	{ index: 7, indent: 28, width: 262 },
];

const AVATAR_SIZE = 24;
const LINE_HEIGHT = 12;
const GROUP_TITLE_HEIGHT = 10;
const PILL_RADIUS = 20;
const FOLDER_ICON_SIZE = 20;
const FOLDER_ICON_RADIUS = 4;
const BUTTON_RADIUS = 8;
const PATH_WIDTH = 120;
const CREATE_FOLDER_WIDTH = 168;
const CREATE_FOLDER_HEIGHT = 34;
const SUBMIT_WIDTH = 152;
const FOOTER_BUTTON_HEIGHT = 38;

// Shown until the destination structure arrives. The drawn regions are hidden from screen
// readers: a slow load is said once by the announcer of the tree, not by busy live regions.
// The row of actions stays exposed, since it holds the real cancel.
const CANCEL_DATASET = Object.freeze({ testid: 'disk-move-copy-cancel-btn' });

export const LoadingSkeleton = defineComponent({
	name: 'DiskDestinationPickerLoadingSkeleton',
	components: {
		BCircle,
		BLine,
		PickerLayout,
		UiButton,
	},
	// The way out of the popup while the list of disks is on its way: the row of actions is
	// drawn but not yet real, and without this the window had no control that closes it -
	// the cross is gone, a click outside does not close, and Escape is no help on a phone.
	emits: ['cancel'],
	setup(): Object
	{
		return {
			AirButtonStyle,
			ButtonSize,
			CANCEL_DATASET,
			NAV_LEAD_WIDTH,
			NAV_GROUPS,
			TREE_ROWS,
			AVATAR_SIZE,
			LINE_HEIGHT,
			GROUP_TITLE_HEIGHT,
			PILL_RADIUS,
			FOLDER_ICON_SIZE,
			FOLDER_ICON_RADIUS,
			BUTTON_RADIUS,
			PATH_WIDTH,
			CREATE_FOLDER_WIDTH,
			CREATE_FOLDER_HEIGHT,
			SUBMIT_WIDTH,
			FOOTER_BUTTON_HEIGHT,
		};
	},
	template: `
		<PickerLayout tree-out-of-tab-order>
			<template #sidebar>
				<div
					class="disk-destination-picker-skeleton__nav"
					data-testid="disk-move-copy-nav-loading-list"
					aria-hidden="true"
				>
					<div
						class="disk-destination-picker-skeleton__nav-row --lead"
						data-testid="disk-move-copy-nav-loading-row-0"
					>
						<BCircle data-testid="disk-move-copy-nav-loading-avatar-0" :size="AVATAR_SIZE"/>
						<BLine
							data-testid="disk-move-copy-nav-loading-line-0"
							:width="NAV_LEAD_WIDTH"
							:height="LINE_HEIGHT"
							:radius="PILL_RADIUS"
						/>
					</div>
					<div
						v-for="group in NAV_GROUPS"
						:key="group.index"
						class="disk-destination-picker-skeleton__nav-group"
						:data-testid="'disk-move-copy-nav-loading-group-' + group.index"
					>
						<div
							class="disk-destination-picker-skeleton__nav-group-title"
							:data-testid="'disk-move-copy-nav-loading-group-title-' + group.index"
						>
							<BLine
								:data-testid="'disk-move-copy-nav-loading-group-line-' + group.index"
								:width="group.titleWidth"
								:height="GROUP_TITLE_HEIGHT"
								:radius="PILL_RADIUS"
							/>
						</div>
						<div
							v-for="row in group.rows"
							:key="row.index"
							class="disk-destination-picker-skeleton__nav-row"
							:data-testid="'disk-move-copy-nav-loading-row-' + row.index"
						>
							<BCircle
								:data-testid="'disk-move-copy-nav-loading-avatar-' + row.index"
								:size="AVATAR_SIZE"
							/>
							<BLine
								:data-testid="'disk-move-copy-nav-loading-line-' + row.index"
								:width="row.width"
								:height="LINE_HEIGHT"
								:radius="PILL_RADIUS"
							/>
						</div>
					</div>
				</div>
			</template>

			<template #breadcrumbs>
				<BLine
					data-testid="disk-move-copy-path-loading-line"
					:width="PATH_WIDTH"
					:height="LINE_HEIGHT"
					:radius="PILL_RADIUS"
				/>
			</template>

			<template #breadcrumbsActions>
				<BLine
					data-testid="disk-move-copy-create-folder-loading-btn"
					:width="CREATE_FOLDER_WIDTH"
					:height="CREATE_FOLDER_HEIGHT"
					:radius="BUTTON_RADIUS"
				/>
			</template>

			<template #tree>
				<div
					class="disk-destination-picker-skeleton__tree"
					data-testid="disk-move-copy-tree-loading-list"
					aria-hidden="true"
				>
					<div
						v-for="row in TREE_ROWS"
						:key="row.index"
						class="disk-destination-picker-skeleton__tree-row"
						:style="{ paddingLeft: row.indent + 'px' }"
						:data-testid="'disk-move-copy-tree-loading-row-' + row.index"
					>
						<div
							class="disk-destination-picker-skeleton__tree-toggle"
							:data-testid="'disk-move-copy-tree-loading-toggle-' + row.index"
						></div>
						<BLine
							:data-testid="'disk-move-copy-tree-loading-icon-' + row.index"
							:width="FOLDER_ICON_SIZE"
							:height="FOLDER_ICON_SIZE"
							:radius="FOLDER_ICON_RADIUS"
						/>
						<BLine
							:data-testid="'disk-move-copy-tree-loading-line-' + row.index"
							:width="row.width"
							:height="LINE_HEIGHT"
							:radius="PILL_RADIUS"
						/>
					</div>
				</div>
			</template>

			<template #footer>
				<div
					class="disk-destination-picker-skeleton__actions"
					data-testid="disk-move-copy-actions-loading-list"
				>
					<UiButton
						:dataset="CANCEL_DATASET"
						:text="loc('DISK_DESTINATION_PICKER_CANCEL')"
						:style="AirButtonStyle.PLAIN"
						:size="ButtonSize.LARGE"
						@click="$emit('cancel')"
					/>
					<BLine
						data-testid="disk-move-copy-submit-loading-btn"
						aria-hidden="true"
						:width="SUBMIT_WIDTH"
						:height="FOOTER_BUTTON_HEIGHT"
						:radius="BUTTON_RADIUS"
					/>
				</div>
			</template>
		</PickerLayout>
	`,
});
