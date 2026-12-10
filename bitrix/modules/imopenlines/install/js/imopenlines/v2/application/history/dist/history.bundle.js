/* eslint-disable */
this.BX = this.BX || {};
this.BX.OpenLines = this.BX.OpenLines || {};
this.BX.OpenLines.v2 = this.BX.OpenLines.v2 || {};
(function (exports, main_core, im_v2_application_core, im_v2_css_tokens, im_v2_lib_logger, im_v2_lib_utils, imopenlines_v2_provider_service, imopenlines_v2_css_tokens, im_v2_component_dialog_chat, im_v2_const, im_v2_lib_theme, main_sidepanel, ui_iconSet_api_vue, im_v2_component_elements_avatar, im_v2_component_elements_chatTitle, im_v2_lib_opener, imopenlines_v2_component_voteHead) {
	'use strict';

	const ACTION_ICON_SIZE = 24;

	// @vue/component
	const LinesHistoryHeader = {
		name: 'LinesHistoryHeader',
		components: {
			ChatAvatar: im_v2_component_elements_avatar.ChatAvatar,
			ChatTitle: im_v2_component_elements_chatTitle.ChatTitle,
			VoteHeadDialog: imopenlines_v2_component_voteHead.VoteHeadDialog,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			sessionData: {
				type: Object,
				default: null
			}
		},
		data() {
			return {
				showVotePopup: false,
				voteRating: this.sessionData?.sessionVoteHead ?? 0,
				voteComment: this.sessionData?.sessionCommentHead ?? ''
			};
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			ActionIconSize: () => ACTION_ICON_SIZE,
			JoinIcon: () => ui_iconSet_api_vue.Outline.OPEN_CHAT,
			VoteIcon: () => ui_iconSet_api_vue.Outline.FAVORITE,
			canJoin() {
				return this.sessionData?.canJoin ?? false;
			},
			canVoteAsHead() {
				return this.sessionData?.canVoteAsHead ?? false;
			},
			sessionId() {
				return this.sessionData?.sessionId ?? 0;
			}
		},
		created() {
			this.voteBindElement = null;
		},
		methods: {
			onJoinClick() {
				const entityId = this.sessionData?.entityId ?? '';
				if (entityId === '') {
					return;
				}
				const dialogId = `imol|${entityId}`;
				im_v2_lib_opener.Opener.openNewTab(`${im_v2_const.Path.online}?${im_v2_const.GetParameter.openLines}=${encodeURIComponent(dialogId)}`);
				// an argument-less close targets the top slider — the history window itself
				main_sidepanel.SidePanel.Instance.close();
			},
			onVoteClick() {
				this.voteBindElement = this.$refs.voteButton;
				this.showVotePopup = true;
			},
			onCloseVotePopup() {
				this.showVotePopup = false;
			},
			onVoteSaved({
				rating,
				comment
			}) {
				this.voteRating = rating;
				this.voteComment = comment;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-imol-history-header">
			<div class="bx-imol-history-header__info">
				<ChatAvatar :avatarDialogId="dialogId" :size="AvatarSize.M" />
				<div class="bx-imol-history-header__title">
					<ChatTitle :dialogId="dialogId" :withLeftIcon="false" />
				</div>
			</div>
			<div class="bx-imol-history-header__actions">
				<span
					v-if="canVoteAsHead"
					ref="voteButton"
					class="bx-imol-history-header__action"
					:class="{ '--active': showVotePopup }"
					data-testid="history-header-vote-button"
					:title="loc('IMOL_HISTORY_VOTE_HEAD')"
					@click="onVoteClick"
				>
					<BIcon :name="VoteIcon" :size="ActionIconSize" />
				</span>
				<span
					v-if="canJoin"
					class="bx-imol-history-header__action"
					data-testid="history-header-join-button"
					:title="loc('IMOL_HISTORY_JOIN')"
					@click="onJoinClick"
				>
					<BIcon :name="JoinIcon" :size="ActionIconSize" />
				</span>
			</div>
			<VoteHeadDialog
				v-if="showVotePopup && sessionId > 0"
				:showPopup="showVotePopup"
				:bindElement="voteBindElement"
				:sessionId="sessionId"
				:rating="voteRating"
				:comment="voteComment"
				@close="onCloseVotePopup"
				@saved="onVoteSaved"
			/>
		</div>
	`
	};

	// @vue/component
	const LinesHistoryContent = {
		name: 'LinesHistoryContent',
		components: {
			ChatDialog: im_v2_component_dialog_chat.ChatDialog,
			LinesHistoryHeader
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			sessionData: {
				type: Object,
				default: null
			},
			loadMore: {
				type: Function,
				default: null
			},
			hasMoreHistory: {
				type: Boolean,
				default: false
			}
		},
		data() {
			return {
				showLoadingBar: false
			};
		},
		computed: {
			containerClasses() {
				const alignment = this.$store.getters['application/settings/get'](im_v2_const.Settings.appearance.alignment);
				return [`--${alignment}-align`];
			},
			backgroundStyle() {
				return im_v2_lib_theme.ThemeManager.getCurrentBackgroundStyle(this.dialogId);
			}
		},
		created() {
			this.loadingPage = false;
			this.canLoadMore = this.hasMoreHistory;
			this.bindEvents();
		},
		mounted() {
			this.getScrollManager()?.subscribe(im_v2_component_dialog_chat.ScrollManager.events.onScrollTriggerUp, this.onScrollTriggerUp);
		},
		beforeUnmount() {
			this.getScrollManager()?.unsubscribe(im_v2_component_dialog_chat.ScrollManager.events.onScrollTriggerUp, this.onScrollTriggerUp);
			this.unbindEvents();
		},
		methods: {
			getScrollManager() {
				return this.$refs.dialog?.getScrollManager();
			},
			// Native scroll-up loading is off (the synthetic chat has hasPrevPage forced off),
			// older pages come from the session-scoped endpoint instead.
			async onScrollTriggerUp() {
				const container = this.$refs.dialog?.getContainer();
				if (this.loadingPage || !this.canLoadMore || !this.loadMore || !container) {
					return;
				}
				this.loadingPage = true;
				try {
					const hasMorePages = await this.loadPageKeepingScrollPosition(container);
					// a failed request reports null: one network error must not turn paging off for good
					this.canLoadMore = hasMorePages ?? this.canLoadMore;
				} catch (error) {
					// paging has to survive the failure, the next scroll-up retries the same page
					im_v2_lib_logger.Logger.error('LinesHistoryContent: error loading a history page', error);
				} finally {
					this.loadingPage = false;
				}
			},
			async loadPageKeepingScrollPosition(container) {
				const oldHeight = container.scrollHeight - container.clientHeight;
				this.$refs.dialog?.showLoadingBar();
				try {
					return await this.loadMore();
				} finally {
					this.$refs.dialog?.hideLoadingBar();
					await this.$nextTick();
					this.getScrollManager()?.adjustScrollOnHistoryAddition(oldHeight);
				}
			},
			onShowLoadingBar(event) {
				if (event.getData().dialogId === this.dialogId) {
					this.showLoadingBar = true;
				}
			},
			onHideLoadingBar(event) {
				if (event.getData().dialogId === this.dialogId) {
					this.showLoadingBar = false;
				}
			},
			bindEvents() {
				this.getEmitter().subscribe(im_v2_const.EventType.dialog.showLoadingBar, this.onShowLoadingBar);
				this.getEmitter().subscribe(im_v2_const.EventType.dialog.hideLoadingBar, this.onHideLoadingBar);
			},
			unbindEvents() {
				this.getEmitter().unsubscribe(im_v2_const.EventType.dialog.showLoadingBar, this.onShowLoadingBar);
				this.getEmitter().unsubscribe(im_v2_const.EventType.dialog.hideLoadingBar, this.onHideLoadingBar);
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			}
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
	`
	};

	const APP_NAME = 'LinesHistoryApplication';
	const HISTORY_SLIDER_CONTAINER_CLASS = 'bx-imol-history-slider__root';
	const HISTORY_SLIDER_WIDTH = 900;
	const unloadSilently = historyService => {
		historyService?.unload().catch(error => {
			im_v2_lib_logger.Logger.error('LinesHistoryApplication: unloading the synthetic chat failed', error);
		});
	};
	class LinesHistoryApplication {
		bitrixVue = null;
		historyService = null;
		#destroyed = false;
		static openInSlider(historyId) {
			if (!im_v2_lib_utils.Utils.dialog.isLinesHistoryId(historyId)) {
				im_v2_lib_logger.Logger.error(`LinesHistoryApplication: "${historyId}" is not a session history id`);
				return;
			}
			const application = new LinesHistoryApplication();
			BX.SidePanel.Instance.open(`im:lines-history:${historyId}`, {
				width: HISTORY_SLIDER_WIDTH,
				allowChangeHistory: false,
				allowChangeTitle: false,
				cacheable: false,
				contentCallback: () => `<div class="${HISTORY_SLIDER_CONTAINER_CLASS}" style="height: 100%;"></div>`,
				events: {
					onOpenComplete: async event => {
						const slider = event.getSlider();
						const rootContainer = slider.getContentContainer().querySelector(`.${HISTORY_SLIDER_CONTAINER_CLASS}`);
						slider.showLoader();
						try {
							await application.render({
								rootContainer,
								historyId
							});
						} catch (error) {
							im_v2_lib_logger.Logger.error('LinesHistoryApplication: openInSlider mount failed', error);
							application.renderError(rootContainer);
						} finally {
							slider.closeLoader();
						}
					},
					onClose: () => {
						application.destroy();
					}
				}
			});
		}
		destroy() {
			this.#destroyed = true;
			this.bitrixVue?.unmount();
			this.bitrixVue = null;
			// drop the synthetic chat duplicate after the components stopped rendering it
			unloadSilently(this.historyService);
			this.historyService = null;
		}
		renderError(rootContainer) {
			if (!rootContainer) {
				return;
			}
			const errorNode = main_core.Tag.render`
			<div class="bx-imol-history-opener__empty">${main_core.Loc.getMessage('IMOL_HISTORY_LOAD_ERROR')}</div>
		`;
			main_core.Dom.clean(rootContainer);
			main_core.Dom.append(errorNode, rootContainer);
		}
		async render(payload) {
			const {
				rootContainer,
				historyId
			} = payload;
			if (!rootContainer) {
				return Promise.reject(new Error('LinesHistoryApplication: root container is required'));
			}

			// ready() resolves immediately if the host messenger already initialized Core
			await im_v2_application_core.Core.ready();
			// the slider can be closed while an await is pending
			if (this.#destroyed) {
				return Promise.resolve();
			}
			const historyService = new imopenlines_v2_provider_service.HistoryLoadService();
			const loadResult = await historyService.load(historyId);
			if (this.#destroyed) {
				unloadSilently(historyService);
				return Promise.resolve();
			}
			if (!loadResult) {
				this.renderError(rootContainer);
				return Promise.resolve();
			}
			this.historyService = historyService;
			return im_v2_application_core.Core.createVue(this, {
				name: APP_NAME,
				el: rootContainer,
				components: {
					LinesHistoryContent
				},
				data() {
					return {
						dialogId: loadResult.dialogId,
						sessionData: loadResult.sessionBlock,
						hasMoreHistory: loadResult.hasMoreHistory,
						loadMore: () => historyService.loadHistory()
					};
				},
				template: `
				<div class="bx-im-messenger__scope bx-imol-history-opener__container --ui-context-content-light">
					<LinesHistoryContent
						:dialogId="dialogId"
						:sessionData="sessionData"
						:loadMore="loadMore"
						:hasMoreHistory="hasMoreHistory"
					/>
				</div>
			`
			});
		}
	}

	exports.LinesHistoryApplication = LinesHistoryApplication;

})(this.BX.OpenLines.v2.Application = this.BX.OpenLines.v2.Application || {}, BX, BX.Messenger.v2.Application, BX.Messenger.v2.Css, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.OpenLines.v2.Provider.Service, BX.OpenLines.v2.Css, BX.Messenger.v2.Component.Dialog, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.SidePanel, BX.UI.IconSet, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Lib, BX.OpenLines.v2.Component);
//# sourceMappingURL=history.bundle.js.map
