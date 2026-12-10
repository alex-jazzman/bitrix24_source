import { Type } from 'main.core';
import { NoteAvatarStack } from 'note.ui.avatar-stack';
import { ViewsWidgetComponent } from './views-widget';
import { BacklinksWidgetComponent } from 'note.ui.backlinks';
import { SubscriptionBellComponent } from './subscription-bell';
import { hasSubscriptionSurface, SUBSCRIPTION_SCOPE_DOCUMENT } from './subscription-api';
import { FavoriteStarComponent } from './favorite-star';
import { subscribeDocumentHistory } from './history-pull';
import { ActivityDayKind } from './format-date';
import { LastChangeChip, buildActivityChipText, toActivityTimestampSeconds } from './last-change-chip';
import { isMobileLayout } from './mobile-layout';

// Activity line hub under the document title: three slots - last-change chip
// (opens the history sidebar), views eye and subscription bell. The chip's payload is `lastChange`
// (`{ authors, time }`, bundled into the document bootstrap payload by the backend) — `null` falls
// back to a generic "open history" label instead of inventing an author/time.
//
// [#11/#12 rework] While a version preview is open (note.editor's DocumentEditorComponent — see
// its `contentOnly`/preview state), the caller feeds `previewInfo` instead: same `{ authors, time }`
// shape, but sourced from the previewed version rather than the live document. `previewInfo` wins
// over `lastChange` for the chip, and also hides the eye/bell (mockup's `pvActions="meta"`:
// `#eyeCtl,#bellLine{display:none}`) — those read live-document state that doesn't apply to a
// past version.
//
// The eye slot is the working ViewsWidgetComponent. It needs `documentId` and the
// live-collaboration `provider` (for the real-time overlay, reusing AwarenessManager per Block
// 5 — see views-widget.js) — both are explicit props on this component now, handed down by the
// caller (note.editor's DocumentEditorComponent). Previously read via `this.$parent` back when
// this component still lived inside note.editor itself; that coupling is gone now that this
// component is its own extension.
//
// The bell slot is the working SubscriptionBellComponent (self-contained - it loads its
// own subscribed/mode state from SubscriptionController.getState, same pattern as the eye).
// Subscribing only requires document VIEW rights (see SubscriptionController::assertTargetViewAccess),
// not edit — the bell is NOT gated by `canEdit`.
export const ActivityLineComponent = {
	name: 'NoteDocumentHistoryActivityLine',
	components: {
		LastChangeChip,
		NoteAvatarStack,
		ViewsWidgetComponent,
		BacklinksWidgetComponent,
		SubscriptionBellComponent,
		FavoriteStarComponent,
	},
	props: {
		documentId: {
			type: Number,
			required: true,
		},
		// The PushPullYjsProvider instance — passed straight through to ViewsWidgetComponent,
		// see its own prop doc for details.
		provider: {
			type: Object,
			default: null,
		},
		// Not consumed internally today — accepted for contract parity with
		// VersionTimelineComponent (both hubs render next to document content and may need it
		// for future edit-gated affordances).
		canEdit: {
			type: Boolean,
			default: false,
		},
		// Handed down to SubscriptionBellComponent — optional (the server falls back to the
		// document's own collection when it's 0/omitted), passed through when the caller
		// already has it (see note-editor.js's own `collectionId` prop). Also read by
		// BacklinksWidgetComponent, which labels only the sources living in another knowledge base.
		collectionId: {
			type: Number,
			default: 0,
		},
		// [#2] Bootstrap snapshot of the last content change: `{ authors: [{id,name,avatar}],
		// time: <ISO 8601 string> } | null`. Normalized upstream in note.app's
		// route-document-resolver.js and threaded through note.editor's state/EditorMount —
		// see note-editor.js's own `lastChange` prop doc. [NEW-C] This is only the page-load
		// value; after mount a live `content_changed` push overrides it via `liveLastChange`
		// (see effectiveChipInfo), so the chip stays fresh without a reload.
		lastChange: {
			type: Object,
			default: null,
		},
		// ISO-8601 creation timestamp of the document. When there is no last-change info to
		// show, the chip falls back to "Created <date>" instead of the generic "open history" label.
		createdAt: {
			type: String,
			default: null,
		},
		// ISO-8601 timestamp of the last change, as the public answer of the document reports it
		// (PublicResponseMapper::mapDocument). A visitor keeps the date of the last change - one of
		// the two exceptions to the meta information hidden from them - and the ordinary chip cannot
		// serve it: it is built from authors, and the public answer names none.
		updatedAt: {
			type: String,
			default: null,
		},
		// notifications_enabled UI flag. When false the bell is not drawn at all - the feature is
		// hidden whole, and nothing is delivered behind it either (NotificationDrainAgent).
		notificationsEnabled: {
			type: Boolean,
			default: false,
		},
		// [#11/#12] Same shape as `lastChange`, sourced from the version currently open in the
		// main editor's read-only preview. Non-null overrides `lastChange` for the chip and
		// hides the eye/bell (see class doc above).
		previewInfo: {
			type: Object,
			default: null,
		},
		// [#6] Initial "who viewed" snapshot bundled with the document bootstrap payload —
		// passed straight through to ViewsWidgetComponent, which uses it as a base and skips
		// its own getViews call when present. See that component's own prop doc.
		initialViews: {
			type: Object,
			default: null,
		},
		// Backlinks counter bundled with the document bootstrap - passed straight through
		// to BacklinksWidgetComponent, which adopts it instead of reading the count itself. See that
		// component's own prop doc.
		initialBacklinks: {
			type: Object,
			default: null,
		},
		// The public-mode flag. Of the whole line a visitor keeps the incoming links and the date of the last
		// change: the history chip with its co-authors, the views widget with its counter and the favorite
		// star are not mounted at all - a widget that mounted and got a 401 from the combat action is not a
		// hidden one, it just failed. None of the three is described by a right of the permissions dictionary,
		// so the flag is what shuts them. The date is not shut with them: it is one of the two exceptions to
		// the meta information hidden from a visitor, and it is drawn as a plain date instead of the chip,
		// because the ordinary chip is built from authors the public answer does not carry. Also passed
		// straight through to BacklinksWidgetComponent: the public circuit has its own pair of backlink
		// actions. Never inject here - the meta line renders inside the editor's own Vue app, which note.app's
		// provide() does not reach.
		isPublicMode: {
			type: Boolean,
			default: false,
		},
		// Off for a template: it is not read, followed, kept in favorites or linked to as an article is,
		// so the views, the incoming links, the star and the bell stay away, with their requests.
		showActions: {
			type: Boolean,
			default: true,
		},
		// Bell state bundled with the document bootstrap — passed straight through to
		// SubscriptionBellComponent, which adopts it instead of its own getState call on mount.
		initialSubscription: {
			type: Object,
			default: null,
		},
		// "In favorites" flag from the document bootstrap - passed straight through to
		// FavoriteStarComponent. `null` leaves the star to the sidebar's own state (see its prop doc).
		initialFavorite: {
			type: Boolean,
			default: null,
		},
		// Title of the open document - handed to FavoriteStarComponent, which reports it with the star's
		// announcement so the sidebar can draw the row of the block at once (see its prop doc).
		documentTitle: {
			type: String,
			default: '',
		},
		documentEmoji: {
			type: String,
			default: null,
		},
		// [own-view bug fix] `{ id, name, avatar, ... }` — passed straight through to
		// ViewsWidgetComponent, which uses it to add the current user to the viewers list on
		// mount when the bootstrap snapshot hasn't recorded their own view yet (see that
		// component's own prop/class doc).
		currentUser: {
			type: Object,
			default: () => ({}),
		},
		messages: {
			type: Object,
			required: true,
		},
		// [avatar profile] Optional function-prop from the caller (note.editor's note-editor.js) —
		// invoked with a user id when a chip author avatar or a views-list viewer row is clicked.
		// Threaded down to ViewsWidgetComponent as well.
		openUserProfile: {
			type: Function,
			default: null,
		},
		// Colleagues reading the article right now, the reader excluded: `[{ id, name, color, avatar, mode }]`.
		// Shown on the mobile layout only - the wide header shows them as avatars.
		presentUsers: {
			type: Array,
			default: () => [],
		},
		// Phrases of the presence menu, owned by the host: `{ title, viewing, editing }`.
		presenceLabels: {
			type: Object,
			default: () => ({}),
		},
	},
	// open-internal-link is relayed from the backlinks widget: only the host has a router.
	emits: ['open-history', 'open-internal-link'],
	data()
	{
		return {
			// [NEW-C, live chip] Latest content-change snapshot learned from the pushed history
			// stream after mount — starts null (chip shows the bootstrap `lastChange` prop) and,
			// once a `content_changed` event arrives, overrides it so the chip updates in place
			// without a reload. Same `{ authors, time }` shape as `lastChange`.
			liveLastChange: null,
			mobileLayout: isMobileLayout(),
		};
	},
	created()
	{
		// Non-reactive pull disposer (a bare function handle, deliberately outside data()).
		this.historyPullDispose = null;
		this.layoutObserver = null;
	},
	mounted()
	{
		this.subscribeHistory();
		// The presence is shown on the mobile layout only, and the layout can change under an open page.
		this.layoutObserver = new MutationObserver(() => {
			this.mobileLayout = isMobileLayout();
		});
		this.layoutObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
	},
	beforeUnmount()
	{
		this.unsubscribeHistory();
		this.layoutObserver?.disconnect();
		this.layoutObserver = null;
	},
	watch: {
		// The host editor app is remounted per document, so this rarely fires — but reset+resubscribe
		// defensively in case the caller ever reuses the instance across documents.
		documentId(): void
		{
			this.liveLastChange = null;
			this.subscribeHistory();
		},
	},
	computed: {
		isPreviewMode(): boolean
		{
			return this.previewInfo !== null;
		},
		// An article is followed with `self`, and that is shipped, so the line carries a bell wherever
		// the option leaves the feature on. Asked of the policy rather than stated here, so neither
		// narrowing the shipping nor switching the option is an edit of this line.
		hasSubscriptionBell(): boolean
		{
			return !this.isPublicMode && hasSubscriptionSurface(SUBSCRIPTION_SCOPE_DOCUMENT, this.notificationsEnabled);
		},
		// The date of the last change for a visitor: the phrase of the combat chip, day and time, with
		// no author and no avatar - a visitor is told when the article changed, not by whom. Empty in
		// the combat circuit, where the same fact is served by the chip itself.
		publicChangedDate(): string
		{
			if (!this.isPublicMode)
			{
				return '';
			}

			const ts = toActivityTimestampSeconds(this.updatedAt);
			if (ts === null)
			{
				return '';
			}

			return buildActivityChipText(ts, {
				[ActivityDayKind.Today]: this.messages.activityChangedToday,
				[ActivityDayKind.Yesterday]: this.messages.activityChangedYesterday,
				[ActivityDayKind.Date]: this.messages.activityChangedAtDate,
			});
		},
		// A person with the count, the names in its menu - compact, like the phone header had it.
		presenceParticipants(): Array
		{
			if (!this.mobileLayout || this.isPublicMode || !Array.isArray(this.presentUsers))
			{
				return [];
			}

			return this.presentUsers.filter((user) => Number(user?.id) > 0);
		},
		effectiveChipInfo(): Object | null
		{
			// A version preview wins over everything; otherwise the freshest live content-change
			// snapshot wins over the bootstrap one, so the chip tracks edits made after page load.
			const info = this.previewInfo ?? this.liveLastChange ?? this.lastChange;

			return Type.isPlainObject(info) ? info : null;
		},
	},
	methods: {
		// [NEW-C, live chip] Subscribe to the same pushed history stream the sidebar feed reads, but
		// only to keep the chip's "last change" fresh. `content_changed` is visible to every role
		// (EventVisibilityPolicy MTX-01), so reacting to it here leaks nothing the reader can't see.
		subscribeHistory(): void
		{
			this.unsubscribeHistory();
			this.historyPullDispose = subscribeDocumentHistory(
				this.documentId,
				(event) => this.handleHistoryEvent(event),
			);
		},
		unsubscribeHistory(): void
		{
			if (typeof this.historyPullDispose === 'function')
			{
				this.historyPullDispose();
			}

			this.historyPullDispose = null;
		},
		handleHistoryEvent(event: ?Object): void
		{
			if (!Type.isPlainObject(event) || String(event.type || '') !== 'content_changed')
			{
				return;
			}

			// A content change is described by its authors alone: whoever compacted it is not one of them.
			const rawAuthors = Array.isArray(event.authors) ? event.authors : [];
			const authors = rawAuthors.map((author) => ({
				id: Number(author?.id) || 0,
				name: String(author?.name || ''),
				avatar: author?.avatar || null,
				// Keep the server identity color (see version-timeline.js) so the chip avatar matches
				// the caret / timeline instead of falling back to the palette.
				color: author?.color || null,
			}));
			const time = typeof event.createdAt === 'string' ? event.createdAt : '';
			if (authors.length === 0 || time === '')
			{
				return;
			}

			this.liveLastChange = { authors, time };
		},
		handleChipClick(): void
		{
			this.$emit('open-history');
		},
		handleAvatarClick(participant: Object): void
		{
			const id = Number(participant?.id);
			if (Number.isInteger(id) && id > 0 && typeof this.openUserProfile === 'function')
			{
				this.openUserProfile(id);
			}
		},
	},
	// language=Vue
	template: `
		<div class="note-activity-line" data-testid="note-activity-line">
			<span
				v-if="publicChangedDate !== ''"
				class="note-activity-line__chip note-activity-line__chip--static"
				data-testid="note-activity-chip-date"
			>{{ publicChangedDate }}</span>
			<template v-if="!isPublicMode">
			<LastChangeChip :last-change="effectiveChipInfo" :created-at="createdAt" :messages="messages"
				:show-authors="!isPreviewMode" @open-history="handleChipClick" @avatar-click="handleAvatarClick"/>
			<template v-if="presenceParticipants.length > 0">
				<span class="note-activity-line__chip-sep" aria-hidden="true">·</span>
				<span class="note-activity-line__presence" data-testid="note-activity-presence">
					<NoteAvatarStack
						:participants="presenceParticipants"
						:compact="true"
						:viewing-label="presenceLabels.viewing || ''"
						:editing-label="presenceLabels.editing || ''"
						:menu-aria-label="presenceLabels.title || ''"
					/>
				</span>
			</template>
			</template>
			<span v-if="!isPreviewMode && showActions" class="note-activity-line__actions" data-testid="note-activity-actions">
				<ViewsWidgetComponent
					v-if="!isPublicMode"
					:document-id="documentId"
					:provider="provider"
					:initial-views="initialViews"
					:current-user="currentUser"
					:messages="messages"
					:open-user-profile="openUserProfile"
				/>
				<!-- Slot order is fixed by the product: last change, views, incoming links,
				     favorites, subscription. -->
				<BacklinksWidgetComponent
					:document-id="documentId"
					:initial-backlinks="initialBacklinks"
					:is-public-mode="isPublicMode"
					@open-internal-link="$emit('open-internal-link', $event)"
				/>
				<!-- The star is not gated by the subscription shipping: the favorites list exists
				     independently of the bell. In "meta" mode (a version preview) it is hidden along
				     with the eye and the bell - see the wrapper above. -->
				<FavoriteStarComponent
					v-if="!isPublicMode"
					:document-id="documentId"
					:initial-favorite="initialFavorite"
					:document-title="documentTitle"
					:document-emoji="documentEmoji"
					:collection-id="collectionId"
					:messages="messages"
				/>
				<SubscriptionBellComponent
					v-if="hasSubscriptionBell"
					:document-id="documentId"
					:collection-id="collectionId"
					:initial-state="initialSubscription"
					:messages="messages"
				/>
			</span>
		</div>
	`,
};
