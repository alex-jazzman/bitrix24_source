import { CheckboxSize } from 'ui.system.checkbox';
import { Checkbox as UiCheckbox } from 'ui.system.checkbox.vue';
import { LabelSize } from 'ui.system.label';
import { Label } from 'ui.system.label.vue';
import { TextSm, TextXs } from 'ui.system.typography.vue';

import { VersionAuthorComponent } from './version-author';

import './version-row.css';

// Gives the explanation of every row an id of its own: the button that opens it points at it.
let instanceCounter = 0;

// The author stack inside the card has controls of its own; their clicks bubble up to the card.
const AUTHOR_STACK_SELECTOR = '.note-avatar-stack';

/**
 * One milestone of the history: a node on the timeline and a card next to it. The first line of the
 * card carries the time, the mark of the latest version on the freshest row, the optional state label
 * and the author; the second line names what happened - for a restore, that is the version its
 * content came from.
 *
 * The explanation of an unavailable snapshot is a sibling of the row, not part of the card - it is
 * aligned under the card, so the component renders two nodes rather than wrapping them into a
 * container that would have no other job. It appears only when the row is pressed: a list where
 * every dead version explains itself unprompted reads as a list of errors.
 *
 * The card itself is not a control: the clickable avatars live in it, and a control may not hold
 * another. A mouse click anywhere on the card but the authors still opens the version; the keyboard and the screen
 * reader get a real button around the time and the label, which the avatars stay outside of. A
 * version that cannot be opened gets a button of its own that shows the explanation, and a static
 * milestone has no button at all.
 *
 * Inside an opened run the row loses its node on the rail and keeps the column with a spacer - the
 * stretch is marked by the run's own node above.
 */
export const VersionRowComponent = {
	name: 'NoteDocumentHistoryVersionRow',
	inheritAttrs: false,
	components: {
		VersionAuthorComponent,
		UiCheckbox,
		Label,
		TextSm,
		TextXs,
	},
	props: {
		// One milestone as the view model builds it: see buildMilestone() in feed-view-model.js.
		item: {
			type: Object,
			required: true,
		},
		// What the test ids of the row end with: the key of its event, so a row keeps them wherever it
		// moves in the list.
		testKey: {
			type: String,
			required: true,
		},
		// The version this row stands for is the one on screen: open in the preview, or the current one
		// when nothing is open.
		active: {
			type: Boolean,
			default: false,
		},
		// The version is open because the reader opened it - not merely marked as the one the live
		// document stands on. Only this is a pressed button.
		previewed: {
			type: Boolean,
			default: false,
		},
		// A milestone drawn inside an opened run: the run above already carries the node of the
		// whole stretch, so this row gives its own up and holds the column with a spacer.
		inRun: {
			type: Boolean,
			default: false,
		},
		// This row stands for a version that can go into a comparison.
		pickable: {
			type: Boolean,
			default: false,
		},
		// It is one of the two versions currently chosen.
		picked: {
			type: Boolean,
			default: false,
		},
		// The pair is already full and this row is not in it: to take it, one of the two has to be
		// released first.
		pickBlocked: {
			type: Boolean,
			default: false,
		},
		// Somewhere in the list a version is already chosen. While that lasts every checkbox stays
		// visible, so the reader sees both what is taken and what is out of reach.
		selecting: {
			type: Boolean,
			default: false,
		},
		messages: {
			/** @type HistoryMessages */
			type: Object,
			required: true,
		},
	},
	emits: ['select', 'avatar-click', 'pick'],
	data(): Object
	{
		return {
			// Why the version cannot be opened is an answer to a question, so it waits until the
			// question is asked - a click on the row.
			noticeOpen: false,
			noticeId: `note-version-row-notice-${++instanceCounter}`,
		};
	},
	setup(): Object
	{
		return { LabelSize, CheckboxSize };
	},
	computed: {
		latestText(): string
		{
			return this.item.isNewest ? String(this.item.latestText || '') : '';
		},
		// The event alone does not tell two rows apart - a list holds many edits of the text - so the
		// name carries the time the row shows. The mark of the latest version and a state label are
		// visible on the button too, so they are part of the name as well.
		ariaLabel(): string
		{
			const label = String(this.item.label?.text || '');

			return String(this.ariaPhrase(label !== '') || '')
				.replace('#TITLE#', String(this.item.title || ''))
				.replace('#TIME#', String(this.item.timeText || ''))
				.replace('#LATEST#', this.latestText)
				.replace('#LABEL#', label)
			;
		},
		pickDescribedBy(): string
		{
			return [
				`${this.noticeId}-time`,
				this.latestText === '' ? null : `${this.noticeId}-latest`,
				`${this.noticeId}-kind`,
			].filter(Boolean).join(' ');
		},
	},
	methods: {
		ariaPhrase(labeled: boolean): ?string
		{
			if (this.latestText === '')
			{
				return labeled ? this.messages.historyTilePreviewAriaLabeled : this.messages.historyTilePreviewAria;
			}

			return labeled
				? this.messages.historyTilePreviewLatestAriaLabeled
				: this.messages.historyTilePreviewLatestAria
			;
		},
		handleClick(event: MouseEvent): void
		{
			// A press of "+N" or of a co-author in its menu is an answer of the stack, not a choice
			// of the version.
			if (event?.target?.closest?.(AUTHOR_STACK_SELECTOR))
			{
				return;
			}

			if (this.item.restorable)
			{
				this.$emit('select', this.item);

				return;
			}

			if (this.item.unavailable)
			{
				this.noticeOpen = !this.noticeOpen;
			}
		},
	},
	// language=Vue
	template: `
		<div
			class="note-version-row"
			:class="{
				'--restorable': item.restorable,
				'--active': active,
				'--current': item.isNewest,
				'--picked': picked,
				'--selecting': selecting,
			}"
			:data-testid="'kb-change-history-web-version-row-' + testKey"
		>
			<span
				v-if="inRun"
				class="note-version-row__spacer"
				:data-testid="'kb-change-history-web-timeline-spacer-' + testKey"
			></span>
			<span
				v-else
				class="note-version-row__node"
				:data-testid="'kb-change-history-web-timeline-node-' + testKey"
			></span>
			<!-- The buttons inside carry no handler of their own: their activation bubbles up here, so
			     a click on the card and a press of the button are one path. -->
			<div
				class="note-version-row__card"
				:data-testid="'kb-change-history-web-version-card-' + testKey"
				@click="handleClick"
			>
				<div class="note-version-row__head" :data-testid="'kb-change-history-web-version-head-' + testKey">
					<!-- The checkbox is not a second way into the version: a click on it must not open
					     the preview the card itself opens. -->
					<span v-if="pickable" class="note-version-row__pick" @click.stop>
						<!-- Every row has the same checkbox; the time and the event of the row tell them
						     apart. -->
						<UiCheckbox
							:model-value="picked"
							:disabled="pickBlocked"
							:size="CheckboxSize.Sm"
							:aria-label="messages.historyPickVersion"
							:aria-describedby="pickDescribedBy"
							:data-testid="'kb-change-history-web-version-pick-' + testKey"
							@update:model-value="$emit('pick', item)"
						/>
					</span>
					<component
						:is="item.restorable || item.unavailable ? 'button' : 'div'"
						:type="item.restorable || item.unavailable ? 'button' : null"
						class="note-version-row__stamp"
						:class="{ 'note-version-row__action': item.restorable }"
						:data-testid="'kb-change-history-web-version-action-' + testKey"
						:aria-label="item.restorable ? ariaLabel : null"
						:aria-pressed="item.restorable ? (previewed ? 'true' : 'false') : null"
						:aria-expanded="item.unavailable && !item.restorable ? (noticeOpen ? 'true' : 'false') : null"
						:aria-controls="item.unavailable && !item.restorable ? noticeId : null"
						:data-version-id="item.restorable ? item.versionId : null"
						:data-row-key="item.restorable ? item.key : null"
					>
						<TextSm
							:id="noticeId + '-time'"
							class="note-version-row__time"
							:data-testid="'kb-change-history-web-version-time-' + testKey"
						>{{ item.timeText }}</TextSm>
						<!-- A space as text: the flex row draws nothing of it, but the visible text of the
						     button reads "12:10 Created" and not "12:10Created", as its name does. -->
						<template v-if="latestText">{{ ' ' }}</template>
						<TextSm
							v-if="latestText"
							:id="noticeId + '-latest'"
							class="note-version-row__latest"
							:data-testid="'kb-change-history-web-version-latest-' + testKey"
						>{{ latestText }}</TextSm>
						<template v-if="item.label">{{ ' ' }}</template>
						<Label
							v-if="item.label"
							:value="item.label.text"
							:style="item.label.style"
							:size="LabelSize.XS"
							:data-testid="'kb-change-history-web-version-label-' + testKey"
						/>
					</component>
					<VersionAuthorComponent
						:authors="item.authors || []"
						:label="item.authorsLabel || ''"
						:title="item.authorsTitle || ''"
						:test-key="testKey"
						testid-prefix="version"
						:clickable="true"
						:menu-aria-label="messages.historyCoAuthorsTitle"
						@avatar-click="$emit('avatar-click', $event)"
					/>
				</div>
				<TextXs
					:id="noticeId + '-kind'"
					class="note-version-row__kind"
					:data-testid="'kb-change-history-web-version-kind-' + testKey"
				>{{ item.title }}</TextXs>
			</div>
		</div>
		<div
			v-if="item.unavailable && noticeOpen"
			:id="noticeId"
			class="note-version-row__unavailable"
			:data-testid="'kb-change-history-web-version-unavailable-notice-' + testKey"
		>
			<TextXs
				:data-testid="'kb-change-history-web-version-unavailable-text-' + testKey"
			>{{ messages.historyUnavailableNote }}</TextXs>
		</div>
	`,
};
