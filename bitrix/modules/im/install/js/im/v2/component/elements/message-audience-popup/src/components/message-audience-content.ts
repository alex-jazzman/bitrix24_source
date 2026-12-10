import { Loc, Runtime, Type } from 'main.core';
import { defineComponent } from 'ui.vue3';

import { Loader } from 'im.v2.component.elements.loader';
import { Utils } from 'im.v2.lib.utils';

import { MixedTailService } from '../classes/mixed-tail-service';
import { type AudienceRow } from '../classes/tail-service';
import { MessageAudienceRow } from './message-audience-row';

type MessageAudienceContentState = {
	rows: AudienceRow[],
	isLoading: boolean,
	isLoadingNextPage: boolean,
	needReload: boolean,
	pendingCloseWhenEmpty: boolean,
	hasError: boolean,
	paginationScrollOffset: number,
	virtualScrollTop: number,
	reloadAfterAudienceChange: DebouncedReload | null,
	storeUnsubscribe: (() => void) | null,
	lastReactionsCount: number,
	isUnmounting: boolean,
};

type ReloadOptions = {
	closeWhenEmpty?: boolean,
};

type AudienceTailService = {
	hasMoreItemsToLoad(): boolean,
	loadNextPage(messageId: number): Promise<AudienceRow[]>,
};

type DebouncedReload = () => void;

type StoreMutation = {
	type: string,
	payload?: { messageId?: number, ids?: number[] } | Array<{ messageId?: number }>,
};

type AudienceVirtualWindow = {
	rows: AudienceRow[],
	offsetTop: number,
	offsetBottom: number,
};

const AUDIENCE_RELOAD_DEBOUNCE_DELAY = 100;
const REACTIONS_MUTATION_PREFIX = 'messages/reactions/';
const VIEWS_MUTATION_TYPE = 'messages/setViewedByOthers';
// must match the row height in message-audience-popup.css
const ROW_HEIGHT = 48;
const OVERSCAN_ROWS = 5;
const MAX_RENDERED_ROWS = 20;

function createAudienceVirtualWindow(rows: AudienceRow[], scrollTop: number): AudienceVirtualWindow
{
	const maxStart = Math.max(0, rows.length - MAX_RENDERED_ROWS);
	const start = Math.min(maxStart, Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN_ROWS));
	const end = Math.min(rows.length, start + MAX_RENDERED_ROWS);

	return {
		rows: rows.slice(start, end),
		offsetTop: start * ROW_HEIGHT,
		offsetBottom: (rows.length - end) * ROW_HEIGHT,
	};
}

// @vue/component
export const MessageAudienceContent = defineComponent({
	name: 'MessageAudienceContent',
	components: { Loader, MessageAudienceRow },
	props: {
		dialogId: {
			type: String,
			required: true,
		},
		messageId: {
			type: Number,
			required: true,
		},
		adjustPopupFunction: {
			type: Function,
			required: true,
		},
	},
	emits: ['close', 'userSelect'],
	setup(): { serviceHolder: { service: AudienceTailService | null } }
	{
		return {
			serviceHolder: { service: null },
		};
	},
	data(): MessageAudienceContentState
	{
		return {
			rows: [],
			isLoading: false,
			isLoadingNextPage: false,
			needReload: false,
			pendingCloseWhenEmpty: false,
			hasError: false,
			paginationScrollOffset: 0,
			virtualScrollTop: 0,
			reloadAfterAudienceChange: null,
			storeUnsubscribe: null,
			lastReactionsCount: 0,
			isUnmounting: false,
		};
	},
	computed: {
		reactionsCount(): number
		{
			return this.$store.getters['messages/reactions/getTotalCountByMessageId'](this.messageId);
		},
		showLoader(): boolean
		{
			return this.isLoading && this.rows.length === 0;
		},
		showEmptyState(): boolean
		{
			return !this.isLoading && this.rows.length === 0;
		},
		// A failed refresh keeps the rows it already has: the message is shown only when there is
		// nothing on screen, and then it tells a broken request apart from an empty audience.
		emptyStateText(): string
		{
			return this.loc(this.hasError ? 'IM_MESSAGE_AUDIENCE_POPUP_ERROR' : 'IM_MESSAGE_AUDIENCE_POPUP_EMPTY');
		},
		virtualWindow(): AudienceVirtualWindow
		{
			return createAudienceVirtualWindow(this.rows, this.virtualScrollTop);
		},
	},
	created(): void
	{
		this.reloadAfterAudienceChange = Runtime.debounce(
			() => {
				if (!this.isUnmounting)
				{
					void this.reload({ closeWhenEmpty: true });
				}
			},
			AUDIENCE_RELOAD_DEBOUNCE_DELAY,
		) as DebouncedReload;
		this.lastReactionsCount = this.reactionsCount;
		this.storeUnsubscribe = this.$store.subscribe(this.handleStoreMutation);
		void this.reload();
	},
	beforeUnmount(): void
	{
		this.isUnmounting = true;
		this.storeUnsubscribe?.();
		this.storeUnsubscribe = null;
	},
	methods: {
		handleStoreMutation(mutation: StoreMutation): void
		{
			if (!Type.isString(mutation.type))
			{
				return;
			}

			// A read event of any other user arrives as one mutation for all the messages it viewed,
			// so the message is looked up in its ids; the audience of the message grows with every
			// such event, and the counter of the reactions it carries stays the same.
			if (mutation.type === VIEWS_MUTATION_TYPE)
			{
				if (this.isCurrentMessageViewed(mutation))
				{
					this.reloadAfterAudienceChange?.();
				}

				return;
			}

			if (!mutation.type.startsWith(REACTIONS_MUTATION_PREFIX))
			{
				return;
			}

			const payload = Type.isArray(mutation.payload) ? mutation.payload : [mutation.payload];
			const isCurrentMessageMutation = payload.some((item) => item?.messageId === this.messageId);
			const reactionsCount = this.reactionsCount;
			if (!isCurrentMessageMutation && reactionsCount === this.lastReactionsCount)
			{
				return;
			}

			this.lastReactionsCount = reactionsCount;
			this.reloadAfterAudienceChange?.();
		},
		isCurrentMessageViewed(mutation: StoreMutation): boolean
		{
			const ids = Type.isArray(mutation.payload) ? null : mutation.payload?.ids;

			return Type.isArray(ids) && ids.some((id) => Number(id) === this.messageId);
		},
		async reload(options: ReloadOptions = {}): Promise<void>
		{
			if (this.isLoading)
			{
				this.needReload = true;
				this.pendingCloseWhenEmpty = this.pendingCloseWhenEmpty || options.closeWhenEmpty === true;

				return;
			}

			this.isLoading = true;
			this.hasError = false;
			this.paginationScrollOffset = 0;

			const service = new MixedTailService({ includeReactions: this.reactionsCount > 0 });

			try
			{
				const rows = await service.loadFirstPage(this.messageId);
				this.serviceHolder.service = service;
				this.rows = rows;
			}
			catch
			{
				this.hasError = true;
			}

			this.isLoading = false;
			// The popup can be closed while the request is in flight: a queued reload would spend one
			// more request on nothing, and positioning would revive the unmounted popup instance.
			if (this.isUnmounting)
			{
				return;
			}

			if (this.needReload)
			{
				this.needReload = false;
				const closeWhenEmpty = this.pendingCloseWhenEmpty;
				this.pendingCloseWhenEmpty = false;

				await this.reload({ closeWhenEmpty });

				return;
			}

			if (options.closeWhenEmpty === true && !this.hasError && this.rows.length === 0)
			{
				this.$emit('close');

				return;
			}

			this.adjustPopup();
		},
		async handleScroll(event: Event): Promise<void>
		{
			const service = this.serviceHolder.service;
			const target = event.target as HTMLElement;
			this.virtualScrollTop = target.scrollTop;
			if (
				!service
				|| this.isLoading
				|| this.isLoadingNextPage
				|| !service.hasMoreItemsToLoad()
				|| !Utils.dom.isOneScreenRemaining(target)
			)
			{
				return;
			}

			this.isLoadingNextPage = true;
			try
			{
				const rows = await service.loadNextPage(this.messageId);
				if (this.serviceHolder.service !== service || this.isLoading)
				{
					return;
				}

				if (rows.length > 0)
				{
					this.rows.push(...rows);
					this.paginationScrollOffset = 0;
				}
				else if (service.hasMoreItemsToLoad())
				{
					// Keep the list off its physical bottom so another user scroll emits a new event.
					this.paginationScrollOffset++;
				}
			}
			catch
			{
				// The next scroll attempt will retry.
			}
			finally
			{
				this.isLoadingNextPage = false;
			}
		},
		handleUserSelect(): void
		{
			this.$emit('userSelect');
		},
		adjustPopup(): void
		{
			void this.$nextTick(() => {
				this.adjustPopupFunction();
			});
		},
		loc(phraseCode: string): string
		{
			return Loc.getMessage(phraseCode) ?? '';
		},
	},
	template: `
		<div class="bx-im-message-audience-popup__container bx-im-message-audience-popup__scope">
			<div class="bx-im-message-audience-popup__list" @scroll="handleScroll">
				<template v-if="!showLoader">
					<div
						v-if="virtualWindow.offsetTop > 0"
						:style="{ height: virtualWindow.offsetTop + 'px' }"
						aria-hidden="true"
					></div>
					<MessageAudienceRow
						v-for="row in virtualWindow.rows"
						:key="(row.reaction ? 'reaction-' : 'view-') + row.id"
						:row="row"
						:contextDialogId="dialogId"
						@select="handleUserSelect"
					/>
					<div
						v-if="virtualWindow.offsetBottom > 0"
						:style="{ height: virtualWindow.offsetBottom + 'px' }"
						aria-hidden="true"
					></div>
				</template>
				<div v-if="showLoader" class="bx-im-message-audience-popup__loader">
					<Loader />
				</div>
				<div v-else-if="showEmptyState" class="bx-im-message-audience-popup__empty">
					{{ emptyStateText }}
				</div>
				<div
					v-if="paginationScrollOffset > 0"
					:style="{ height: paginationScrollOffset + 'px' }"
					aria-hidden="true"
				></div>
			</div>
		</div>
	`,
});
