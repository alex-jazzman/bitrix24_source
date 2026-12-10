import { markRaw } from 'ui.vue3';
import { DocumentList, DocumentSection, createLevelLoader } from 'note.ui.document-list';
import { createSidebarBranchTree } from 'note.sidebar';
import { ContentLevelService } from '../../services/content-level-service';

/**
 * The documents nested in the open one - the block under its text.
 *
 * The header is the shared section of note.ui.document-list, the same one the "About" tab of a
 * knowledge base wears. The block comes up collapsed - one comes to a document to read it, and an
 * open list of a long branch pushed the text off the screen; how many documents lie inside is told
 * by the counter of the section without opening anything.
 *
 * The live branch is the sidebar's throughout: the first level arrives from the outside, deeper ones
 * are read from the same store, so a branch is never fetched twice and a rename reaches both places
 * at once. Inside a deleted or archived node there is no such branch - the sidebar shows the live
 * tree - so there the levels are pulled by the loader the lists use.
 */
export const DocumentChildrenComponent = {
	name: 'NoteEditorDocumentChildren',
	components: {
		DocumentList,
		DocumentSection,
	},
	props: {
		children: {
			type: Array,
			default: () => [],
		},
		childrenLoading: {
			type: Boolean,
			default: false,
		},
		childrenHasMore: {
			type: Boolean,
			default: false,
		},
		// Reads the first level of a live node. The block asks for it itself, on the first expansion:
		// while it is collapsed there is nothing to show and the counter comes from elsewhere.
		loadChildren: {
			type: Function,
			default: () => {},
		},
		loadMoreChildren: {
			type: Function,
			default: () => {},
		},
		documentsLabel: {
			type: String,
			default: '',
		},
		collectionId: {
			type: Number,
			default: 0,
		},
		documentId: {
			type: Number,
			default: 0,
		},
		// live | trashed | archived. Nested documents are shown in the state of the node they lie
		// in: a deleted node holds deleted documents, an archived one archived.
		documentState: {
			type: String,
			default: 'live',
		},
		// Direct children in the same state, from the open context. Zero while the server does not
		// send it yet - then the length of the loaded level answers instead.
		childCount: {
			type: Number,
			default: 0,
		},
		// A document reached through a personal grant: its children live in the accessible-tree
		// namespace of the store, not in the branch of the base.
		sharedAccess: {
			type: Boolean,
			default: false,
		},
	},
	inject: {
		sidebarState: { from: 'noteSidebarState', default: null },
		sidebarStore: { from: 'noteSidebarStore', default: null },
	},
	emits: ['open-child'],
	data(): Object
	{
		return {
			open: false,
			tree: null,
			// Whether the level of a live node has already been asked for. The branch is the
			// sidebar's, so the answer may well be an empty list - without the flag every expansion
			// of a childless node would ask again.
			liveLevelRequested: false,
			// The first level of a deleted or archived node: unlike the live tree, nobody has loaded
			// it for us.
			stateItems: [],
			stateCursor: null,
			stateLoading: false,
			// Which read of that level is the current one. The document and its state both change
			// under the block, and an answer to the previous question must not be written into it.
			levelRequestId: 0,
		};
	},
	created()
	{
		this.levelService = markRaw(new ContentLevelService());
		this.createTree();
	},
	computed: {
		// Where the level comes from: the branch the sidebar already holds, or a read of our own. The
		// sidebar holds the live tree of a base it shows, so a deleted or archived node reads for
		// itself.
		readsSidebarBranch(): boolean
		{
			return this.documentState !== 'trashed' && this.documentState !== 'archived';
		},
		items(): Array
		{
			return this.readsSidebarBranch ? this.children : this.stateItems;
		},
		loading(): boolean
		{
			return this.readsSidebarBranch ? this.childrenLoading : this.stateLoading;
		},
		hasMore(): boolean
		{
			return this.readsSidebarBranch ? this.childrenHasMore : this.stateCursor !== null;
		},
		// The counter from the open context says whether anything lies inside, so the block shows up
		// before its content is read - otherwise a collapsed block would have to load a level to learn
		// whether it should be drawn at all.
		visible(): boolean
		{
			return this.items.length > 0 || this.childCount > 0;
		},
		// The counter must hold while the block is collapsed, so it counts the whole level and not
		// the page of it that happens to be loaded.
		counterValue(): number
		{
			return Math.max(this.childCount, this.items.length);
		},
	},
	watch: {
		documentId(): void
		{
			// Another document - another branch: the loaded levels belong to the previous one, and
			// the block comes up collapsed again.
			this.open = false;
			this.liveLevelRequested = false;
			this.dropLevel();
			this.createTree();
		},
		documentState(): void
		{
			this.resetLevelSource();
		},
	},
	methods: {
		// The level now comes from somewhere else than it did: what was loaded answers the previous
		// source, and the block reads again if it is open.
		resetLevelSource(): void
		{
			this.liveLevelRequested = false;
			this.dropLevel();
			this.createTree();
			if (this.open)
			{
				void this.loadStateLevel(false);
			}
		},
		createTree(): void
		{
			this.tree = this.readsSidebarBranch
				? markRaw(createSidebarBranchTree({
					state: this.sidebarState,
					store: this.sidebarStore,
					isShared: () => this.sharedAccess,
				}))
				: createLevelLoader({
					load: (params: Object) => this.levelService.level({
						...params,
						state: this.documentState,
					}),
				})
			;
		},
		// Everything read so far belongs to the previous question - the previous document or the
		// previous state of this one - so it goes, and the read still in flight stops counting. Left
		// counting, it wrote an archived level into the block of a deleted document and, worse, held
		// the loading flag up: the new level was never asked for at all.
		dropLevel(): void
		{
			this.levelRequestId += 1;
			this.stateItems = [];
			this.stateCursor = null;
			this.stateLoading = false;
		},
		async loadStateLevel(append: boolean): Promise<void>
		{
			if (this.readsSidebarBranch || this.documentId <= 0 || this.stateLoading)
			{
				return;
			}

			this.stateLoading = true;
			this.levelRequestId += 1;
			const requestId = this.levelRequestId;
			try
			{
				const page = await this.levelService.level({
					collectionId: this.collectionId || null,
					parentId: this.documentId,
					state: this.documentState,
					cursor: append ? this.stateCursor : null,
				});

				// A page that arrives after the reader has walked into another document, or after this
				// one changed state, belongs to nobody: dropping it keeps the block from mixing two
				// branches - or two states of the same branch.
				if (requestId !== this.levelRequestId)
				{
					return;
				}

				const items = Array.isArray(page?.items) ? page.items : [];
				this.stateItems = append ? [...this.stateItems, ...items] : items;
				this.stateCursor = page?.nextCursor || null;
			}
			catch
			{
				// A failed read leaves the block as it was - the level is asked for again on the next
				// expansion. Nothing is said out loud: the document itself is on the screen and read.
			}
			finally
			{
				if (requestId === this.levelRequestId)
				{
					this.stateLoading = false;
				}
			}
		},
		// The level is read when the block is opened: a collapsed block asking for it made every
		// document open cost a request for a list nobody had looked at. A live branch is read by the
		// page - it is the sidebar's and is shared with it - a deleted or archived one by us.
		//
		// The open/closed state itself belongs to the section, which reports it back here; the copy
		// kept in `open` is what the loaders below ask, and the section is keyed by the document so
		// walking into another one closes it again.
		onSectionToggle(collapsed: boolean): void
		{
			this.open = !collapsed;
			if (!this.open)
			{
				return;
			}

			if (this.readsSidebarBranch)
			{
				if (!this.liveLevelRequested)
				{
					this.liveLevelRequested = true;
					this.loadChildren();
				}

				return;
			}

			if (this.stateItems.length === 0)
			{
				void this.loadStateLevel(false);
			}
		},
		onOpen(item): void
		{
			this.$emit('open-child', item);
		},
		onLoadMore(): void
		{
			if (this.readsSidebarBranch)
			{
				this.loadMoreChildren();

				return;
			}

			void this.loadStateLevel(true);
		},
	},
	// language=Vue
	template: `
		<DocumentSection
			v-if="visible"
			:key="documentId"
			class="note-editor-children-block"
			:label="documentsLabel"
			:heading-level="2"
			:count="counterValue"
			:initial-collapsed="true"
			:loading="loading"
			test-id="note-editor-children"
			@toggle="onSectionToggle"
		>
			<DocumentList
				data-testid="note-editor-children-list"
				show-emoji
				:items="items"
				:tree="tree"
				:has-more="hasMore"
				:loading="loading"
				@open="onOpen"
				@load-more="onLoadMore"
			/>
		</DocumentSection>
	`,
};
