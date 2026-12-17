import { defineComponent, type PropType } from 'ui.vue3';

import { CallAvatar } from 'call.component.ui.avatar';
import { CallPopup, type CallPopupBindOptions } from 'call.component.ui.popup';
import { type LocFunction } from 'call.plugin.loc';

import { type AnnounceOutbox, AnnounceOutboxKey } from '../../lib/announce-outbox/announce-outbox';
import { type CallParticipant } from '../../types/call-list-row';
import {
	type CallParticipantsGateway,
	CallParticipantsGatewayKey,
	type CallRosterRequest,
} from '../../types/call-participants-gateway';
import { type UserProfileOpener, UserProfileOpenerKey } from '../../types/user-profile-opener';

import '../../css/participants-popup.css';

// The most items the layer draws, whatever the length of the roster it is handed. The action of the journal cuts
// the roster at the same number (ROSTER_LIMIT of CallParticipantsRepository): the two are tied by the name alone.
// Everybody past it is one line of text, so a room of a thousand is no thousand items built on a hover.
const ROSTER_LIMIT = 20;

// The height past which the roster scrolls inside the layer instead of growing down the screen.
const MAX_HEIGHT = 320;

// Under the stack; main.popup turns the layer over by itself where there is no room below.
const BIND_OPTIONS: CallPopupBindOptions = { position: 'bottom' };

// The frame takes classes and no attributes, and nothing styles it by this one: the suites find a frame left on
// the page by it.
const FRAME_CLASS = 'call-sync-calls-participants-popup-frame';

type ParticipantsPopupConstants = {
	bindOptions: CallPopupBindOptions;
	maxHeight: number;
	frameClass: string;
};

type ParticipantsPopupItem = {
	participant: CallParticipant;
	// empty without the port of the profile, and the name is plain text then
	link: string;
};

type ParticipantsPopupState = {
	// null while nothing has been read: the faces of the row stand in the layer meanwhile
	roster: CallParticipant[] | null;
	isRosterLoading: boolean;
	hasRosterError: boolean;
	// an answer outlives a closed layer, and a closed layer neither draws nor says it
	isAlive: boolean;
};

export const ParticipantsPopup = defineComponent({
	name: 'CallSyncCallsParticipantsPopup',
	components: { CallAvatar, CallPopup },
	inject: {
		loc: {
			default:
				(): LocFunction => (key: string): string => key,
		},
		// Every port is optional. Without the gateway the layer shows the faces of the row and asks for nothing,
		// without the opener -- a guest -- the names are text, without the outbox the layer is as silent as the list.
		participantsGateway: {
			from: CallParticipantsGatewayKey,
			default: null,
		},
		profileOpener: {
			from: UserProfileOpenerKey,
			default: null,
		},
		announceOutbox: {
			from: AnnounceOutboxKey,
			default: null,
		},
	},
	props: {
		// the session of the call, the key of its roster
		sourceCallId: {
			type: Number,
			required: true,
		},
		// the faces the row carries: a slice of the roster or the whole of it
		participants: {
			type: Array as PropType<CallParticipant[]>,
			required: true,
		},
		// the whole number of the call; zero when the server sent none
		total: {
			type: Number,
			default: 0,
		},
		bindElement: {
			type: HTMLElement,
			default: null,
		},
		// a new trap of an open layer takes a new frame of the popup, and the content stays as it is
		focusTrap: {
			type: [Boolean, Object],
			default: false,
		},
		// A layer opened by a hover is only looked at: it says neither the wait nor the count.
		quiet: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['close', 'profile-opening', 'pointer-enter', 'pointer-leave'],
	setup(): ParticipantsPopupConstants
	{
		return {
			bindOptions: BIND_OPTIONS,
			maxHeight: MAX_HEIGHT,
			frameClass: FRAME_CLASS,
		};
	},
	data(): ParticipantsPopupState
	{
		return {
			roster: null,
			isRosterLoading: false,
			hasRosterError: false,
			isAlive: true,
		};
	},
	computed: {
		gateway(): CallParticipantsGateway | null
		{
			return this.participantsGateway as CallParticipantsGateway | null;
		},
		opener(): UserProfileOpener | null
		{
			return this.profileOpener as UserProfileOpener | null;
		},
		outbox(): AnnounceOutbox | null
		{
			return this.announceOutbox as AnnounceOutbox | null;
		},
		titleLabel(): string
		{
			return this.getMessage('CALL_SYNC_CALLS_PARTICIPANTS_POPUP_TITLE');
		},
		// a guest: no card to open, so the names are text and no link takes the focus
		isGuestList(): boolean
		{
			return this.opener === null;
		},
		shownParticipants(): CallParticipant[]
		{
			return (this.roster ?? this.participants).slice(0, ROSTER_LIMIT);
		},
		// Measured against the whole number of the call and never against the size the server cuts the row by:
		// that size belongs to the server, and a change of it would take this shortcut away in silence. A call
		// that carries no number is a doubt, and a doubt is asked about.
		carriesWholeRoster(): boolean
		{
			return this.total > 0 && this.participants.length >= this.total;
		},
		// The line waits for the roster: counted off the faces of the row, it would jump the moment the roster came.
		// A refusal leaves the faces of the row for good, and its own note says what happened instead. A roster
		// shorter than the limit is the whole of whom the server can show: the rest of the number are accounts that
		// are gone, and nobody to promise.
		moreCount(): number
		{
			const isReadAtLimit = this.roster !== null && this.roster.length >= ROSTER_LIMIT;

			if (!isReadAtLimit)
			{
				return 0;
			}

			return Math.max(this.total - this.shownParticipants.length, 0);
		},
		moreLabel(): string
		{
			return this.getMessage('CALL_SYNC_CALLS_PARTICIPANTS_POPUP_MORE', { '#VALUE#': String(this.moreCount) });
		},
		rosterRequest(): CallRosterRequest
		{
			return { sourceCallId: this.sourceCallId, participantsTotal: this.total };
		},
		items(): ParticipantsPopupItem[]
		{
			const opener = this.opener;

			return this.shownParticipants.map((participant: CallParticipant): ParticipantsPopupItem => ({
				participant,
				link: opener === null ? '' : opener.linkOf(participant.id),
			}));
		},
	},
	watch: {
		// The row is redrawn by a reload of the journal, and a load asked about the former call would never land.
		rosterRequest(): void
		{
			void this.loadRoster();
		},
	},
	created(): void
	{
		void this.loadRoster();
	},
	beforeUnmount(): void
	{
		this.isAlive = false;
	},
	methods: {
		getMessage(messageId: string, replacements?: Record<string, string>): string
		{
			return (this.loc as LocFunction)(messageId, replacements);
		},
		say(messageId: string, replacements?: Record<string, string>): void
		{
			if (!this.quiet)
			{
				this.outbox?.write(this.getMessage(messageId, replacements));
			}
		},
		itemTestId(userId: number): string
		{
			return `call-sync-calls-participants-popup-item-${userId}`;
		},
		nameTestId(userId: number): string
		{
			return `call-sync-calls-participants-popup-name-${userId}`;
		},
		avatarTestId(userId: number): string
		{
			return `call-sync-calls-participants-popup-avatar-${userId}`;
		},
		// An answer is applied only by the layer that asked, still open and still standing on the same call.
		isOfRequest(request: CallRosterRequest): boolean
		{
			const isSameCall = this.sourceCallId === request.sourceCallId && this.total === request.participantsTotal;

			return this.isAlive && isSameCall;
		},
		// The port is asked on every opening and on every change of the call under the layer: the layer lives as
		// long as it is open, and the memory of what was read belongs to the port. A refusal is shown and said, and
		// the retry is the next opening. The roster read stands until the next answer.
		async loadRoster(): Promise<void>
		{
			const gateway = this.gateway;

			this.hasRosterError = false;

			if (this.carriesWholeRoster || gateway === null)
			{
				this.isRosterLoading = false;
				this.roster = this.participants;

				return;
			}

			const request = this.rosterRequest;

			this.isRosterLoading = true;
			this.say('CALL_SYNC_CALLS_PARTICIPANTS_POPUP_LOADING');

			const roster = await gateway.fetchParticipants(request).catch((): null => null);

			if (!this.isOfRequest(request))
			{
				return;
			}

			this.isRosterLoading = false;

			if (roster === null)
			{
				this.hasRosterError = true;
				this.say('CALL_SYNC_CALLS_PARTICIPANTS_POPUP_ERROR');
			}
			else
			{
				const count = Math.max(this.total, roster.length);

				this.roster = roster;
				this.say('CALL_SYNC_CALLS_ROW_PARTICIPANTS', { '#VALUE#': String(count) });
			}

			this.requestReposition();
		},
		// The content is drawn into a frame of the portal, away from the row: the host asks where the focus stands.
		contains(node: Node): boolean
		{
			return (this.$refs.popup as { contains: (node: Node) => boolean } | undefined)?.contains(node) ?? false;
		},
		// main.popup counts its position on opening alone, when the box held the faces of the row and nothing else.
		requestReposition(): void
		{
			void this.$nextTick((): void => {
				(this.$refs.popup as { adjustPosition: () => void } | undefined)?.adjustPosition();
			});
		},
		// A press with a modifier is the reader asking the browser for a new tab, and the link answers it by itself.
		// The card comes over the page, so the host is told before it is asked for: a layer left under the card would
		// take the first Escape, and the card starts from wherever the focus stands when it comes.
		handleItemClick(event: MouseEvent, userId: number): void
		{
			const hasModifier = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

			if (hasModifier)
			{
				return;
			}

			event.preventDefault();
			this.$emit('profile-opening');
			this.opener?.open(userId);
		},
	},
	// The layer is a list of people and no menu: an item leads to the card of one person, so no role of a menu is
	// promised and the walk over the items is the ordinary walk by Tab. role="list" is spelled out because
	// list-style: none takes the semantics of the list away in Safari.
	//
	// The dialog is named by the option of the popup; the drawn title says the same words and is hidden from the
	// reader for that reason. The notes of the wait and of the refusal carry no role: their phrases go to the
	// outbox of the list, which speaks in the beat of the column, and a live region of their own would be a second
	// voice. Escape belongs to the host, which closes the layer by the first Escape anywhere on the page, so the
	// popup does not answer it.
	//
	// The faces are hidden from the reader: their initials would be read into the name of the link. The content
	// scrolls, and without links -- a guest -- nothing inside takes the focus, so the content takes it itself and
	// is named as a group.
	template: /* HTML */ `
		<CallPopup
			ref="popup"
			open
			:bind-element="bindElement"
			:bind-options="bindOptions"
			:max-height="maxHeight"
			:focus-trap="focusTrap"
			:close-by-esc="false"
			:aria-label="titleLabel"
			:class-name="frameClass"
			@hidden="$emit('close')"
			@pointer-enter="$emit('pointer-enter')"
			@pointer-leave="$emit('pointer-leave')"
		>
			<div
				class="call-sync-calls-participants-popup"
				data-testid="call-sync-calls-participants-popup"
				:tabindex="isGuestList ? 0 : null"
				:role="isGuestList ? 'group' : null"
				:aria-label="isGuestList ? titleLabel : null"
			>
				<span
					class="call-sync-calls-participants-popup__title"
					data-testid="call-sync-calls-participants-popup-title"
					aria-hidden="true"
				>{{ titleLabel }}</span>
				<ul
					class="call-sync-calls-participants-popup__list"
					data-testid="call-sync-calls-participants-popup-list"
					role="list"
				>
					<li
						v-for="item in items"
						:key="item.participant.id"
						class="call-sync-calls-participants-popup__item"
						:data-testid="itemTestId(item.participant.id)"
					>
						<a
							v-if="item.link"
							class="call-sync-calls-participants-popup__body"
							:data-testid="nameTestId(item.participant.id)"
							:href="item.link"
							@click="handleItemClick($event, item.participant.id)"
						>
							<CallAvatar
								tag="span"
								lazy-image
								class="call-sync-calls-participants-popup__avatar"
								aria-hidden="true"
								:test-id="avatarTestId(item.participant.id)"
								:label="item.participant.name"
								:image="item.participant.avatar"
								:color="item.participant.color"
							/>
							<span class="call-sync-calls-participants-popup__name">{{ item.participant.name }}</span>
						</a>
						<span
							v-else
							class="call-sync-calls-participants-popup__body"
							:data-testid="nameTestId(item.participant.id)"
						>
							<CallAvatar
								tag="span"
								lazy-image
								class="call-sync-calls-participants-popup__avatar"
								aria-hidden="true"
								:test-id="avatarTestId(item.participant.id)"
								:label="item.participant.name"
								:image="item.participant.avatar"
								:color="item.participant.color"
							/>
							<span class="call-sync-calls-participants-popup__name">{{ item.participant.name }}</span>
						</span>
					</li>
				</ul>
				<span
					v-if="moreCount > 0"
					class="call-sync-calls-participants-popup__note"
					data-testid="call-sync-calls-participants-popup-more"
				>{{ moreLabel }}</span>
				<span
					v-if="isRosterLoading"
					class="call-sync-calls-participants-popup__note"
					data-testid="call-sync-calls-participants-popup-loading"
				>{{ getMessage('CALL_SYNC_CALLS_PARTICIPANTS_POPUP_LOADING') }}</span>
				<span
					v-if="hasRosterError"
					class="call-sync-calls-participants-popup__note --error"
					data-testid="call-sync-calls-participants-popup-error"
				>{{ getMessage('CALL_SYNC_CALLS_PARTICIPANTS_POPUP_ERROR') }}</span>
			</div>
		</CallPopup>
	`,
});
