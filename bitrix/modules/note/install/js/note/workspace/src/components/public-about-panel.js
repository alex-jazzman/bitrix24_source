import { Loc, Type } from 'main.core';
import { DESCRIPTION_SOURCE, DocumentEditorComponent, normalizeHtmlViewerMaxSize } from 'note.editor';

/**
 * Is there anything to show in the content of a description.
 *
 * "Nothing to show" is not "no letters in it": a picture, a table or a date node is content a
 * visitor came for. Only what an untouched document is made of - empty paragraphs and nothing else -
 * counts as no description at all.
 */
export function isEmptyDocumentContent(content: mixed): boolean
{
	if (Type.isString(content))
	{
		return content.trim() === '';
	}

	if (!Type.isPlainObject(content))
	{
		return true;
	}

	const nodes = Array.isArray(content.content) ? content.content : [];

	return nodes.every((node) => (
		Type.isPlainObject(node)
		&& node.type === 'paragraph'
		&& !(Array.isArray(node.content) && node.content.length > 0)
	));
}

/**
 * The description of a knowledge base as a visitor gets it: the same engine the workspace draws a
 * document with, mounted read-only, so pictures, tables, dates and lists arrive by themselves
 * instead of being flattened into a line of text. There is no text digest to fall back to - a
 * description a visitor cannot be shown is an error on screen, not a quietly emptier page.
 *
 * Not AboutPanel's embedded surface: that one is driven by the id of the hidden main document, and
 * a visitor is deliberately never told it. The content therefore arrives as a value, the
 * editor is given no document id, and nothing here can write anything back - the toolbar and the
 * activity line are off, `editable` and `readOnly` say the same thing from both sides.
 */
export const PublicAboutPanel = {
	name: 'NoteWorkspacePublicAboutPanel',
	components: {
		DocumentEditorComponent,
	},
	props: {
		// Content of the public answer in the shape DocumentEditorComponent takes: the document as
		// JSON, or markdown as a string.
		content: { type: [Object, String], default: null },
		// The answer has arrived, whatever it said. Until then neither the description nor the
		// "no description" stub is the truth, so the surface stays blank.
		settled: { type: Boolean, default: false },
		// The answer never arrived, or arrived unusable. Named apart from an empty description on
		// purpose: a failure shown as "no description" is exactly how a filled description looked
		// absent for a month.
		failed: { type: Boolean, default: false },
		// The base of the addresses of this circuit - `/pub/note/{token}/` for a visitor. The editor
		// needs it for both forms of a move inside the text: the `href` an internal link is rewritten
		// to (a new tab, a middle click, "copy link address") and the address of a mention of an
		// available document. Without it the read-only surface hands a visitor addresses inside the
		// portal, which he cannot open.
		routerBase: { type: String, default: '/note/' },
	},
	// The largest HTML file the Disk viewer shows in a frame, provided by the application.
	inject: {
		htmlViewerMaxSize: { default: 0 },
	},
	emits: ['open-internal-link'],
	computed: {
		viewerMaxSize(): number
		{
			return normalizeHtmlViewerMaxSize(this.htmlViewerMaxSize);
		},
		isEmpty(): boolean
		{
			return isEmptyDocumentContent(this.content);
		},
		showDocument(): boolean
		{
			return this.settled && !this.failed && !this.isEmpty;
		},
		showStub(): boolean
		{
			return this.settled && !this.failed && this.isEmpty;
		},
		// The reader's wording: "add a description" belongs to an employee, and a visitor has nowhere
		// to add it.
		emptyText(): string
		{
			return Loc.getMessage('NOTE_WORKSPACE_DESCRIPTION_EMPTY_READER') || '';
		},
		errorText(): string
		{
			return Loc.getMessage('NOTE_WORKSPACE_DESCRIPTION_LOAD_ERROR') || '';
		},
		// Files and mentions of the description are asked about by a source of their own: the
		// addresses the content carries point at the combat actions, and the document carrying the
		// description is the one thing a visitor may not name, so nothing here is asked by id.
		descriptionSource(): string
		{
			return DESCRIPTION_SOURCE;
		},
	},
	methods: {
		// A mention of a document reachable by the link is the one chip a visitor may follow, and it
		// is followed by the router of the application rather than by the browser. The editor reports
		// a click on it through a callback instead of an event (see MentionNodeView), so the two forms
		// of a move - a plain link and a mention - are bridged here into the single event the page
		// already knows how to handle.
		onMentionClick(payload: Object): void
		{
			if (payload?.type === 'document' || payload?.type === 'collection')
			{
				this.$emit('open-internal-link', payload);
			}
		},
	},
	// language=Vue
	template: `
		<div class="note-workspace-about">
			<DocumentEditorComponent
				v-if="showDocument"
				data-testid="note-public-collection-description"
				:content="content"
				:editable="false"
				:read-only="true"
				:show-toolbar="false"
				:show-activity-line="false"
				:is-public-mode="true"
				:content-source="descriptionSource"
				:router-base="routerBase"
				:html-viewer-max-size="viewerMaxSize"
				:on-mention-click="onMentionClick"
				@open-internal-link="$emit('open-internal-link', $event)"
			/>
			<div
				v-else-if="showStub"
				class="note-workspace-page__empty note-workspace-about__empty"
				data-testid="note-public-collection-description-empty"
			>
				<div class="note-workspace-page__empty-image" aria-hidden="true"></div>
				<p class="note-workspace-page__empty-text">{{ emptyText }}</p>
			</div>
			<div
				v-else-if="failed"
				class="note-workspace-page__empty note-workspace-about__empty"
				data-testid="note-public-collection-description-error"
			>
				<p class="note-workspace-page__empty-text">{{ errorText }}</p>
			</div>
		</div>
	`,
};
