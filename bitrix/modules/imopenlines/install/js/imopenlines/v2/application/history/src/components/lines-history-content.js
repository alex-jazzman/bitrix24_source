import { type EventEmitter, type BaseEvent } from 'main.core.events';

import { ChatDialog, ScrollManager } from 'im.v2.component.dialog.chat';
import { EventType, Settings } from 'im.v2.const';
import { Logger } from 'im.v2.lib.logger';
import { ThemeManager, type BackgroundStyle } from 'im.v2.lib.theme';

import { LinesHistoryHeader } from './lines-history-header';

import './css/lines-history-content.css';

// @vue/component
export const LinesHistoryContent = {
	name: 'LinesHistoryContent',
	components: { ChatDialog, LinesHistoryHeader },
	props:
	{
		dialogId: {
			type: String,
			required: true,
		},
		sessionData: {
			type: Object,
			default: null,
		},
		loadMore: {
			type: Function,
			default: null,
		},
		hasMoreHistory: {
			type: Boolean,
			default: false,
		},
	},
	data(): { showLoadingBar: boolean }
	{
		return {
			showLoadingBar: false,
		};
	},
	computed:
	{
		containerClasses(): string[]
		{
			const alignment = this.$store.getters['application/settings/get'](Settings.appearance.alignment);

			return [`--${alignment}-align`];
		},
		backgroundStyle(): BackgroundStyle
		{
			return ThemeManager.getCurrentBackgroundStyle(this.dialogId);
		},
	},
	created()
	{
		this.loadingPage = false;
		this.canLoadMore = this.hasMoreHistory;
		this.bindEvents();
	},
	mounted()
	{
		this.getScrollManager()?.subscribe(ScrollManager.events.onScrollTriggerUp, this.onScrollTriggerUp);
	},
	beforeUnmount()
	{
		this.getScrollManager()?.unsubscribe(ScrollManager.events.onScrollTriggerUp, this.onScrollTriggerUp);
		this.unbindEvents();
	},
	methods:
	{
		getScrollManager(): ?ScrollManager
		{
			return this.$refs.dialog?.getScrollManager();
		},
		// Native scroll-up loading is off (the synthetic chat has hasPrevPage forced off),
		// older pages come from the session-scoped endpoint instead.
		async onScrollTriggerUp(): Promise<void>
		{
			const container = this.$refs.dialog?.getContainer();
			if (this.loadingPage || !this.canLoadMore || !this.loadMore || !container)
			{
				return;
			}

			this.loadingPage = true;
			try
			{
				const hasMorePages = await this.loadPageKeepingScrollPosition(container);
				// a failed request reports null: one network error must not turn paging off for good
				this.canLoadMore = hasMorePages ?? this.canLoadMore;
			}
			catch (error)
			{
				// paging has to survive the failure, the next scroll-up retries the same page
				Logger.error('LinesHistoryContent: error loading a history page', error);
			}
			finally
			{
				this.loadingPage = false;
			}
		},
		async loadPageKeepingScrollPosition(container: HTMLElement): Promise<?boolean>
		{
			const oldHeight = container.scrollHeight - container.clientHeight;
			this.$refs.dialog?.showLoadingBar();
			try
			{
				return await this.loadMore();
			}
			finally
			{
				this.$refs.dialog?.hideLoadingBar();
				await this.$nextTick();
				this.getScrollManager()?.adjustScrollOnHistoryAddition(oldHeight);
			}
		},
		onShowLoadingBar(event: BaseEvent<{ dialogId: string }>)
		{
			if (event.getData().dialogId === this.dialogId)
			{
				this.showLoadingBar = true;
			}
		},
		onHideLoadingBar(event: BaseEvent<{ dialogId: string }>)
		{
			if (event.getData().dialogId === this.dialogId)
			{
				this.showLoadingBar = false;
			}
		},
		bindEvents()
		{
			this.getEmitter().subscribe(EventType.dialog.showLoadingBar, this.onShowLoadingBar);
			this.getEmitter().subscribe(EventType.dialog.hideLoadingBar, this.onHideLoadingBar);
		},
		unbindEvents()
		{
			this.getEmitter().unsubscribe(EventType.dialog.showLoadingBar, this.onShowLoadingBar);
			this.getEmitter().unsubscribe(EventType.dialog.hideLoadingBar, this.onHideLoadingBar);
		},
		getEmitter(): EventEmitter
		{
			return this.$Bitrix.eventEmitter;
		},
	},
	// `bx-im-content-chat__container` is the alignment contract of the `im` message list, not decoration.
	// `type` on the loading bar transition: its keyframes are infinite, so Vue would otherwise wait
	// for an animationend that never fires.
	template: `
		<div
			class="bx-im-content-chat__container bx-imol-history-content"
			:class="containerClasses"
			:style="backgroundStyle"
		>
			<div class="bx-imol-history-content__body">
				<LinesHistoryHeader :dialogId="dialogId" :sessionData="sessionData" :key="dialogId" />
				<div class="bx-imol-history-content__dialog-container">
					<Transition name="bx-imol-history-loading-bar-transition" type="transition">
						<div v-if="showLoadingBar" class="bx-imol-history-content__loading-bar"></div>
					</Transition>
					<div class="bx-imol-history-content__dialog">
						<ChatDialog
							ref="dialog"
							:dialogId="dialogId"
							:key="dialogId"
							:saveScrollOnExit="false"
							:reloadOnExit="false"
						/>
					</div>
				</div>
			</div>
		</div>
	`,
};
