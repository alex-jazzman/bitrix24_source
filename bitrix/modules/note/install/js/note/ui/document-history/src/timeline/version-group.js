import { Text2Xs } from 'ui.system.typography.vue';

import { isPickable, isPickBlocked, isPicked, PAIR_SIZE } from './version-selection';
import { VersionRowComponent } from './version-row';
import { VersionRunRowComponent } from './version-run-row';

/**
 * One day of the history: its heading and its rows. A day is a component of its own so that a change
 * of one day redraws that day alone: the view model hands an unchanged day back as the very same
 * object, and a fresh event, which lands in the day at the top, leaves the rest of the list as it is.
 */
export const VersionGroupComponent = {
	name: 'NoteDocumentHistoryVersionGroup',
	components: {
		Text2Xs,
		VersionRowComponent,
		VersionRunRowComponent,
	},
	props: {
		// One day as the view model builds it: see buildFeedGroups() in feed-view-model.js.
		group: {
			type: Object,
			required: true,
		},
		messages: {
			type: Object,
			required: true,
		},
		previewVersionId: {
			type: Number,
			default: 0,
		},
		previewRowKey: {
			type: String,
			default: '',
		},
		compareActive: {
			type: Boolean,
			default: false,
		},
		selectedVersions: {
			type: Array,
			default: () => [],
		},
	},
	emits: ['select', 'pick', 'avatar-click', 'toggle-run'],
	computed: {
		isSelecting(): boolean
		{
			return this.selectedVersions.length > 0;
		},
	},
	methods: {
		isRowPickable(row: Object): boolean
		{
			return isPickable(row);
		},
		isRowPicked(row: Object): boolean
		{
			return isPicked(this.selectedVersions, row);
		},
		isRowPickBlocked(row: Object): boolean
		{
			return isPickBlocked(this.selectedVersions, row);
		},
		// The row of the version the document is showing. With a preview open that is the previewed
		// version; with none, the document is showing its current state, so the freshest milestone is
		// marked — the reader always sees where they stand.
		//
		// A comparison is the exception: on screen are two chosen versions, and the current one is
		// not among them. Marking it there put a third row in the same chosen-looking state as the
		// pair, claiming the document stands on a version it does not. The pair carries its own mark.
		// A complete pair counts even before the caller has the comparison open, which is the gap
		// while it is being read; a single pick does not — until the pair is whole the document is
		// still showing its current state, and saying so is not noise.
		//
		// Rows no longer map one-to-one onto versions: a service milestone opens the state the
		// document stood on at its moment, which is the snapshot of some earlier change, so several
		// rows can name one and the same version. The caller hands the row back down alongside the
		// version, and the version alone decides only when the preview was not started from a row —
		// reopening the panel on an already previewed version, say.
		isActiveTile(item: Object): boolean
		{
			if (this.compareActive || this.selectedVersions.length >= PAIR_SIZE)
			{
				return false;
			}

			if (this.previewVersionId > 0)
			{
				if (this.previewRowKey !== '')
				{
					return item?.key === this.previewRowKey;
				}

				return Number(item?.versionId) === this.previewVersionId;
			}

			return item?.isNewest === true;
		},
	},
	// language=Vue
	template: `
		<div class="note-version-timeline__group">
			<div
				class="note-version-timeline__day"
				role="heading"
				aria-level="3"
				:data-testid="'kb-change-history-web-date-heading-' + group.testKey"
			>
				<Text2Xs
					class="note-version-timeline__day-text"
					transform="uppercase"
					:data-testid="'kb-change-history-web-date-heading-text-' + group.testKey"
				>{{ group.dateLabel }}</Text2Xs>
			</div>
			<div class="note-version-timeline__track" role="list">
				<!-- The wrapper is what the rail is drawn on: its position among the
				     siblings decides which piece of the line this row carries. -->
				<div
					v-for="row in group.rows"
					:key="row.key"
					class="note-version-timeline__item"
					role="listitem"
				>
					<VersionRunRowComponent
						v-if="row.kind === 'run'"
						:row="row"
						:test-key="row.testKey"
						:messages="messages"
						@toggle="$emit('toggle-run', row)"
					/>
					<VersionRowComponent
						v-else
						:item="row"
						:test-key="row.testKey"
						:in-run="row.inRun"
						:active="isActiveTile(row)"
						:previewed="previewVersionId > 0 && isActiveTile(row)"
						:pickable="isRowPickable(row)"
						:picked="isRowPicked(row)"
						:pick-blocked="isRowPickBlocked(row)"
						:selecting="isSelecting"
						:messages="messages"
						@select="$emit('select', $event)"
						@pick="$emit('pick', $event)"
						@avatar-click="$emit('avatar-click', $event)"
					/>
				</div>
			</div>
		</div>
	`,
};
