import { Text } from 'main.core';
import 'ui.a11y';
import { Hint } from 'ui.hint';
import { TextSm } from 'ui.system.typography.vue';

import { NoteAvatarStack } from 'note.ui.avatar-stack';

import './version-author.css';

/**
 * The author column of a history row: the avatars of everyone who made the version and, for a single
 * author, a label naming them. A joint version is told by its avatars alone, each naming its person
 * in a hint. A version, the current version and a folded run all draw it, so the column has one width
 * limit and cuts a long name the same way in every kind of row.
 */
export const VersionAuthorComponent = {
	name: 'NoteDocumentHistoryVersionAuthor',
	components: {
		NoteAvatarStack,
		TextSm,
	},
	// <visually-hidden> comes from ui.a11y as a custom element, so it is not looked up among components
	compilerOptions: {
		isCustomElement: (tag: string): boolean => tag === 'visually-hidden',
	},
	props: {
		authors: {
			type: Array,
			required: true,
		},
		label: {
			type: String,
			default: '',
		},
		// Every name in full: the label may be cut, and a joint version has none, so the hover hint and
		// a screen reader get this list instead.
		title: {
			type: String,
			default: '',
		},
		testKey: {
			type: String,
			required: true,
		},
		// 'version' or 'run': the test ids follow the row the column stands in.
		testidPrefix: {
			type: String,
			default: 'version',
		},
		clickable: {
			type: Boolean,
			default: false,
		},
		menuAriaLabel: {
			type: String,
			default: '',
		},
		nameId: {
			type: String,
			default: null,
		},
	},
	emits: ['avatar-click'],
	computed: {
		testid(): string
		{
			return `kb-change-history-web-${this.testidPrefix}`;
		},
		// ui.hint renders data-hint as HTML, as it does for the avatars: the names are user data.
		hint(): ?string
		{
			return this.title ? Text.encode(this.title) : null;
		},
		showsName(): boolean
		{
			return this.label !== '' && this.authors.length < 2;
		},
		// What a screen reader cannot take from the visible label: the names of a joint version, or
		// the full name behind a shortened one.
		hasHiddenNames(): boolean
		{
			return this.title !== '' && (!this.showsName || this.title !== this.label);
		},
	},
	mounted()
	{
		this.refreshHint();
	},
	updated()
	{
		this.refreshHint();
	},
	methods: {
		refreshHint(): void
		{
			if (this.$el instanceof HTMLElement)
			{
				Hint.init(this.$el);
			}
		},
	},
	// language=Vue
	template: `
		<div
			class="note-version-author"
			:data-testid="testid + '-author-' + testKey"
		>
			<NoteAvatarStack
				v-if="authors.length > 0"
				class="note-version-author__avatars"
				:data-testid="testid + '-avatar-' + testKey"
				:participants="authors"
				:avatars-clickable="clickable"
				:menu-aria-label="menuAriaLabel"
				@avatar-click="$emit('avatar-click', $event)"
			/>
			<!-- Keyed by the names: ui.hint binds a node once, so new names need a new node. -->
			<TextSm
				v-if="showsName"
				:id="nameId"
				:key="title"
				class="note-version-author__name"
				:data-hint="hint"
				data-hint-no-icon
				data-hint-html
				:aria-hidden="hasHiddenNames ? 'true' : null"
				:data-testid="testid + '-author-name-' + testKey"
			>{{ label }}</TextSm>
			<visually-hidden v-if="hasHiddenNames">{{ title }}</visually-hidden>
		</div>
	`,
};
