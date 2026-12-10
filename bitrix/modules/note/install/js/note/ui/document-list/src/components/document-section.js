import { Loc } from 'main.core';
import { BIcon, Set } from 'ui.icon-set.api.vue';
import { CounterSize, CounterStyle } from 'ui.cnt';
import { Counter } from 'ui.vue3.components.counter';

// Presentational only: owns the collapsed flag and nothing else. The label, the count, the content
// and the decision to render the section at all belong to the host.
//
// Opening and closing go through the same motion the levels inside the list use
// (see expand-transition.js), and for that reason: a section and the levels under it are the same
// seam to the reader, and the section used to open in one frame while its levels eased open.
//
// The header is the plaque of the design system - the same control the header of a section of a
// list is (see nesting-strip.css): a solid tint, the chevron on the left, the count as a badge and
// the whole width of the column as one click zone.
export const DocumentSection = {
	name: 'NoteDocumentSection',
	components: {
		BIcon,
		Counter,
	},
	props: {
		label: {
			type: String,
			default: '',
		},
		testId: {
			type: String,
			default: '',
		},
		// Heading level of the label. The outline belongs to the page and the two hosts sit at
		// different depths, so the level is theirs to name; 0 leaves the label a plain span.
		headingLevel: {
			type: Number,
			default: 0,
		},
		// Which state the section opens in. Expanded by default: a section on a page that is about
		// the list has nothing to hide. A host that puts a list under something else to read - the
		// nested documents under the text of a document - starts it closed and says how many lie
		// inside with `count`, so the reading is not pushed off the screen by a long branch.
		initialCollapsed: {
			type: Boolean,
			default: false,
		},
		// How many entries the section holds in full, not on the loaded page. Drawn beside the label
		// so a closed section still answers "how many"; 0 draws no counter at all.
		count: {
			type: Number,
			default: 0,
		},
		// Kept for host compatibility. A section may receive its content after the first click.
		loading: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['toggle'],
	data(): Object
	{
		return {
			collapsed: this.initialCollapsed,
		};
	},
	computed: {
		// One shape for both states: the chevron turns instead of being swapped for another glyph,
		// the way the header of a section of a list does it.
		chevronIcon(): string
		{
			return Set.CHEVRON_RIGHT;
		},
		chevronClass(): Array<string>
		{
			return ['note-nesting-strip__chevron', this.collapsed ? '' : '--open'];
		},
		showCount(): boolean
		{
			return this.count > 0;
		},
		// A badge of the design system and not a pale digit: how many documents lie inside has to
		// read while the section is closed. The tinted family is the one of the plaque around it.
		counterStyle(): string
		{
			return CounterStyle.TINTED_NO_ACCENT;
		},
		counterSize(): string
		{
			return CounterSize.SMALL;
		},
		// Derived from the host's id so an e2e locator for the section reads as its own family:
		// note-workspace-about-documents / note-workspace-about-documents-toggle.
		toggleTestId(): ?string
		{
			return this.testId ? `${this.testId}-toggle` : null;
		},
		labelTag(): string
		{
			const level = Math.trunc(this.headingLevel);

			return level >= 1 && level <= 6 ? `h${level}` : 'span';
		},
		// Names the action and stays the same in both states: the state is what aria-expanded
		// carries, and a name that flips with it would be announced twice.
		toggleLabel(): string
		{
			return Loc.getMessage('NOTE_DOCUMENT_LIST_SECTION_TOGGLE_ARIA') || '';
		},
		// The tooltip does name the state - it is read by a pointer that is about to click, not by
		// a screen reader that has aria-expanded anyway.
		toggleTitle(): string
		{
			const code = this.collapsed
				? 'NOTE_DOCUMENT_LIST_SECTION_EXPAND'
				: 'NOTE_DOCUMENT_LIST_SECTION_COLLAPSE';

			return Loc.getMessage(code) || '';
		},
	},
	methods: {
		toggle(): void
		{
			this.collapsed = !this.collapsed;
			this.$emit('toggle', this.collapsed);
		},
	},
	// language=Vue
	template: `
		<div class="note-document-section" :data-testid="testId || null">
			<div class="note-document-section__header note-nesting-strip" @click="toggle">
				<button
					class="note-document-section__toggle note-nesting-strip__toggle"
					type="button"
					:data-testid="toggleTestId"
					:aria-label="toggleLabel"
					:title="toggleTitle"
					:aria-expanded="!collapsed"
					@click.stop="toggle"
				>
					<span :class="chevronClass" aria-hidden="true">
						<BIcon :name="chevronIcon" :size="16" />
					</span>
				</button>
				<component
					:is="labelTag"
					class="note-document-section__label note-nesting-strip__title"
				>{{ label }}</component>
				<span
					v-if="showCount"
					class="note-document-section__count note-nesting-strip__counter"
				>
					<Counter
						:value="count"
						:style="counterStyle"
						:size="counterSize"
					/>
				</span>
				<span class="note-nesting-strip__filler" aria-hidden="true"></span>
			</div>
			<div v-if="!collapsed" class="note-document-section__body">
				<slot/>
			</div>
		</div>
	`,
};
