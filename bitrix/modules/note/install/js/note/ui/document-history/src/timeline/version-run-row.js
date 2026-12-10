import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { TextSm } from 'ui.system.typography.vue';

import { VersionAuthorComponent } from './version-author';

import './version-run-row.css';

const CHEVRON_SIZE = 12;

// Gives the caption and the author of every run ids of their own: the node that opens the run is
// named by them.
let instanceCounter = 0;

/**
 * A stretch of adjacent versions of one author, folded into a single row: a node with a chevron on
 * the timeline and a card naming how many versions are inside and when they were made, with the
 * author in the same column every row of the list draws. Opening it draws
 * the versions themselves right below, so a run is a way of shortening the list, not of hiding it.
 *
 * The run itself stands for no version — it cannot be opened and carries no selection.
 */
export const VersionRunRowComponent = {
	name: 'NoteDocumentHistoryVersionRunRow',
	inheritAttrs: false,
	components: {
		BIcon,
		TextSm,
		VersionAuthorComponent,
	},
	props: {
		// One run row as the view model builds it: see buildRun() in feed-view-model.js.
		row: {
			type: Object,
			required: true,
		},
		// What the test ids of the row end with: the key of its oldest version, so a row keeps them wherever it
		// moves in the list.
		testKey: {
			type: String,
			required: true,
		},
		messages: {
			/** @type HistoryMessages */
			type: Object,
			required: true,
		},
	},
	emits: ['toggle'],
	data(): Object
	{
		const id = ++instanceCounter;

		return {
			// The node is named by the run's own caption and its author, so a screen reader hears which
			// run it opens; whether it is open is told by aria-expanded alone.
			titleId: `note-version-run-title-${id}`,
			authorNameId: `note-version-run-author-${id}`,
		};
	},
	setup(): Object
	{
		return { CHEVRON_SIZE };
	},
	computed: {
		chevronName(): string
		{
			return this.row.expanded ? Outline.CHEVRON_DOWN_L : Outline.CHEVRON_RIGHT_L;
		},
		toggleLabel(): string
		{
			return this.row.expanded ? this.messages.historyRunCollapse : this.messages.historyRunExpand;
		},
		labelledBy(): string
		{
			return this.row.authorsLabel ? `${this.titleId} ${this.authorNameId}` : this.titleId;
		},
	},
	// language=Vue
	template: `
		<div
			class="note-version-run"
			:class="{ '--expanded': row.expanded }"
			:data-testid="'kb-change-history-web-version-run-' + testKey"
		>
			<!-- The node is the control itself: a run has no other action, and the 20px circle with a
			     chevron is what is clickable. -->
			<button
				type="button"
				class="note-version-run__node"
				:data-testid="'kb-change-history-web-run-node-' + testKey"
				:aria-expanded="row.expanded ? 'true' : 'false'"
				:aria-labelledby="labelledBy"
				:title="toggleLabel"
				@click="$emit('toggle')"
			>
				<span
					class="note-version-run__chevron"
					:data-testid="'kb-change-history-web-run-chevron-' + testKey"
				>
					<BIcon
						:name="chevronName"
						:size="CHEVRON_SIZE"
						:data-testid="'kb-change-history-web-run-chevron-glyph-' + testKey"
						aria-hidden="true"
					/>
				</span>
			</button>
			<!-- The card widens the hit area of the same action; it is not a second tab stop, so the
			     keyboard still has exactly one way in. The avatar of the run is no control either: a
			     press on it folds or unfolds the run like any other press on the card. -->
			<div
				class="note-version-run__card"
				:data-testid="'kb-change-history-web-run-card-' + testKey"
				@click="$emit('toggle')"
			>
				<TextSm
					:id="titleId"
					class="note-version-run__title"
					:data-testid="'kb-change-history-web-run-title-' + testKey"
				>{{ row.title }}</TextSm>
				<VersionAuthorComponent
					:authors="row.authors || []"
					:label="row.authorsLabel || ''"
					:title="row.authorsTitle || ''"
					:test-key="testKey"
					testid-prefix="run"
					:clickable="false"
					:name-id="authorNameId"
				/>
			</div>
		</div>
	`,
};
