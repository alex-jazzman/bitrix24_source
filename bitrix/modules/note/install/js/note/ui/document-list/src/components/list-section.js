import { Loc } from 'main.core';
import { BIcon, Outline, Set } from 'ui.icon-set.api.vue';
import { CounterSize, CounterStyle } from 'ui.cnt';
import { Counter } from 'ui.vue3.components.counter';
import { findScrollRoot, ONE_SCREEN_AHEAD } from '../scroll-root';
import { TEMPLATES_SECTION } from '../dto/content-list';

// The counter draws "99+" itself once the value passes its own maxValue (99 by default), so an
// overflowing section is handed a number just above that instead of a threshold of our own.
const OVERFLOW_VALUE = 100;

/**
 * A section of a list - one knowledge base and the nodes lying in it.
 *
 * The strip collapses the list, and every part of it does that except the name: the name of a base that
 * has a page leads into it, because that page is where everything the base as a whole can be told or
 * asked - when it was deleted, how to bring it back - now lives. A base with no page of its own keeps
 * the name as plain text. The header is drawn even when the list holds a single base, so the markup
 * does not jump once a second one shows up.
 */
export const ListSection = {
	name: 'NoteListSection',
	components: {
		BIcon,
		Counter,
	},
	props: {
		title: {
			type: String,
			default: '',
		},
		// null is the technical section for documents whose knowledge base is gone.
		collectionId: {
			type: Number,
			default: null,
		},
		// collection | withoutCollection | templates: the templates name no base either, and the
		// list is called after them.
		kind: {
			type: String,
			default: 'collection',
		},
		count: {
			type: Number,
			default: 0,
		},
		countOverflow: {
			type: Boolean,
			default: false,
		},
		open: {
			type: Boolean,
			default: true,
		},
		// `base` - the knowledge-base glyph, `none` - no leading icon at all (the block of nested
		// documents inside a document is not a base). Any other value is read as an icon-set name.
		icon: {
			type: String,
			default: 'base',
		},
		// Emoji of the base, drawn in place of the book glyph. Null keeps the glyph.
		emoji: {
			type: String,
			default: null,
		},
		// State of the base itself - not of the documents lying in it: a live base someone
		// deleted a few documents from must not look like a deleted base, or the action of bringing
		// a base back turns up where nobody deleted one.
		state: {
			type: String,
			default: 'live',
		},
		// The header offers a checkbox: "everything in this section". What one tick stands for is
		// the host's answer, not this component's - the cards of a live base, or the base itself
		// where the base is what lies in the bin.
		selectable: {
			type: Boolean,
			default: false,
		},
		// `none`, `partial` or `all`. Partial is drawn as the dash of a half-picked group, so the
		// reader can tell "some of this" from "all of this" without counting.
		selectionState: {
			type: String,
			default: 'none',
			validator: (value: string): boolean =>
				value === 'none' || value === 'partial' || value === 'all',
		},
	},
	emits: ['toggle', 'visibility', 'select', 'open-collection'],
	computed: {
		isTemplatesSection(): boolean
		{
			return this.kind === TEMPLATES_SECTION;
		},
		isOrphanSection(): boolean
		{
			return this.collectionId === null && !this.isTemplatesSection;
		},
		sectionTitle(): string
		{
			if (this.isTemplatesSection)
			{
				return Loc.getMessage('NOTE_DOCUMENT_LIST_SECTION_TEMPLATES') || '';
			}

			// The server sends no title for the technical section: a base that is gone has no name.
			return this.isOrphanSection
				? (Loc.getMessage('NOTE_DOCUMENT_LIST_SECTION_ORPHAN') || '')
				: this.title;
		},
		// A base keeps the glyph of a knowledge base in any state: the archive and the recycle bin
		// say what happened to it in words, on the line under the header. A base that is gone keeps
		// no glyph at all - the technical section stands for no base.
		showBaseIcon(): boolean
		{
			return this.icon === 'base' && this.collectionId !== null;
		},
		showEmoji(): boolean
		{
			return this.showBaseIcon && Boolean(this.emoji);
		},
		glyphIcon(): string
		{
			return (this.icon === 'base' || this.icon === 'none') ? '' : this.icon;
		},
		counterValue(): number
		{
			return this.countOverflow ? Math.max(this.count, OVERFLOW_VALUE) : this.count;
		},
		counterStyle(): string
		{
			return CounterStyle.TINTED_NO_ACCENT;
		},
		counterSize(): string
		{
			return CounterSize.SMALL;
		},
		chevronIcon(): string
		{
			return Set.CHEVRON_RIGHT;
		},
		toggleTitle(): string
		{
			const code = this.open
				? 'NOTE_DOCUMENT_LIST_SECTION_COLLAPSE'
				: 'NOTE_DOCUMENT_LIST_SECTION_EXPAND';

			return Loc.getMessage(code) || '';
		},
		// The page lists one section per knowledge base, and a bare "Collapse" says nothing about
		// which one is about to collapse. The title stays short for the pointer; the name carries
		// the base.
		toggleLabel(): string
		{
			const code = this.open
				? 'NOTE_DOCUMENT_LIST_SECTION_COLLAPSE_ARIA'
				: 'NOTE_DOCUMENT_LIST_SECTION_EXPAND_ARIA';

			return Loc.getMessage(code, { '#TITLE#': this.sectionTitle }) || this.toggleTitle;
		},
		// The one thing the header does besides collapsing: it leads to the page of the base. A base in
		// the recycle bin is reached the same way - what may be done with it there is that page's answer.
		// An archived base has no page to lead to: /note/workspace/{id}/ sends the reader back to the
		// root for it, so the header offers no way in rather than a way into nothing.
		collectionUrl(): string
		{
			return (this.collectionId === null || this.state === 'archived')
				? ''
				: `/note/workspace/${this.collectionId}/`;
		},
		openTitle(): string
		{
			return Loc.getMessage('NOTE_DOCUMENT_LIST_SECTION_OPEN') || '';
		},
		openIcon(): string
		{
			return Outline.ARROW_TO_THE_RIGHT;
		},
		chevronClass(): Array<string>
		{
			return ['note-nesting-strip__chevron', this.open ? '--open' : ''];
		},
		isSectionSelected(): boolean
		{
			return this.selectionState === 'all';
		},
		isSectionPartial(): boolean
		{
			return this.selectionState === 'partial';
		},
		selectAriaLabel(): string
		{
			// Every section has this box, so the name of the section tells them apart.
			return Loc.getMessage('NOTE_DOCUMENT_LIST_SECTION_SELECT_ARIA', { '#TITLE#': this.sectionTitle })
				|| Loc.getMessage('NOTE_DOCUMENT_LIST_SECTION_SELECT')
				|| '';
		},
		// Identity for tests: a list holds several sections at once, so the knowledge base names them.
		// The technical section stands for no base and gets a name of its own.
		sectionKey(): string
		{
			if (this.isTemplatesSection)
			{
				return TEMPLATES_SECTION;
			}

			return this.isOrphanSection ? 'orphan' : String(this.collectionId);
		},
	},
	mounted()
	{
		this.setupVisibilityObserver();
	},
	beforeUnmount()
	{
		this.destroyVisibilityObserver();
	},
	methods: {
		// The address is real so the link can be copied or opened in a new tab, but a plain click
		// stays inside the application: a full page load here would throw away the list the reader
		// came from. Same handling as the card of a document.
		onOpenCollection(event: MouseEvent): void
		{
			event?.stopPropagation?.();
			if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
			{
				return;
			}

			event.preventDefault();
			this.$emit('open-collection', { collectionId: Number(this.collectionId) || 0 });
		},
		onToggle(): void
		{
			this.$emit('toggle');
		},
		// The tick says what the reader wants the section to become, not what it is: the host owns
		// the selection and decides what one section amounts to there.
		onSelect(): void
		{
			this.$emit('select', { selected: !this.isSectionSelected });
		},
		/**
		 * Says whether the section is being approached. Content of the sections past the first screen
		 * does not travel with the list, so it is asked for per act of reading rather than per
		 * knowledge base the reader happens to have. Approached and not looked at: the section is
		 * called on a screen early, so its cards have time to arrive before its place does. The
		 * observer stays alive on purpose: a section emptied by a re-read has to be filled again
		 * while it is still on screen.
		 */
		setupVisibilityObserver(): void
		{
			this.destroyVisibilityObserver();

			const root = this.$refs.root;
			if (!(root instanceof HTMLElement))
			{
				return;
			}

			this.visibilityObserver = new IntersectionObserver((entries) => {
				const entry = entries[entries.length - 1];
				if (entry)
				{
					this.$emit('visibility', entry.isIntersecting);
				}
			}, {
				root: findScrollRoot(root),
				rootMargin: ONE_SCREEN_AHEAD,
			});

			this.visibilityObserver.observe(root);
		},
		destroyVisibilityObserver(): void
		{
			this.visibilityObserver?.disconnect();
			this.visibilityObserver = null;
		},
	},
	// language=Vue
	template: `
		<section class="note-section" ref="root" :data-testid="'note-section-' + sectionKey">
			<div class="note-section__header">
				<div class="note-section__strip note-nesting-strip">
					<label
						v-if="selectable"
						class="ui-checkbox --size-md note-section__select"
						:class="{ '--checked': isSectionSelected }"
						@click.stop
					>
						<input
							type="checkbox"
							class="ui-checkbox__input"
							:checked="isSectionSelected"
							:indeterminate.prop="isSectionPartial"
							:aria-label="selectAriaLabel"
							:data-testid="'note-section-select-' + sectionKey"
							@change="onSelect"
						/>
						<span class="ui-checkbox__box" aria-hidden="true">
							<span v-if="isSectionSelected" class="ui-checkbox__icon">
								<span class="ui-icon-set --check-m"></span>
							</span>
							<span v-else-if="isSectionPartial" class="ui-checkbox__icon">
								<span class="ui-icon-set --minus-m"></span>
							</span>
						</span>
					</label>
					<button
						type="button"
						class="note-section__toggle note-nesting-strip__toggle"
						:aria-expanded="open ? 'true' : 'false'"
						:aria-label="toggleLabel"
						:title="toggleTitle"
						:data-testid="'note-section-toggle-' + sectionKey"
						@click="onToggle"
					>
						<span :class="chevronClass" aria-hidden="true">
							<BIcon :name="chevronIcon" :size="16" />
						</span>
						<span
							v-if="showEmoji"
							class="note-section__emoji"
							aria-hidden="true"
						>{{ emoji }}</span>
						<span
							v-else-if="showBaseIcon"
							class="note-section__icon"
							aria-hidden="true"
						></span>
						<span
							v-else-if="glyphIcon"
							class="note-section__glyph"
							aria-hidden="true"
						>
							<BIcon :name="glyphIcon" :size="16" />
						</span>
					</button>
					<a
						v-if="collectionUrl"
						class="note-section__title note-section__title--link note-nesting-strip__title"
						:href="collectionUrl"
						:data-testid="'note-section-title-' + sectionKey"
						@click="onOpenCollection"
					>{{ sectionTitle }}</a>
					<span
						v-else
						class="note-section__title note-nesting-strip__title"
						:data-testid="'note-section-title-' + sectionKey"
					>{{ sectionTitle }}</span>
					<span class="note-nesting-strip__counter">
						<Counter
							:value="counterValue"
							:style="counterStyle"
							:size="counterSize"
						/>
					</span>
					<span class="note-nesting-strip__filler" aria-hidden="true"></span>
					<a
						v-if="collectionUrl"
						class="note-section__open"
						:href="collectionUrl"
						:title="openTitle"
						:aria-label="openTitle"
						:data-testid="'note-section-open-' + sectionKey"
						@click="onOpenCollection"
					>
						<BIcon :name="openIcon" :size="16" />
					</a>
				</div>
			</div>
			<div v-show="open" class="note-section__body">
				<slot />
			</div>
		</section>
	`,
};
