import { EventEmitter } from 'main.core.events';
import { BIcon, Outline, Solid } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import 'ui.icon-set.solid';
import { FAVORITE_CHANGED_EVENT, toggleDocumentFavorite } from './favorite-toggle';

// Star of the activity line: adds the open document to the personal favorites list and takes
// it back out. Unlike the bell it is NOT gated by the notifications setting - the list exists on its
// own - and it needs document VIEW, not edit, the same right the bell needs.
//
// State is one and the same as the sidebar's: when the sidebar is on the page its store is the owner
// of the flag (optimistic toggles, EVENT-01 pushes, the loaded pages of the block all land there), so
// a change made in a row of the sidebar shows up here without a reload. `initialFavorite` is the
// bootstrap value for the case where the store has never heard of this document; the local
// flag on top of both is what the user's own press flips this frame.
export const FavoriteStarComponent = {
	name: 'NoteDocumentHistoryFavoriteStar',
	components: {
		BIcon,
	},
	props: {
		documentId: {
			type: Number,
			required: true,
		},
		// Bootstrap value of the flag; `null` means the caller has not reported one.
		initialFavorite: {
			type: Boolean,
			default: null,
		},
		// What the sidebar needs to draw the row of the favorites block within the frame of the press
		// instead of after a read of the list: it travels with the announcement below. An empty title
		// reports nothing - a nameless row is worse than the wait it saves.
		documentTitle: {
			type: String,
			default: '',
		},
		documentEmoji: {
			type: String,
			default: null,
		},
		collectionId: {
			type: Number,
			default: 0,
		},
		messages: {
			type: Object,
			required: true,
		},
	},
	// The bell next to the star is gated by the same flag (notifications live on favorites), and the
	// star is its owner here - including the optimistic frame, which no store reports on a page
	// without a sidebar.
	emits: ['favorite-change'],
	inject: {
		// The sidebar of the page, when there is one. Optional by design: the activity line also
		// renders where no sidebar is mounted.
		noteSidebarState: { default: null },
	},
	data()
	{
		return {
			localFavorite: null,
			isSaving: false,
		};
	},
	computed: {
		starIcon(): string
		{
			return this.isFavorite ? Solid.FAVORITE : Outline.FAVORITE;
		},
		sharedFavorite(): boolean | null
		{
			const favorites = this.noteSidebarState?.favorites;
			if (!favorites || typeof favorites.isFavorite !== 'function')
			{
				return null;
			}

			return favorites.isFavorite('document', Number(this.documentId));
		},
		isFavorite(): boolean
		{
			return this.localFavorite ?? this.initialFavorite ?? this.sharedFavorite ?? false;
		},
		starTitle(): string
		{
			return this.isFavorite ? this.messages.activityFavoriteOff : this.messages.activityFavoriteOn;
		},
	},
	created()
	{
		this.favoriteEventHandler = (event: Object): void => {
			const data = event?.getData?.() ?? {};
			if (String(data.entityType) !== 'document' || Number(data.entityId) !== Number(this.documentId))
			{
				return;
			}

			this.localFavorite = data.isFavorite === true;
			// The answer releases the star in the frame it arrives, as the bell beside it is released.
			if (data.confirmed === true)
			{
				this.isSaving = false;
			}
		};
		EventEmitter.subscribe(FAVORITE_CHANGED_EVENT, this.favoriteEventHandler);
	},
	beforeUnmount()
	{
		EventEmitter.unsubscribe(FAVORITE_CHANGED_EVENT, this.favoriteEventHandler);
		this.favoriteEventHandler = null;
	},
	watch: {
		isFavorite: {
			immediate: true,
			handler(value: boolean): void
			{
				this.$emit('favorite-change', value);
			},
		},
		// A change in the store is a change of the shared state - adopt it. Only changes are followed:
		// the store answers "not in the list" for a document it has never loaded, and that answer must
		// not overrule the bootstrap value on mount.
		sharedFavorite(value: boolean | null): void
		{
			if (typeof value === 'boolean')
			{
				this.localFavorite = value;
			}
		},
		documentId(): void
		{
			this.localFavorite = null;
		},
	},
	methods: {
		// The open document as the sidebar's block would draw it. Nesting is left out: this page knows
		// nothing about the children of the document, and the push of the add reports them.
		favoriteHint(): Object | null
		{
			const title = String(this.documentTitle ?? '').trim();
			if (title === '')
			{
				return null;
			}

			const hint = { title, collectionId: Number(this.collectionId) || 0 };
			if (typeof this.documentEmoji === 'string' && this.documentEmoji !== '')
			{
				hint.emoji = this.documentEmoji;
			}

			return hint;
		},
		async toggle(): Promise<void>
		{
			const documentId = Number(this.documentId);
			if (this.isSaving || !(documentId > 0))
			{
				return;
			}

			// Optimistic: the star fills in this frame and falls back on failure.
			const previous = this.isFavorite;
			this.localFavorite = !previous;

			this.isSaving = true;
			try
			{
				const isFavorite = await toggleDocumentFavorite({
					documentId,
					isFavorite: previous,
					hint: this.favoriteHint(),
					messages: this.messages,
				});
				if (Number(this.documentId) === documentId)
				{
					this.localFavorite = isFavorite;
				}
			}
			finally
			{
				this.isSaving = false;
			}
		},
	},
	// language=Vue
	// The star reports a write of its own while it is on the wire, the way the bell beside it does: a
	// press made in the meantime is dropped (see toggle), and dropped by a control that looks live it
	// left the reader with nothing at all - on a slow portal the press that undoes the first one went
	// missing, and the star stayed as the first press had left it.
	template: `
		<button
			type="button"
			class="note-activity-line__control --interactive"
			:class="{ '--on': isFavorite }"
			:title="starTitle"
			:aria-label="messages.activityFavoriteState"
			:aria-pressed="isFavorite ? 'true' : 'false'"
			:disabled="isSaving"
			data-testid="note-activity-favorite"
			@click="toggle"
		>
			<BIcon :name="starIcon" class="note-activity-line__control-icon" aria-hidden="true" />
		</button>
	`,
};
