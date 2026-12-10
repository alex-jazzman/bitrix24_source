import './css/thread-skeleton.css';

// The rows repeat the layout of the feed of a thread: an avatar, the gap to the bubble and the share
// of the remaining width the bubble takes. `startsGroup` marks the first row of a group of one author -
// only there is the avatar visible, the rest keep its place empty, exactly as the feed does.
const ROWS = [
	{ width: 1, height: 44, startsGroup: true },
	{ width: 0.62, height: 30, startsGroup: false },
	{ width: 0.84, height: 58, startsGroup: true },
	{ width: 0.5, height: 30, startsGroup: true },
	{ width: 0.94, height: 44, startsGroup: false },
	{ width: 0.7, height: 30, startsGroup: false },
];

// @vue/component
export const ThreadSkeleton = {
	name: 'ThreadSkeleton',
	setup(): Object
	{
		return { rows: ROWS };
	},
	// The wait is shown by the feed itself: the placeholders stand where the replies will. It is a
	// picture of loading and no message, so a screen reader is not given it - the panel speaks instead.
	template: `
		<div class="bx-im-sidebar-thread-skeleton__container" aria-hidden="true">
			<div
				v-for="(row, index) in rows"
				:key="index"
				class="bx-im-sidebar-thread-skeleton__row"
				:style="{ '--im-sidebar-thread-skeleton__index': index }"
			>
				<div
					class="bx-im-sidebar-thread-skeleton__avatar"
					:class="{ '--hidden': !row.startsGroup }"
				></div>
				<div
					class="bx-im-sidebar-thread-skeleton__bubble"
					:style="{
						'--im-sidebar-thread-skeleton__width': row.width,
						height: row.height + 'px',
					}"
				></div>
			</div>
			<div class="bx-im-sidebar-thread-skeleton__gleam"></div>
		</div>
	`,
};
