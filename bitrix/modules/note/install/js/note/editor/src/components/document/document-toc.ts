import { defineComponent } from 'ui.vue3';
import { DocumentToc } from 'note.ui.document-toc';
import { DocumentTocController } from '../../feature/document-toc-controller.ts';

/**
 * The table of contents of the open document: DocumentTocController follows the headings of the editor
 * and the scroll area, note.ui.document-toc draws them. A section chosen in the table of contents is held as
 * current until the reader scrolls by hand, and the page is asked to go there.
 */
export const DocumentTocComponent = defineComponent({
	name: 'NoteEditorDocumentToc',
	components: {
		DocumentToc,
	},
	props: {
		subscribeHeadings: {
			type: Function,
			required: true,
		},
		getEditorRoot: {
			type: Function,
			required: true,
		},
		getEditorState: {
			type: Function,
			default: null,
		},
		getNodeDom: {
			type: Function,
			default: null,
		},
	},
	emits: ['navigate', 'failure'],
	data(): Object
	{
		return {
			items: [],
			currentIndex: -1,
			viewport: null,
		};
	},
	mounted(): void
	{
		this.controller = new DocumentTocController({
			subscribeHeadings: (listener) => this.subscribeHeadings(listener),
			getEditorRoot: () => this.getEditorRoot(),
			getEditorState: () => this.getEditorState?.() ?? null,
			getNodeDom: (pos) => this.getNodeDom?.(pos) ?? null,
			onItems: (items) => {
				this.items = items;
			},
			onCurrent: (index) => {
				this.currentIndex = index;
			},
			onViewport: (viewport) => {
				this.viewport = viewport;
			},
			onFailure: () => {
				this.controller = null;
				this.items = [];
				this.$emit('failure');
			},
		});
		// Keys pressed inside the table of contents are not the reader scrolling away from the section they chose.
		this.controller.setIgnoreRoot(this.$el);
		this.controller.start();
	},
	beforeUnmount(): void
	{
		this.controller?.destroy();
		this.controller = null;
	},
	methods: {
		openSection(slug: string, options: { focus?: boolean } = {}): void
		{
			this.controller?.pin(slug);
			this.$emit('navigate', slug, { focus: Boolean(options.focus) });
		},
		previewOf(slug: string): Object | null
		{
			return this.controller?.previewOf(slug) ?? null;
		},
	},
	// language=Vue
	template: `
		<div class="note-editor-document-toc">
			<DocumentToc
				:items="items"
				:current-index="currentIndex"
				:viewport="viewport"
				:preview-of="previewOf"
				@navigate="openSection"
			/>
		</div>
	`,
});
