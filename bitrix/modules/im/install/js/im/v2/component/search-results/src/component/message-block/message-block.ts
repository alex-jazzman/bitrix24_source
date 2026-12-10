import { Runtime, Type } from 'main.core';
import { defineComponent, type PropType } from 'ui.vue3';

import {
	getSearchGroupId,
	getSearchOptionId,
	NavigationSection,
	type NavigationDescriptor,
	SEARCH_DEBOUNCE_MS,
} from 'im.v2.component.search';
import { type RunActionError } from 'im.v2.lib.rest';
import { type ImModelLayout } from 'im.v2.model';
import {
	type MessageSearchItem,
	MessageSearchService,
	type MessageSearchSort,
} from 'im.v2.provider.service.message-search';

import { MESSAGE_PORTION_SIZE, MESSAGES_GROUP_ID, MessageSearchSortType } from '../../const/const';
import { announcePortion } from '../../lib/announce-portion/announce-portion';
import { getMessageSearchMinSize } from '../../lib/message-search-min-size/message-search-min-size';
import { mergeMessageItems } from '../../lib/merge-message-items/merge-message-items';
import { openMessageItem } from '../../lib/open-message-item/open-message-item';
import { getQueryLength } from '../../lib/query-length/query-length';
import { MessageItem } from '../message-item/message-item';
import { MessageSkeleton } from '../message-skeleton/message-skeleton';

import './message-block.css';

// The only state of the block the user can act on: everything that failed for a reason worth retrying.
const BLOCK_ERROR = 'ERR_009';

// Answers API-01 gives when the client asked for something it holds itself. Such an answer means a
// client defect and not a refusing service, so the block stays empty instead of showing ERR-009.
const VALIDATION_ERROR_CODES = new Set([
	'SEARCH_QUERY_TOO_SHORT',
	'SEARCH_QUERY_TOO_LONG',
	'SEARCH_WRONG_SORT',
]);

const FIRST_PORTION_SKELETON_ROWS = 3;
const NEXT_PORTION_SKELETON_ROWS = 1;

type RequestToken = {
	query: string,
	sort: MessageSearchSort,
	seq: number,
};

type MessageBlockSetup = {
	service: MessageSearchService,
	seenIds: Set<number>,
	requestToken: RequestToken,
	runDebouncedSearch: ((token: RequestToken) => void) | null,
};

type MessageBlockData = {
	items: MessageSearchItem[],
	nextOffset: number,
	lastOffset: number,
	hasNextPage: boolean,
	isAnswered: boolean,
	isLoading: boolean,
	isLoadingMore: boolean,
	error: string | null,
};

const toBlockError = (errors: RunActionError[]): string | null => {
	const code = Type.isArrayFilled<RunActionError>(errors) ? String(errors[0].code) : '';

	return VALIDATION_ERROR_CODES.has(code) ? null : BLOCK_ERROR;
};

// @vue/component
export const MessageBlock = defineComponent({
	name: 'MessageBlock',
	components: { MessageItem, MessageSkeleton },
	props: {
		query: {
			type: String,
			required: true,
		},
		// Sort of the output, picked in the header of the section. The header stands outside the listbox and
		// is rendered by the layer, so the switcher and the value it shows belong to the layer as well.
		sort: {
			type: String as PropType<MessageSearchSort>,
			default: MessageSearchSortType.relevance,
		},
		// Place of the block in the traversal order of the composite results. The cursor belongs to the
		// layer in every mode: this block subscribes to no key channel and holds no cursor of its own, so a
		// single Enter can never be answered twice.
		navIndexBase: {
			type: Number,
			default: 0,
		},
		activeNavIndex: {
			type: Number as PropType<number | null>,
			default: null,
		},
		isCursorVisible: {
			type: Boolean,
			default: false,
		},
		// Set while the listbox of the composite results belongs to the layer: the ids of the options are
		// resolved by the input against that listbox, so they are built from the id of its search area.
		searchAreaId: {
			type: String as PropType<string | null>,
			default: null,
		},
		// Id of the title of the group, rendered by the layer: the block never renders a section title of its
		// own, so its group is named by the node the user actually sees.
		groupTitleId: {
			type: String as PropType<string | null>,
			default: null,
		},
		// Layout the results are open in, handed down by the mount point. A row opens the chat of the found
		// message in it, so the left column stays in the section the user searched from. Null keeps the
		// former route, where the type of the chat picks the section.
		openLayout: {
			type: Object as PropType<ImModelLayout | null>,
			default: null,
		},
	},
	emits: ['resultCount', 'navigationOrder', 'errorCode'],
	setup(): MessageBlockSetup
	{
		return {
			// None of these take part in the render, and the transport carries private fields the
			// reactive proxy would break on.
			service: new MessageSearchService(),
			seenIds: new Set<number>(),
			requestToken: { query: '', sort: MessageSearchSortType.relevance, seq: 0 },
			runDebouncedSearch: null,
		};
	},
	data(): MessageBlockData
	{
		return {
			items: [],
			nextOffset: 0,
			lastOffset: 0,
			hasNextPage: false,
			isAnswered: false,
			isLoading: false,
			isLoadingMore: false,
			error: null,
		};
	},
	computed: {
		// AC-009 (Q-5): only an arrived empty answer takes the block off the screen. While the request is in
		// flight the block keeps its indicator, so crossing the threshold changes the state once instead of
		// drawing the section just to hide it a moment later. The layer reads the same rule off the
		// published count and takes the header of the section away at the same moment.
		isVisible(): boolean
		{
			return this.error !== null || this.items.length > 0 || !this.isAnswered;
		},
		skeletonRowCount(): number
		{
			if (this.isLoading)
			{
				return FIRST_PORTION_SKELETON_ROWS;
			}

			return this.isLoadingMore && this.error === null ? NEXT_PORTION_SKELETON_ROWS : 0;
		},
		withAriaNavigation(): boolean
		{
			return Type.isStringFilled(this.searchAreaId);
		},
		groupId(): string | null
		{
			return this.withAriaNavigation ? getSearchGroupId(this.searchAreaId as string, MESSAGES_GROUP_ID) : null;
		},
		// The rows of this block as one section of the order the layer walks. The messageId stands in the
		// field of the dialogId: the section leads the pair, so it can never collide with a chat row.
		navigationOrder(): NavigationDescriptor[]
		{
			return this.items.map((item: MessageSearchItem) => ({
				section: NavigationSection.message,
				dialogId: String(item.messageId),
			}));
		},
	},
	watch: {
		query()
		{
			this.startSearch();
		},
		sort()
		{
			this.startSearch();
		},
		navigationOrder(order: NavigationDescriptor[])
		{
			this.$emit('navigationOrder', order);
		},
		// The panel of ERR-009 carries the retry, and a control inside a listbox is what the role forbids:
		// the panel is drawn by the layer, outside the listbox, and the block only says what state it is in.
		error(error: string | null)
		{
			this.$emit('errorCode', error);
		},
	},
	created(): void
	{
		this.runDebouncedSearch = Runtime.debounce(
			this.loadFirstPortion,
			SEARCH_DEBOUNCE_MS,
			this,
		) as (token: RequestToken) => void;
		// The block is mounted anew with every entry into the composite mode, and the order it published
		// before is still held by the layer: an empty contribution takes those rows out of the walk.
		this.$emit('navigationOrder', this.navigationOrder);
		this.startSearch();
	},
	beforeUnmount(): void
	{
		// A debounce already scheduled outlives the component: the bumped token makes it and any answer
		// still in flight stale, so nothing lands on a block that is gone.
		this.requestToken = { ...this.requestToken, seq: this.requestToken.seq + 1 };
		this.runDebouncedSearch = null;
	},
	methods: {
		// Nothing else happens to the block behind a pick: the query, the sort, the collected portions and
		// the scroll stay where they are, and the search is never closed - that is what makes the way back
		// to the output a no-op (AC-005). The event is not republished upwards either: the containers
		// answer it by opening the chat of their own section without any message context.
		onOpenItem(item: MessageSearchItem): void
		{
			void openMessageItem(item, this.openLayout);
		},
		/**
		 * Public: the cursor over the composite results belongs to the layer, so its Enter opens the row
		 * through the block that owns it - the same rule the chats block follows. The index is the published
		 * one, counted over the whole results; an index of another block finds no row here and opens nothing.
		 */
		openItemByNavIndex(navIndex: number): void
		{
			const item = this.items[navIndex - this.navIndexBase];
			if (item)
			{
				this.onOpenItem(item);
			}
		},
		isItemActive(itemIndex: number): boolean
		{
			return this.isCursorVisible && this.getNavIndex(itemIndex) === this.activeNavIndex;
		},
		getNavIndex(itemIndex: number): number
		{
			return this.navIndexBase + itemIndex;
		},
		getOptionId(item: MessageSearchItem, itemIndex: number): string | null
		{
			if (!this.withAriaNavigation)
			{
				return null;
			}

			return getSearchOptionId(
				this.searchAreaId as string,
				this.getNavIndex(itemIndex),
				String(item.messageId),
			);
		},
		loadNextPage(): void
		{
			if (this.isLoading || this.isLoadingMore || !this.hasNextPage || this.error !== null)
			{
				return;
			}

			this.isLoadingMore = true;
			void this.fetchPortion(this.requestToken, this.nextOffset);
		},
		/**
		 * Public: the panel of ERR-009 is drawn by the layer, outside the listbox, so its button reaches the
		 * portion that failed through here. The offset is the one the block kept, and a block with no error
		 * asks for nothing.
		 */
		retry(): void
		{
			if (this.error === null)
			{
				return;
			}

			this.error = null;
			if (this.lastOffset === 0)
			{
				this.isLoading = true;
			}
			else
			{
				this.isLoadingMore = true;
			}

			void this.fetchPortion(this.requestToken, this.lastOffset);
		},
		startSearch(): void
		{
			this.requestToken = { query: this.query, sort: this.sort, seq: this.requestToken.seq + 1 };
			this.seenIds = new Set<number>();
			this.items = [];
			this.nextOffset = 0;
			this.lastOffset = 0;
			this.hasNextPage = false;
			this.isAnswered = false;
			this.error = null;
			this.isLoadingMore = false;
			// The layer sums the blocks up by this value, and a count left from the previous query would
			// pass for an answer to the current one.
			this.$emit('resultCount', null);

			if (getQueryLength(this.query) < getMessageSearchMinSize())
			{
				this.isLoading = false;

				return;
			}

			this.isLoading = true;
			this.runDebouncedSearch?.(this.requestToken);
		},
		loadFirstPortion(token: RequestToken): void
		{
			void this.fetchPortion(token, 0);
		},
		async fetchPortion(token: RequestToken, offset: number): Promise<void>
		{
			if (this.isStale(token))
			{
				return;
			}

			this.lastOffset = offset;

			try
			{
				const portion = await this.service.search({
					query: token.query,
					sort: token.sort,
					offset,
					limit: MESSAGE_PORTION_SIZE,
				});

				if (this.isStale(token))
				{
					return;
				}

				// The authors reach the store only behind that check: the rows of an answer the user has
				// already typed past are never drawn, so writing their users into the model is pure waste.
				await this.service.addUsersToModel(portion.users);

				if (this.isStale(token))
				{
					return;
				}

				const arrivedItems = mergeMessageItems(this.seenIds, portion.messages);

				this.items = [...this.items, ...arrivedItems];
				this.nextOffset = portion.nextOffset;
				// An offset that stands still ends the output as surely as a missing next page: the rule for
				// an output shorter than the scroll area would otherwise ask for the same portion forever.
				this.hasNextPage = portion.hasNextPage && portion.nextOffset > offset;
				this.isAnswered = true;
				this.stopLoaders();
				this.$emit('resultCount', this.items.length);

				// The first portion is the whole screen and is read out on its own; every one after it is
				// appended below the fold, where nothing tells a screen reader that anything arrived.
				if (offset > 0)
				{
					announcePortion(arrivedItems.length);
				}
			}
			catch (errors)
			{
				if (this.isStale(token))
				{
					return;
				}

				this.error = toBlockError(errors as RunActionError[]);
				// A validation refusal shows no ERR-009, so there is no retry button either: the portion
				// has to become terminal and the section has to answer with what it holds. Otherwise the
				// loaders are off while `hasNextPage` is untouched and the count stays unpublished - the
				// rule for output shorter than the scroll area asks for the same portion forever, the
				// section keeps its header over nothing, and the shared empty state never appears.
				if (this.error === null)
				{
					this.hasNextPage = false;
					this.isAnswered = true;
					this.$emit('resultCount', this.items.length);
				}

				this.stopLoaders();
			}
		},
		stopLoaders(): void
		{
			this.isLoading = false;
			this.isLoadingMore = false;
		},
		isStale(token: RequestToken): boolean
		{
			return token.seq !== this.requestToken.seq;
		},
	},
	template: `
		<div
			v-if="isVisible"
			class="bx-im-search-results__block --messages"
			:id="groupId"
			:role="withAriaNavigation ? 'group' : null"
			:aria-labelledby="groupTitleId"
			data-testid="im-search-results-message-block"
		>
			<div class="bx-im-search-results-message-block__list">
				<MessageItem
					v-for="(item, index) in items"
					:key="item.messageId"
					:item="item"
					:navIndex="getNavIndex(index)"
					:active="isItemActive(index)"
					:id="getOptionId(item, index)"
					:role="withAriaNavigation ? 'option' : null"
					:aria-selected="withAriaNavigation ? isItemActive(index) : null"
					@openItem="onOpenItem"
				/>
				<MessageSkeleton v-for="row in skeletonRowCount" :key="row"/>
			</div>
		</div>
	`,
});
