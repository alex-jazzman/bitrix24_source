import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { Illustration as UiIllustration, IllustrationName } from 'ui.system.illustration.vue';

import { FadeAnimation } from 'im.v2.component.animation';
import { ChatButton, ButtonColor, ButtonSize } from 'im.v2.component.elements.button';
import { Loader, Spinner, SpinnerSize } from 'im.v2.component.elements.loader';
import { EventType, SidebarDetailBlock } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { Logger } from 'im.v2.lib.logger';
import { Notifier } from 'im.v2.lib.notifier';
import { ThreadListService } from 'im.v2.provider.service.thread-list';

import { DetailEmptyState } from '../../elements/detail-empty-state/detail-empty-state';
import { DetailHeader } from '../../elements/detail-header/detail-header';
import { ThreadItem } from './thread-item';

import './css/thread-panel.css';

import type { JsonObject } from 'main.core';
import type { EventEmitter } from 'main.core.events';
import type { ImModelChat, ImModelSidebarThreadItem } from 'im.v2.model';
import { type MutationPayload } from 'ui.vue3.vuex';

const EMPTY_STATE_ILLUSTRATION_SIZE = 96;
const ACTION_ICON_SIZE = 24;
// How long the check mark of the success phase holds before the button settles into its disabled look
const READ_ALL_SUCCESS_DURATION = 1200;
const READ_ALL_FADE_DURATION = 200;
const LIVE_REFRESH_DELAY = 300;

// @vue/component
export const ThreadPanel = {
	name: 'SidebarThreadPanel',
	components: {
		BIcon,
		ChatButton,
		DetailEmptyState,
		DetailHeader,
		FadeAnimation,
		Loader,
		Spinner,
		ThreadItem,
		UiIllustration,
	},
	props:
	{
		dialogId: {
			type: String,
			required: true,
		},
		secondLevel: {
			type: Boolean,
			default: false,
		},
	},
	data(): JsonObject
	{
		return {
			isLoading: false,
			hasLoadError: false,
			isReadingAll: false,
			readAllSucceeded: false,
		};
	},
	setup(): Object
	{
		return {
			ButtonColor,
			ButtonSize,
			IllustrationName,
			Outline,
			SidebarDetailBlock,
			SpinnerSize,
			EMPTY_STATE_ILLUSTRATION_SIZE,
			ACTION_ICON_SIZE,
			READ_ALL_FADE_DURATION,
		};
	},
	computed:
	{
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
		chatId(): number
		{
			return this.dialog.chatId;
		},
		threads(): ImModelSidebarThreadItem[]
		{
			return this.$store.getters['sidebar/threads/get'](this.chatId);
		},
		hasNextPage(): boolean
		{
			return this.$store.getters['sidebar/threads/hasNextPage'](this.chatId);
		},
		panelInited(): boolean
		{
			return this.$store.getters['sidebar/threads/isInited'](this.chatId);
		},
		hasUnreadThreads(): boolean
		{
			const threadChatIds = this.$store.getters['counters/getThreadChildrenIds'](this.chatId);

			return threadChatIds.some((chatId: number) => {
				return this.$store.getters['counters/getCounterByChatId'](chatId) > 0
					|| this.$store.getters['counters/getUnreadStatus'](chatId);
			});
		},
		// AC-025: the empty state replaces the list, so it waits for the first page to land
		showEmptyState(): boolean
		{
			return this.panelInited && !this.hasLoadError && this.threads.length === 0;
		},
		// AC-027: no action over an empty list, and none to perform when nothing is unread
		showReadAll(): boolean
		{
			return this.threads.length > 0;
		},
		isReadAllDisabled(): boolean
		{
			return this.isReadingAll || !this.hasUnreadThreads;
		},
	},
	watch:
	{
		dialogId()
		{
			this.resetLiveRefreshState();
			this.service = new ThreadListService({ dialogId: this.dialogId });
			void this.refresh();
		},
	},
	created()
	{
		this.service = new ThreadListService({ dialogId: this.dialogId });
		this.unsubscribeStore = null;
		this.liveRefreshTimer = null;
		this.liveRefreshInProgress = false;
		this.liveRefreshPending = false;
		this.liveRefreshGeneration = 0;
		this.liveUpdatesActive = false;
	},
	// The panel is kept alive by the sidebar, so a re-entry runs no created(): every entry refreshes here
	// instead. Both mount and re-entry pass through, so the first page is requested exactly once.
	activated()
	{
		this.startLiveUpdates();
		void this.refresh();
	},
	deactivated()
	{
		this.stopLiveUpdates();
	},
	beforeUnmount()
	{
		this.stopLiveUpdates();
		clearTimeout(this.successTimeout);
	},
	methods:
	{
		async refresh()
		{
			this.hasLoadError = false;
			this.isReadingAll = false;
			this.stopSuccessPhase();
			await this.loadPage(() => this.service.reloadFirstPage());
		},
		async loadFirstPage()
		{
			if (this.panelInited || this.isLoading)
			{
				return;
			}

			await this.loadPage(() => this.service.loadFirstPage());
		},
		async loadNextPage()
		{
			await this.loadPage(() => this.service.loadNextPage());
		},
		async loadPage(request: () => Promise)
		{
			this.isLoading = true;
			this.hasLoadError = false;
			try
			{
				await request();
			}
			catch (error)
			{
				Logger.warn('SidebarThreadPanel: thread list request error', error);
				this.hasLoadError = true;
			}
			finally
			{
				this.isLoading = false;
			}
		},
		startLiveUpdates()
		{
			if (this.liveUpdatesActive)
			{
				return;
			}

			this.liveUpdatesActive = true;
			this.liveRefreshGeneration++;
			this.unsubscribeStore = this.$store.subscribe(this.onStoreMutation);
		},
		stopLiveUpdates()
		{
			this.liveUpdatesActive = false;
			this.unsubscribeStore?.();
			this.unsubscribeStore = null;
			this.resetLiveRefreshState();
		},
		resetLiveRefreshState()
		{
			clearTimeout(this.liveRefreshTimer);
			this.liveRefreshTimer = null;
			this.liveRefreshPending = false;
			this.liveRefreshInProgress = false;
			this.liveRefreshGeneration++;
		},
		onStoreMutation(mutation: MutationPayload)
		{
			if (this.isLiveUpdateMutation(mutation))
			{
				this.scheduleLiveRefresh();
			}
		},
		isLiveUpdateMutation({ type, payload }: MutationPayload): boolean
		{
			if (type === 'messages/comments/set')
			{
				const comments = Array.isArray(payload) ? payload : [payload];

				return comments.some(({ chatId, messageId }) => {
					const rootMessage = this.$store.getters['messages/getById'](messageId);

					return this.isThreadChat(chatId) || rootMessage?.chatId === this.chatId;
				});
			}

			if (type === 'counters/setCounters')
			{
				return payload.some(({ chatId }) => this.isThreadChat(chatId));
			}

			if (['counters/setCounter', 'counters/setUnreadStatus', 'counters/setMuteStatus'].includes(type))
			{
				return this.isThreadChat(payload.chatId);
			}

			if (type === 'counters/delete')
			{
				return this.isThreadChat(payload);
			}

			return false;
		},
		isThreadChat(chatId: number): boolean
		{
			const threadChat = this.$store.getters['chats/getByChatId'](chatId);
			const threadChatIds = this.$store.getters['counters/getThreadChildrenIds'](this.chatId);

			return threadChat?.parentChatId === this.chatId
				|| threadChatIds.includes(chatId)
				|| this.threads.some((thread) => thread.chatId === chatId)
			;
		},
		scheduleLiveRefresh()
		{
			if (!this.liveUpdatesActive)
			{
				return;
			}

			if (this.liveRefreshInProgress)
			{
				this.liveRefreshPending = true;

				return;
			}

			clearTimeout(this.liveRefreshTimer);
			this.liveRefreshTimer = setTimeout(() => {
				this.liveRefreshTimer = null;
				void this.refreshFromLiveUpdate();
			}, LIVE_REFRESH_DELAY);
		},
		async refreshFromLiveUpdate()
		{
			if (!this.liveUpdatesActive || this.liveRefreshInProgress)
			{
				this.liveRefreshPending = this.liveUpdatesActive;

				return;
			}

			const generation = this.liveRefreshGeneration;
			this.liveRefreshInProgress = true;
			try
			{
				await this.service.refreshLoadedPages();
			}
			catch (error)
			{
				if (generation === this.liveRefreshGeneration)
				{
					Logger.warn('SidebarThreadPanel: live thread list refresh error', error);
				}
			}
			finally
			{
				if (generation === this.liveRefreshGeneration)
				{
					this.liveRefreshInProgress = false;
					if (this.liveRefreshPending)
					{
						this.liveRefreshPending = false;
						this.scheduleLiveRefresh();
					}
				}
			}
		},
		// Retry re-requests the page that failed: an inited panel means the first page did land, so
		// only a next page could have failed after it.
		async onRetryClick()
		{
			if (this.panelInited)
			{
				await this.loadNextPage();

				return;
			}

			await this.loadPage(() => this.service.loadFirstPage());
		},
		needToLoadNextPage(event: Event): boolean
		{
			const target = event.target;
			const isAtThreshold = target.scrollTop + target.clientHeight >= target.scrollHeight - target.clientHeight;

			return isAtThreshold && this.hasNextPage;
		},
		async onScroll(event: Event)
		{
			if (this.isLoading || this.hasLoadError || !this.needToLoadNextPage(event))
			{
				return;
			}

			await this.loadNextPage();
		},
		async onReadAllClick()
		{
			if (this.isReadAllDisabled)
			{
				return;
			}

			this.isReadingAll = true;
			try
			{
				await this.service.readAll();
				this.startSuccessPhase();
			}
			catch (error)
			{
				// The service has already rolled the counters back, so the indicators return by themselves
				Logger.warn('SidebarThreadPanel: read all threads error', error);
				Notifier.onDefaultError();
			}
			finally
			{
				this.isReadingAll = false;
			}
		},
		// The counters are already at zero by the time the check mark appears, so the button is disabled
		// underneath it: dropping the mark cross-fades it into the dimmed glyph of that state.
		startSuccessPhase()
		{
			clearTimeout(this.successTimeout);
			this.readAllSucceeded = true;
			this.successTimeout = setTimeout(() => {
				this.readAllSucceeded = false;
			}, READ_ALL_SUCCESS_DURATION);
		},
		stopSuccessPhase()
		{
			clearTimeout(this.successTimeout);
			this.readAllSucceeded = false;
		},
		// AC-027a: the thread opens inside the sidebar, as the next panel of the same second level. Coming
		// back re-enters this panel, and the list is asked for again - reading the thread has just changed
		// the order the server keeps it in.
		onThreadClick(thread: ImModelSidebarThreadItem)
		{
			Analytics.getInstance().thread.onOpenFromThreadList();

			// the list stays underneath: it is where the chevron of the thread goes back to. Every other
			// way into a thread takes the sidebar over instead and closes it by the cross
			this.getEmitter().emit(EventType.sidebar.open, {
				panel: SidebarDetailBlock.threadDetail,
				dialogId: this.dialogId,
				entityId: String(thread.parentMessageId),
				overCurrentPanel: true,
			});
		},
		onBackClick()
		{
			this.getEmitter().emit(EventType.sidebar.close, { panel: SidebarDetailBlock.thread });
		},
		getEmitter(): EventEmitter
		{
			return this.$Bitrix.eventEmitter;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-im-sidebar-thread-detail__scope" data-testid="im-sidebar-thread-panel">
			<DetailHeader
				:dialogId="dialogId"
				:title="loc('IM_SIDEBAR_THREAD_LIST_DETAIL_TITLE')"
				:secondLevel="secondLevel"
				@back="onBackClick"
			>
				<template #action>
					<button
						v-if="showReadAll"
						class="bx-im-sidebar-thread-detail__read-all"
						:class="{ '--disabled': isReadAllDisabled }"
						:title="loc('IM_SIDEBAR_THREAD_LIST_READ_ALL')"
						:disabled="isReadAllDisabled"
						data-testid="im-sidebar-thread-read-all-btn"
						@click="onReadAllClick"
					>
						<FadeAnimation :duration="READ_ALL_FADE_DURATION">
							<Spinner
								v-if="isReadingAll"
								class="bx-im-sidebar-thread-detail__read-all-face"
								:size="SpinnerSize.XS"
							/>
							<BIcon
								v-else-if="readAllSucceeded"
								class="bx-im-sidebar-thread-detail__read-all-face --success"
								:name="Outline.CHECK_L"
								:size="ACTION_ICON_SIZE"
							/>
							<BIcon
								v-else
								class="bx-im-sidebar-thread-detail__read-all-face"
								:name="Outline.CHATS_WITH_CHECK"
								:size="ACTION_ICON_SIZE"
							/>
						</FadeAnimation>
					</button>
				</template>
			</DetailHeader>
			<div class="bx-im-sidebar-detail__container bx-im-sidebar-thread-detail__container" @scroll="onScroll">
				<ThreadItem
					v-for="thread in threads"
					:key="thread.chatId"
					:item="thread"
					@click="onThreadClick(thread)"
				/>
				<div
					v-if="showEmptyState"
					class="bx-im-sidebar-thread-detail__empty-state"
					data-testid="im-sidebar-thread-empty-state"
				>
					<UiIllustration :name="IllustrationName.SEARCH" :size="EMPTY_STATE_ILLUSTRATION_SIZE" />
					<div class="bx-im-sidebar-thread-detail__empty-text-group">
						<div class="bx-im-sidebar-thread-detail__empty-title">
							{{ loc('IM_SIDEBAR_THREAD_LIST_EMPTY_TITLE') }}
						</div>
						<div class="bx-im-sidebar-thread-detail__empty-text">
							{{ loc('IM_SIDEBAR_THREAD_LIST_EMPTY_TEXT') }}
						</div>
					</div>
				</div>
				<Loader v-if="isLoading" class="bx-im-sidebar-detail__loader-container" />
				<div
					v-else-if="hasLoadError"
					class="bx-im-sidebar-thread-detail__error"
					data-testid="im-sidebar-thread-error"
					role="alert"
				>
					<DetailEmptyState
						:title="loc('IM_SIDEBAR_THREAD_LIST_LOAD_ERROR')"
						:iconType="SidebarDetailBlock.messageSearch"
					/>
					<ChatButton
						:text="loc('IM_SIDEBAR_THREAD_LIST_LOAD_ERROR_RETRY')"
						:size="ButtonSize.M"
						:color="ButtonColor.PrimaryBorder"
						:isRounded="true"
						:isUppercase="false"
						data-testid="im-sidebar-thread-retry-btn"
						@click="onRetryClick"
					/>
				</div>
			</div>
		</div>
	`,
};
