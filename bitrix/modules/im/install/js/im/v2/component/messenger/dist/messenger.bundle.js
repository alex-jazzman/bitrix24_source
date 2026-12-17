/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core_events, planner, ui_designTokens, ui_fontawesome4, ui_fonts_opensans, ui_vue3, im_integration_viewer, im_v2_component_list_navigator, im_v2_component_content_openlines, im_v2_component_playerBar, im_v2_const, im_v2_css_classes, im_v2_css_icons, im_v2_css_tokens, im_v2_lib_a11y, im_v2_lib_bulkActions, im_v2_lib_counter, im_v2_lib_desktop, im_v2_lib_escManager, im_v2_lib_feature, im_v2_lib_folder, im_v2_lib_init, im_v2_lib_layout, im_v2_lib_logger, im_v2_lib_pageContext, im_v2_lib_playback, im_v2_lib_router, im_v2_lib_theme, im_v2_component_desktop_modeSelectionBanner, im_v2_lib_analytics, im_v2_lib_desktopApi, im_v2_lib_promo, im_public, main_core, main_sidepanel, im_v2_lib_slider, ui_iconSet_api_vue, ui_iconSet_outline, ui_system_typography_vue, ui_vue3_components_button, im_v2_component_elements_popup, im_v2_application_core, im_v2_provider_service_folder, im_v2_component_elements_bitrixGptAgentPromo, main_popup, ui_a11y, im_v2_lib_notifier, ui_buttons, ui_system_dialog, ui_system_menu, im_v2_lib_menu, ui_cnt, ui_vue3_components_counter, ui_iconSet_solid, ui_system_highlighter, ui_iconSet_api_core, im_v2_component_content_chat, im_v2_component_content_chatForms_forms, im_v2_component_content_folderForms, im_v2_component_content_market, im_v2_component_content_notification, im_v2_component_content_openlinesV2, im_v2_component_content_settings, im_v2_component_list_container_channel, im_v2_component_list_container_collab, im_v2_component_list_container_aiAssistant, im_v2_component_list_container_meeting, im_v2_component_list_container_openline, im_v2_component_list_container_recent, im_v2_component_list_container_task, im_v2_component_list_container_folder, im_v2_component_list_container_vibecodeApp) {
	'use strict';

	// @vue/component
	const DesktopOverlay = {
		name: 'DesktopOverlay',
		components: {
			DesktopModeSelectionBanner: im_v2_component_desktop_modeSelectionBanner.DesktopModeSelectionBanner
		},
		data() {
			return {
				isBannerVisible: false
			};
		},
		computed: {
			shouldShowBanner() {
				const promoManager = im_v2_lib_promo.PromoManager.getInstance();
				const needToShow = promoManager.needToShow(im_v2_const.PromoId.desktopModeSelection);
				return needToShow && im_v2_lib_desktopApi.DesktopApi.isChatWindow();
			}
		},
		created() {
			this.isBannerVisible = this.shouldShowBanner;
			if (this.isBannerVisible) {
				im_v2_lib_analytics.Analytics.getInstance().desktopMode.onBannerShow();
			}
		},
		methods: {
			onCloseBanner() {
				this.isBannerVisible = false;
			}
		},
		template: `
		<DesktopModeSelectionBanner v-if="isBannerVisible" @close="onCloseBanner" />
	`
	};

	const QUEUE_EXTENSIONS = ['ui.banner-dispatcher', 'ui.auto-launch'];
	const RequestState = {
		idle: 'idle',
		loading: 'loading',
		queued: 'queued',
		running: 'running',
		finished: 'finished',
		cancelled: 'cancelled'
	};

	// One hint of the panel and its slot in the common queue: the queue hands the slot over once, and the
	// hint holds it until it is done, so two hints of the panel never come out over each other.
	class QueuedLauncher {
		#queueId;
		#state = RequestState.idle;
		// ui.banner-dispatcher keeps the queued callback for the life of the page, so the hint is let go once over
		#show = null;
		#onDone = null;
		#autoLauncher = null;
		constructor(queueId) {
			this.#queueId = queueId;
		}
		async request(show) {
			if (this.#state !== RequestState.idle) {
				return;
			}
			this.#state = RequestState.loading;
			this.#show = show;
			try {
				const {
					BannerDispatcher,
					AutoLauncher
				} = await main_core.Runtime.loadExtension(QUEUE_EXTENSIONS);
				if (this.#state === RequestState.cancelled) {
					return;
				}
				this.#autoLauncher = AutoLauncher;
				if (!AutoLauncher.isEnabled()) {
					AutoLauncher.enable();
				}

				// Set before queueing: an item started right inside toQueue() must stay running
				this.#state = RequestState.queued;
				BannerDispatcher.high.toQueue(done => this.#launch(done), {
					id: this.#queueId,
					forceShowOnTop: true
				});
			} catch {
				this.#state = RequestState.finished;
			}
		}
		finish() {
			if (this.#state === RequestState.running) {
				this.#release();
			}
		}
		cancel() {
			if (this.#state === RequestState.running) {
				this.#release();
				return;
			}
			if (this.#state === RequestState.queued) {
				this.#autoLauncher.unregister(this.#queueId);
				this.#autoLauncher = null;
			}
			if (this.#state !== RequestState.finished) {
				this.#state = RequestState.cancelled;
			}
			this.#show = null;
		}
		#launch(done) {
			this.#onDone = done;
			if (this.#state === RequestState.cancelled) {
				this.#release();
				return {};
			}
			this.#state = RequestState.running;
			try {
				this.#show();
			} catch {
				this.#release();
			}

			// LaunchItemCallback must return a non-nullish value; the launcher ignores it
			return {};
		}
		#release() {
			if (!this.#onDone) {
				return;
			}
			const done = this.#onDone;
			this.#onDone = null;
			this.#show = null;
			this.#state = RequestState.finished;
			done();
		}
	}

	const restoreFocus = (element, fallback) => {
		if (element && element !== document.body && element.isConnected) {
			element.focus();
			return;
		}
		fallback?.focus();
	};

	const isMessengerOnTop = () => {
		if (im_v2_lib_layout.LayoutManager.getInstance().isEmbeddedMode()) {
			return main_sidepanel.SidePanel.Instance.getOpenSlidersCount() === 0;
		}
		return im_v2_lib_slider.MessengerSlider.getInstance().isFocused();
	};

	async function removeTaskChats() {
		const allFolderId = im_v2_application_core.Core.getStore().getters['recent/folders/getByCode'](im_v2_const.SystemFolderCode.all).id;
		const folderService = new im_v2_provider_service_folder.FolderService();
		const {
			sources
		} = await folderService.getSources(allFolderId);
		const codes = sources.filter(source => {
			return source.togglable && source.enabled && source.code !== im_v2_const.SystemFolderCode.tasksTaskRoot;
		}).map(source => source.code);
		await folderService.updateSources(allFolderId, codes);
	}

	const POPUP_ID$2 = 'im-folder-all-settings-banner';
	// the window follows the rounded corners of the card
	const POPUP_BORDER_RADIUS$1 = '24px';
	const TEST_ID_PREFIX = 'im-folder-all-settings-banner';

	// @vue/component
	const FolderAllSettingsBannerPopup = {
		name: 'FolderAllSettingsBannerPopup',
		components: {
			MessengerPopup: im_v2_component_elements_popup.MessengerPopup,
			UiButton: ui_vue3_components_button.Button,
			BIcon: ui_iconSet_api_vue.BIcon,
			HeadlineXl: ui_system_typography_vue.HeadlineXl,
			Text2Xl: ui_system_typography_vue.Text2Xl
		},
		emits: ['shown', 'close'],
		data() {
			return {
				isSaving: false
			};
		},
		computed: {
			POPUP_ID: () => POPUP_ID$2,
			TEST_ID_PREFIX: () => TEST_ID_PREFIX,
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			removeButtonDataset: () => ({
				testid: `${TEST_ID_PREFIX}-remove-btn`
			}),
			keepButtonDataset: () => ({
				testid: `${TEST_ID_PREFIX}-keep-btn`
			}),
			config() {
				// no width here: a fixed width makes the popup scroll its content, and the illustration of the
				// mockup has to stick out past the window, so the card sets its width itself
				return {
					padding: 0,
					overlay: true,
					autoHide: false,
					closeByEsc: true,
					background: 'transparent',
					borderRadius: POPUP_BORDER_RADIUS$1,
					contentBorderRadius: POPUP_BORDER_RADIUS$1,
					designSystemContext: '--ui-context-edge-dark',
					ariaLabel: this.loc('IM_MESSENGER_FOLDER_PANEL_SETTINGS_BANNER_TITLE')
				};
			}
		},
		mounted() {
			void this.reportDisplay();
		},
		methods: {
			// The panel claims the promo on this signal, so it is given only once the window has really
			// reached the screen.
			async reportDisplay() {
				await this.$nextTick();
				await new Promise(resolve => {
					requestAnimationFrame(resolve);
				});
				if (!this.$refs.content?.isConnected) {
					return;
				}
				this.$emit('shown');
			},
			async onRemoveClick() {
				if (this.isSaving) {
					return;
				}
				this.setSaving(true);
				try {
					await removeTaskChats();
				} catch {
					// the service reports the refusal on its own; the banner stays open for a retry
					this.setSaving(false);
					return;
				}
				this.close();
			},
			onKeepClick() {
				if (!this.isSaving) {
					this.close();
				}
			},
			setSaving(isSaving) {
				this.isSaving = isSaving;
				this.$refs.popup.getPopupInstance().setClosingByEsc(!isSaving);
			},
			close() {
				this.$emit('close');
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<MessengerPopup ref="popup" :id="POPUP_ID" :config="config" @close="close">
			<div
				ref="content"
				class="bx-im-folder-all-settings-banner__container"
				:data-testid="TEST_ID_PREFIX + '-content'"
			>
				<HeadlineXl
					tag="div"
					accent
					className="bx-im-folder-all-settings-banner__title"
					:data-testid="TEST_ID_PREFIX + '-title'"
				>
					{{ loc('IM_MESSENGER_FOLDER_PANEL_SETTINGS_BANNER_TITLE') }}
				</HeadlineXl>
				<div class="bx-im-folder-all-settings-banner__description">
					<div class="bx-im-folder-all-settings-banner__description-row">
						<BIcon
							:name="OutlineIcons.CHATS"
							:size="28"
							color="var(--ui-color-base-white-fixed)"
							class="bx-im-folder-all-settings-banner__description-icon"
							:data-testid="TEST_ID_PREFIX + '-description-icon'"
							aria-hidden="true"
						/>
						<Text2Xl
							tag="p"
							className="bx-im-folder-all-settings-banner__paragraph"
							:data-testid="TEST_ID_PREFIX + '-description'"
						>
							{{ loc('IM_MESSENGER_FOLDER_PANEL_SETTINGS_BANNER_DESCRIPTION') }}
						</Text2Xl>
					</div>
					<div class="bx-im-folder-all-settings-banner__description-row">
						<BIcon
							:name="OutlineIcons.SETTINGS"
							:size="28"
							color="var(--ui-color-base-white-fixed)"
							class="bx-im-folder-all-settings-banner__description-icon"
							:data-testid="TEST_ID_PREFIX + '-settings-hint-icon'"
							aria-hidden="true"
						/>
						<Text2Xl
							tag="p"
							className="bx-im-folder-all-settings-banner__paragraph"
							:data-testid="TEST_ID_PREFIX + '-settings-hint'"
						>
							{{ loc('IM_MESSENGER_FOLDER_PANEL_SETTINGS_BANNER_SETTINGS_HINT') }}
						</Text2Xl>
					</div>
				</div>
				<div class="bx-im-folder-all-settings-banner__buttons">
					<UiButton
						:text="loc('IM_MESSENGER_FOLDER_PANEL_SETTINGS_BANNER_REMOVE')"
						:size="ButtonSize.EXTRA_LARGE"
						:style="AirButtonStyle.FILLED_SUCCESS"
						:loading="isSaving"
						:dataset="removeButtonDataset"
						@click="onRemoveClick"
					/>
					<UiButton
						:text="loc('IM_MESSENGER_FOLDER_PANEL_SETTINGS_BANNER_KEEP')"
						:size="ButtonSize.EXTRA_LARGE"
						:style="AirButtonStyle.OUTLINE"
						:disabled="isSaving"
						:dataset="keepButtonDataset"
						@click="onKeepClick"
					/>
				</div>
				<div
					class="bx-im-folder-all-settings-banner__image"
					:data-testid="TEST_ID_PREFIX + '-image'"
				></div>
				<button
					type="button"
					class="bx-im-folder-all-settings-banner__close --focus-visible"
					:data-testid="TEST_ID_PREFIX + '-close-btn'"
					:aria-label="loc('IM_MESSENGER_FOLDER_PANEL_SOUND_ONBOARDING_CLOSE')"
					:aria-disabled="isSaving ? 'true' : null"
					@click="onKeepClick"
				>
					<BIcon :name="OutlineIcons.CROSS_M" :size="24" color="var(--ui-color-base-4)" />
				</button>
			</div>
		</MessengerPopup>
	`
	};

	const QUEUE_ID$1 = 'im-folder-all-settings-banner';

	// @vue/component
	const FolderAllSettingsBanner = {
		name: 'FolderAllSettingsBanner',
		components: {
			FolderAllSettingsBannerPopup
		},
		props: {
			// the place the focus goes when the element focused before the banner is gone
			getFocusFallback: {
				type: Function,
				default: () => null
			}
		},
		data() {
			return {
				isVisible: false
			};
		},
		created() {
			this.launcher = new QueuedLauncher(QUEUE_ID$1);
			this.focusBeforeBanner = null;
		},
		async mounted() {
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.messenger.onClose, this.onMessengerClose);
			// the hints of the rail queue up from its own mounted hook, which runs after this one
			await this.$nextTick();
			this.start();
		},
		beforeUnmount() {
			this.launcher.cancel();
			main_core_events.EventEmitter.unsubscribe(im_v2_const.EventType.messenger.onClose, this.onMessengerClose);
		},
		methods: {
			start() {
				if (!im_v2_lib_promo.PromoManager.getInstance().needToShow(im_v2_const.PromoId.folderAllSettingsBanner)) {
					return;
				}
				void this.launcher.request(() => {
					if (!im_v2_lib_promo.PromoManager.getInstance().needToShow(im_v2_const.PromoId.folderAllSettingsBanner) || !isMessengerOnTop()) {
						this.launcher.finish();
						return;
					}
					this.focusBeforeBanner = document.activeElement;
					this.isVisible = true;
				});
			},
			onShown() {
				if (!im_v2_lib_promo.PromoManager.getInstance().needToShow(im_v2_const.PromoId.folderAllSettingsBanner)) {
					this.close();
					return;
				}
				void im_v2_lib_promo.PromoManager.getInstance().markAsWatched(im_v2_const.PromoId.folderAllSettingsBanner);
			},
			async close() {
				this.isVisible = false;
				this.launcher.finish();
				await this.$nextTick();
				restoreFocus(this.focusBeforeBanner, this.getFocusFallback());
			},
			onMessengerClose() {
				this.isVisible = false;
				this.launcher.cancel();
			}
		},
		template: `
		<FolderAllSettingsBannerPopup
			v-if="isVisible"
			@shown="onShown"
			@close="close"
		/>
	`
	};

	const QUEUE_ID = 'im-folder-panel-bitrix-gpt-agent-promo';

	// @vue/component
	const BitrixGptFolderPromo = {
		name: 'BitrixGptFolderPromo',
		components: {
			BitrixGptAgentPromo: im_v2_component_elements_bitrixGptAgentPromo.BitrixGptAgentPromo
		},
		props: {
			getFolderElement: {
				type: Function,
				required: true
			}
		},
		data() {
			return {
				bindElement: null
			};
		},
		created() {
			this.launcher = new QueuedLauncher(QUEUE_ID);
		},
		mounted() {
			const promoManager = im_v2_lib_promo.PromoManager.getInstance();
			// The folder tour goes first: the promo waits for the next page load.
			if (!promoManager.needToShow(im_v2_const.PromoId.bitrixGptAgent) || promoManager.needToShow(im_v2_const.PromoId.folderAllOnboarding)) {
				return;
			}
			void this.launcher.request(() => this.show());
		},
		beforeUnmount() {
			this.launcher.cancel();
		},
		methods: {
			show() {
				const bindElement = this.getFolderElement(im_v2_const.SystemFolderCode.copilot) ?? null;
				if (!bindElement || !isMessengerOnTop() || !im_v2_lib_promo.PromoManager.getInstance().needToShow(im_v2_const.PromoId.bitrixGptAgent)) {
					this.launcher.finish();
					return;
				}
				this.bindElement = bindElement;
			},
			close() {
				this.bindElement = null;
				this.launcher.finish();
			}
		},
		template: `
		<BitrixGptAgentPromo v-if="bindElement" :bindElement="bindElement" @close="close" />
	`
	};

	const NO_SLOT$1 = -1;
	const union = (list, added) => {
		return [...list, ...added.filter(item => !list.includes(item))];
	};
	const without = (list, removed) => {
		return list.filter(item => !removed.includes(item));
	};
	const isSameList = (first, second) => {
		return first.length === second.length && first.every((item, index) => item === second[index]);
	};
	const keepSlots = (visibleIds, carriedIds, previousOrder) => {
		const order = [...visibleIds];
		carriedIds.map(folderId => ({
			folderId,
			slot: previousOrder.indexOf(folderId)
		})).sort((first, second) => first.slot - second.slot).forEach(({
			folderId,
			slot
		}) => order.splice(slot, 0, folderId));
		return order;
	};
	class FolderListDraft {
		#state;
		#visible;
		#hidden;
		#sortedIds;
		static createState() {
			return {
				order: [],
				hiddenOrder: [],
				hideMarks: [],
				restoreMarks: []
			};
		}
		constructor(state, registry) {
			this.#state = state;
			this.#visible = new Map(registry.visible.map(folder => [folder.id, folder]));
			this.#hidden = new Map(registry.hidden.map(folder => [folder.id, folder]));
			this.#sortedIds = registry.sortedIds;
		}
		getVisibleRows() {
			return this.#getFolders(this.#getOrder().filter(folderId => this.isShown(folderId)));
		}
		getHiddenRows() {
			const rowIds = this.#arrange(this.#state.hiddenOrder, [...this.#hidden.keys()]).filter(folderId => !this.isShown(folderId));
			return this.#getFolders(rowIds);
		}
		getSaveFields() {
			return {
				order: this.#getOrder(),
				restore: [...this.#hidden.keys()].filter(folderId => this.#isRestoreMarked(folderId)),
				hide: [...this.#visible.keys()].filter(folderId => this.#isHideMarked(folderId))
			};
		}
		hasChanges() {
			const {
				order,
				restore,
				hide
			} = this.getSaveFields();
			return restore.length > 0 || hide.length > 0 || !isSameList(order, [...this.#visible.keys()]);
		}

		/**
		 * Whether the row stands among the visible ones: the section it is drawn in and, once the screen is
		 * saved, what the folder is going to be. The controls of the row follow it - the mark "Show" belongs
		 * to the hidden section, the item "Hide" of the row menu to the visible one.
		 */
		isShown(folderId) {
			if (this.#hidden.has(folderId)) {
				return this.#isRestoreMarked(folderId) && this.#state.order.includes(folderId);
			}
			return !(this.#isHideMarked(folderId) && this.#state.hiddenOrder.includes(folderId));
		}
		canDropIntoHidden(folderId) {
			return this.#hidden.has(folderId) || this.#canBeHidden(folderId);
		}

		/**
		 * The answer of the row to the single question its controls ask - is this folder going to be seen.
		 * A hidden folder is marked to come back and a visible one to go away, so one and the same answer
		 * means the opposite mark on the two sides of the screen.
		 */
		withVisibility(folderId, shown) {
			return this.#withMark(folderId, this.#hidden.has(folderId) ? shown : !shown);
		}
		withDrop({
			visibleIds,
			hiddenIds,
			droppedId
		}) {
			const carriedDown = hiddenIds.filter(folderId => this.#visible.has(folderId));
			const carriedUp = visibleIds.filter(folderId => this.#hidden.has(folderId));
			const landedHome = this.#visible.has(droppedId) ? visibleIds.includes(droppedId) : hiddenIds.includes(droppedId);
			const undone = landedHome ? [droppedId] : [];
			return {
				order: keepSlots(visibleIds, carriedDown, this.#getOrder()),
				hiddenOrder: hiddenIds.filter(folderId => this.canDropIntoHidden(folderId)),
				hideMarks: without(union(this.#state.hideMarks, carriedDown.filter(id => this.#canBeHidden(id))), undone),
				restoreMarks: without(union(this.#state.restoreMarks, carriedUp), undone)
			};
		}
		#withMark(folderId, marked) {
			const {
				order,
				hiddenOrder,
				hideMarks,
				restoreMarks
			} = this.#state;
			if (!marked) {
				return {
					order: this.#hidden.has(folderId) ? without(order, [folderId]) : order,
					hiddenOrder: this.#visible.has(folderId) ? without(hiddenOrder, [folderId]) : hiddenOrder,
					hideMarks: without(hideMarks, [folderId]),
					restoreMarks: without(restoreMarks, [folderId])
				};
			}

			// The mark carries the row into the section it is heading for, the way a drag does: the screen
			// says what a folder will be by where it stands, and a row standing still under a set mark
			// would be saying two things at once. Waiting for the save is said by the mark itself.
			if (this.#hidden.has(folderId)) {
				return {
					...this.#state,
					order: this.#getOrderWithRestoredFolder(folderId),
					restoreMarks: union(restoreMarks, [folderId])
				};
			}
			return {
				...this.#state,
				hiddenOrder: union(this.getHiddenRows().map(folder => folder.id), [folderId]),
				hideMarks: union(hideMarks, [folderId])
			};
		}

		/**
		 * The visible order with a folder marked to come back: the folder returns in front of the first row
		 * that stands after it in the registry, or to the end when none does. The registry keeps the order of
		 * the server, so the row is drawn where the save is going to leave it.
		 */
		#getOrderWithRestoredFolder(folderId) {
			const currentOrder = this.#getOrder();
			const newSlot = currentOrder.findIndex(rowId => this.#isAfterInRegistry(rowId, folderId));
			if (newSlot === NO_SLOT$1) {
				return [...currentOrder, folderId];
			}
			const rowsBefore = currentOrder.slice(0, newSlot);
			const rowsAfter = currentOrder.slice(newSlot);
			return [...rowsBefore, folderId, ...rowsAfter];
		}
		#isAfterInRegistry(rowId, folderId) {
			return this.#sortedIds.indexOf(rowId) > this.#sortedIds.indexOf(folderId);
		}
		#getOrder() {
			return this.#arrange(this.#state.order, [...this.#visible.keys()]).filter(folderId => this.#visible.has(folderId) || this.isShown(folderId));
		}
		#arrange(preferred, fallback) {
			return union(preferred.filter(folderId => this.#has(folderId)), fallback);
		}
		#isHideMarked(folderId) {
			return this.#visible.has(folderId) && this.#state.hideMarks.includes(folderId);
		}
		#isRestoreMarked(folderId) {
			return this.#hidden.has(folderId) && this.#state.restoreMarks.includes(folderId);
		}
		#canBeHidden(folderId) {
			return this.#visible.get(folderId)?.canHide === true;
		}
		#has(folderId) {
			return this.#visible.has(folderId) || this.#hidden.has(folderId);
		}
		#getFolder(folderId) {
			return this.#visible.get(folderId) ?? this.#hidden.get(folderId);
		}
		#getFolders(folderIds) {
			return folderIds.map(folderId => this.#getFolder(folderId));
		}
	}

	const EVENT_NAMESPACE$1 = 'BX.Messenger.v2.Component.FolderListUnsavedPopup';

	/**
	 * The offer to save on the way out. It is what the screen says about pending edits instead of marking
	 * every changed row: the edits are visible on the screen itself - the row already stands in the section
	 * it was sent to - and the only thing the user cannot see is that leaving now drops them.
	 *
	 * Closing the offer without choosing keeps the screen open with the edits intact: it is a question,
	 * and an unanswered question decides nothing.
	 */
	class FolderListUnsavedPopup extends main_core_events.EventEmitter {
		static events = {
			onSave: 'onSave',
			onDiscard: 'onDiscard'
		};
		#dialog = null;
		#shown = false;
		constructor() {
			super();
			this.setEventNamespace(EVENT_NAMESPACE$1);
		}

		// The popup behind the dialog is not cacheable: it is destroyed once closed and cannot be shown again.
		show() {
			this.#shown = true;
			this.#dialog = this.#createDialog();
			this.#dialog.show();
		}

		// The screen asks it before every way out, and the esc key reaches both the offer and the screen
		// behind it: without this the answer "esc" would close the offer and open it again at once.
		isShown() {
			return this.#shown;
		}
		destroy() {
			if (this.#shown) {
				this.#hide();
			}
		}
		#hide() {
			this.#dialog.hide();
		}
		#onDialogHide() {
			this.#shown = false;
		}
		#createDialog() {
			const params = {
				title: main_core.Loc.getMessage('IM_MESSENGER_FOLDER_LIST_UNSAVED_TITLE'),
				closeByEsc: true,
				content: this.#getContainer(),
				centerButtons: [this.#getSaveButton(), this.#getDiscardButton()],
				events: {
					onHide: () => this.#onDialogHide()
				}
			};
			return new ui_system_dialog.Dialog(params);
		}
		#getContainer() {
			return main_core.Tag.render`
			<div class="bx-im-folder-list-unsaved__container bx-im-messenger__scope" data-testid="folder-list-unsaved-popup">
				<div class="bx-im-folder-list-unsaved__text">
					${main_core.Loc.getMessage('IM_MESSENGER_FOLDER_LIST_UNSAVED_TEXT')}
				</div>
			</div>
		`;
		}
		#getSaveButton() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('IM_MESSENGER_FOLDER_LIST_UNSAVED_SAVE'),
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.FILLED,
				size: ui_buttons.ButtonSize.LARGE,
				wide: true,
				dataset: {
					testid: 'folder-list-unsaved-popup-save-btn'
				},
				onclick: () => {
					this.#hide();
					this.emit(FolderListUnsavedPopup.events.onSave);
				}
			});
		}
		#getDiscardButton() {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('IM_MESSENGER_FOLDER_LIST_UNSAVED_DISCARD'),
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				size: ui_buttons.ButtonSize.LARGE,
				wide: true,
				dataset: {
					testid: 'folder-list-unsaved-popup-discard-btn'
				},
				onclick: () => {
					this.#hide();
					this.emit(FolderListUnsavedPopup.events.onDiscard);
				}
			});
		}
	}

	// The confirmation and the deletion behind it, shared by the menu of a folder card of the rail and the
	// menu of a row of the folder list screen. It lives beside those menus and not in im.v2.lib.folder,
	// where the dialog does: the folder service already depends on that library, so a caller of the service
	// placed there would close a dependency ring.
	class FolderDeleteAction {
		static run(folderId) {
			const popup = new im_v2_lib_folder.FolderDeletePopup();
			popup.subscribe(im_v2_lib_folder.FolderDeletePopup.events.onConfirm, async () => {
				try {
					await new im_v2_provider_service_folder.FolderService().delete(folderId);
				} catch {
					// Nothing to put back: the service takes the folder out of the model only after the
					// server has answered, so a refused deletion leaves the folder where it stood.
					im_v2_lib_notifier.Notifier.onDefaultError();
				}
			});
			popup.show();
		}
	}

	// Test label of every item of this menu is `{menu id}-{action}` - the same rule the folder panel item
	// menu follows, so a label never has to be looked up to be known.
	const MENU_ID$2 = 'im-folder-list-item-menu';
	class FolderListItemMenu extends im_v2_lib_menu.BaseMenu {
		static events = {
			// The screen is asked to leave before the layout changes: asked after, the offer to save would
			// stand over a screen the panel still holds modal, and the keyboard would not reach it.
			closeList: 'closeList',
			setVisibility: 'setVisibility'
		};
		constructor() {
			super();
			this.id = MENU_ID$2;
		}
		getMenuItems() {
			// Deletion stays closed for a system folder: what it may own here is the composition of the
			// general list and the visibility of its row, and a folder with neither shows no menu button.
			if (this.#isSystemFolder()) {
				return [this.getEditAllItem(), this.getMuteItem(), this.getShowItem(), this.getHideItem()];
			}
			return [this.getUpdateItem(), this.getMuteItem(), this.getShowItem(), this.getHideItem(), this.getDeleteItem()];
		}
		getEditAllItem() {
			// Only a composite folder owns a composition to edit; for the remaining system folders the branch
			// above stays empty and deletion remains closed.
			if (!this.#isCompositeFolder()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_EDIT_ALL'),
				dataset: {
					testid: `${MENU_ID$2}-edit-all`
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().folder.onClickEdit({
						folderId: this.context.folderId,
						subSection: im_v2_lib_analytics.AnalyticsSubSection.folderList
					});
					this.emit(FolderListItemMenu.events.closeList);
					im_v2_lib_folder.FolderManager.openAllFolderSettings();
				}
			};
		}

		// The two halves of the visibility live in one slot of the menu, and the section the row stands in
		// decides which of them is there: a row among the visible ones can be hidden, a row of the hidden
		// section can be brought back. Both are deferred edits like every other on this screen - the item
		// marks the row, moves it to the other section and waits for the save.
		getShowItem() {
			if (this.context.shown !== false) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_MESSENGER_FOLDER_LIST_ITEM_SHOW'),
				dataset: {
					testid: `${MENU_ID$2}-show`
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().folder.onClickShow({
						folderId: this.context.folderId,
						subSection: im_v2_lib_analytics.AnalyticsSubSection.folderList
					});
					this.#emitVisibility(true);
				}
			};
		}

		// The right to hide is the answer of the server alone, and a folder that gave none shows no item -
		// the missing field has no third meaning. Coming back needs no permission: a folder is brought back
		// to where it was taken from.
		getHideItem() {
			if (this.context.canHide !== true || this.context.shown !== true) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_MESSENGER_FOLDER_LIST_ITEM_HIDE'),
				dataset: {
					testid: `${MENU_ID$2}-hide`
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().folder.onClickHide({
						folderId: this.context.folderId,
						subSection: im_v2_lib_analytics.AnalyticsSubSection.folderList
					});
					this.#emitVisibility(false);
				}
			};
		}

		// The same item the card menu of the rail carries, and the same rule behind it: one slot for both
		// halves, no item for a folder the server refuses a rule. The row hands over an id alone, so the
		// folder itself is asked of the registry here.
		getMuteItem() {
			if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isFolderMuteAvailable) || this.#isUnmutableFolder()) {
				return null;
			}
			const isMuted = this.#getFolder()?.isMuted === true;
			const titleCode = isMuted ? 'IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_UNMUTE' : 'IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_MUTE';
			return {
				title: main_core.Loc.getMessage(titleCode),
				dataset: {
					testid: `${MENU_ID$2}-mute`
				},
				onClick: () => {
					void new im_v2_provider_service_folder.FolderService().setMuted(this.context.folderId, !isMuted);
				}
			};
		}
		getUpdateItem() {
			return {
				title: main_core.Loc.getMessage('IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_UPDATE'),
				dataset: {
					testid: `${MENU_ID$2}-update`
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().folder.onClickEdit({
						folderId: this.context.folderId,
						subSection: im_v2_lib_analytics.AnalyticsSubSection.folderList
					});
					this.emit(FolderListItemMenu.events.closeList);
					void im_v2_lib_layout.LayoutManager.getInstance().setLayout({
						name: im_v2_const.Layout.updateFolder,
						entityId: String(this.context.folderId)
					});
				}
			};
		}
		getDeleteItem() {
			return {
				title: main_core.Loc.getMessage('IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_DELETE'),
				design: ui_system_menu.MenuItemDesign.Alert,
				dataset: {
					testid: `${MENU_ID$2}-delete`
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().folder.onClickDelete({
						folderId: this.context.folderId,
						subSection: im_v2_lib_analytics.AnalyticsSubSection.folderList
					});
					FolderDeleteAction.run(this.context.folderId);
				}
			};
		}
		#emitVisibility(shown) {
			this.emit(FolderListItemMenu.events.setVisibility, {
				folderId: this.context.folderId,
				shown
			});
		}
		#getFolder() {
			return this.store.getters['recent/folders/getById'](this.context.folderId);
		}
		#isUnmutableFolder() {
			return im_v2_const.UnmutableSystemFolderCodes.includes(this.#getFolder()?.code);
		}
		#isSystemFolder() {
			return this.context.folderType === im_v2_const.FolderType.system;
		}
		#isCompositeFolder() {
			return this.store.getters['recent/folders/isComposite'](this.context.folderId);
		}
	}

	// @vue/component
	const FolderListSettingsItem = {
		name: 'FolderListSettingsItem',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			item: {
				type: Object,
				required: true
			},
			shown: {
				type: Boolean,
				default: true
			}
		},
		emits: ['menuClick'],
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			folder() {
				return this.item;
			},
			isPersonal() {
				return this.folder.type === im_v2_const.FolderType.personal;
			},
			isComposite() {
				return this.$store.getters['recent/folders/isComposite'](this.folder.id);
			},
			// Both halves of the visibility live in the "..." menu of the row and the section it stands in
			// decides which of them is there: a row of the hidden section is always brought back from the
			// menu, a row among the visible ones is hidden from it when the server allows hiding at all.
			canHide() {
				return this.shown && this.folder.canHide === true;
			},
			hasMenu() {
				return this.isPersonal || this.isComposite || this.canHide || !this.shown;
			},
			subtitle() {
				if (this.isPersonal) {
					return this.loc('IM_MESSENGER_FOLDER_LIST_PERSONAL_ITEM_SUBTITLE');
				}
				return this.folder.description ?? '';
			},
			menuAriaLabel() {
				return this.loc('IM_MESSENGER_FOLDER_LIST_ITEM_MENU_ARIA_LABEL', {
					'#TITLE#': this.folder.title
				});
			}
		},
		methods: {
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<div
			class="bx-im-folder-list-item__container"
			role="listitem"
			:data-folder-id="folder.id"
			:data-folder-code="folder.code || null"
			data-testid="folder-list-settings-item"
		>
			<BIcon
				:name="OutlineIcons.DRAG_XS"
				:hoverable="true"
				class="bx-im-folder-list-item__handle-icon"
				data-testid="folder-list-settings-item-handle"
			/>
			<div class="bx-im-folder-list-item__text">
				<div
					class="bx-im-folder-list-item__title --ellipsis"
					:title="folder.title"
					data-testid="folder-list-settings-item-title"
				>
					{{ folder.title }}
				</div>
				<div class="bx-im-folder-list-item__meta">
					<div
						class="bx-im-folder-list-item__subtitle --ellipsis"
						:title="subtitle"
						data-testid="folder-list-settings-item-subtitle"
					>
						{{ subtitle }}
					</div>
				</div>
			</div>
			<button
				v-if="hasMenu"
				type="button"
				class="bx-im-folder-list-item__menu-button --focus-visible"
				tabindex="0"
				aria-haspopup="menu"
				:aria-label="menuAriaLabel"
				data-testid="folder-list-settings-item-menu-btn"
				@click="$emit('menuClick', $event.currentTarget)"
			>
				<BIcon
					:name="OutlineIcons.MORE_L"
					:hoverable="true"
					class="bx-im-folder-list-item__menu-icon"
				/>
			</button>
		</div>
	`
	};

	// @vue/component
	const FolderListSettingsSection = {
		name: 'FolderListSettingsSection',
		components: {
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			title: {
				type: String,
				default: ''
			},
			note: {
				type: String,
				default: ''
			},
			testId: {
				type: String,
				required: true
			}
		},
		computed: {
			hasHeader() {
				return main_core.Type.isStringFilled(this.title);
			},
			titleTestId() {
				return `${this.testId}-title`;
			},
			noteTestId() {
				return `${this.testId}-note`;
			}
		},
		template: `
		<div class="bx-im-folder-list-section" :data-testid="testId">
			<template v-if="hasHeader">
				<TextSm
					tag="h3"
					accent
					className="bx-im-folder-list-section__title"
					:data-testid="titleTestId"
				>
					{{ title }}
				</TextSm>
				<Text2Xs
					tag="p"
					wrap="break-words"
					className="bx-im-folder-list-section__note"
					:data-testid="noteTestId"
				>
					{{ note }}
				</Text2Xs>
			</template>
			<slot/>
		</div>
	`
	};

	// Where the keyboard is put back after the row has moved: the decision is taken in the menu of the row
	// and the row is drawn anew in the other section, so the focus goes to the button that opens that menu
	// again - never to the document.
	const FOCUS_SELECTOR = '.bx-im-folder-list-item__menu-button';
	const readFolderIds = container => {
		return [...container.querySelectorAll('[data-folder-id]')].map(node => Number(node.dataset.folderId));
	};

	// @vue/component
	const FolderListSettingsContent = {
		name: 'FolderListSettingsContent',
		components: {
			TextSm: ui_system_typography_vue.TextSm,
			FolderListSettingsItem,
			FolderListSettingsSection
		},
		props: {
			draft: {
				type: Object,
				required: true
			}
		},
		emits: ['update:draftState', 'close'],
		data() {
			return {
				sourceFolderId: null,
				dragRevision: 0
			};
		},
		computed: {
			visibleRows() {
				return this.draft.getVisibleRows();
			},
			hiddenRows() {
				return this.draft.getHiddenRows();
			},
			hiddenSectionTitle() {
				return this.hiddenRows.length > 0 ? this.loc('IM_MESSENGER_FOLDER_LIST_HIDDEN_SECTION_TITLE') : '';
			},
			isDragging() {
				return this.sourceFolderId !== null;
			},
			isSourceHidden() {
				return this.hiddenRows.some(folder => folder.id === this.sourceFolderId);
			},
			canDropIntoHidden() {
				return this.isDragging && this.draft.canDropIntoHidden(this.sourceFolderId);
			},
			hasHiddenDropStrip() {
				return this.canDropIntoHidden && this.hiddenRows.every(folder => folder.id === this.sourceFolderId);
			},
			hasHiddenDropZone() {
				return this.canDropIntoHidden && !this.isSourceHidden && !this.hasHiddenDropStrip;
			},
			hasVisibleDropZone() {
				return this.isDragging && this.isSourceHidden;
			},
			hiddenDropHint() {
				const phraseCode = this.isSourceHidden ? 'IM_MESSENGER_FOLDER_LIST_HIDDEN_SECTION_TITLE' : 'IM_MESSENGER_FOLDER_LIST_HIDDEN_DROP_HINT';
				return this.loc(phraseCode);
			}
		},
		created() {
			this.itemMenu = new FolderListItemMenu();
			this.itemMenu.subscribe(FolderListItemMenu.events.closeList, () => this.$emit('close'));
			this.itemMenu.subscribe(FolderListItemMenu.events.setVisibility, event => {
				const {
					folderId,
					shown
				} = event.getData();
				this.setVisibility(folderId, shown);
			});
		},
		mounted() {
			void this.$nextTick(() => this.initDraggable());
		},
		beforeUnmount() {
			this.draggable?.destroy();
			this.itemMenu?.destroy();
		},
		methods: {
			onItemMenuClick(folder, trigger) {
				this.itemMenu.openMenu({
					folderId: folder.id,
					folderType: folder.type,
					canHide: folder.canHide === true,
					shown: this.draft.isShown(folder.id)
				}, trigger);
			},
			async initDraggable() {
				const {
					Draggable
				} = await main_core.Runtime.loadExtension('ui.draganddrop.draggable');

				// The screen may be closed while the extension is loading: beforeUnmount finds nothing to
				// destroy, and a draggable built on the detached rows keeps its document sensors for good.
				const {
					visibleContainer,
					hiddenContainer
				} = this.$refs;
				if (!visibleContainer || !hiddenContainer) {
					return;
				}
				this.draggable = new Draggable({
					container: [visibleContainer, hiddenContainer],
					draggable: '.bx-im-folder-list-item__container',
					dragElement: '.bx-im-folder-list-item__handle-icon',
					type: Draggable.CLONE,
					transitionDuration: 0
				});
				this.draggable.subscribe('beforeStart', this.onBeforeDragStart);
				this.draggable.subscribe('start', this.onDragStart);
				this.draggable.subscribe('end', this.onDragEnd);
			},
			onBeforeDragStart(event) {
				this.attachHiddenContainer();
				const folderId = Number(event.data.source.dataset.folderId);
				if (!this.draft.canDropIntoHidden(folderId)) {
					this.draggable.removeContainer(this.$refs.hiddenContainer);
				}
			},
			attachHiddenContainer() {
				const {
					hiddenContainer
				} = this.$refs;
				if (!this.draggable || !hiddenContainer || this.draggable.getContainers().includes(hiddenContainer)) {
					return;
				}
				this.draggable.addContainer(hiddenContainer);
			},
			onDragStart(event) {
				this.sourceFolderId = Number(event.data.source.dataset.folderId);
			},
			onDragEnd() {
				const droppedId = this.sourceFolderId;
				this.sourceFolderId = null;
				this.attachHiddenContainer();
				const {
					visibleContainer,
					hiddenContainer
				} = this.$refs;
				if (!visibleContainer || !hiddenContainer) {
					return;
				}
				this.$emit('update:draftState', this.draft.withDrop({
					visibleIds: readFolderIds(visibleContainer),
					hiddenIds: readFolderIds(hiddenContainer),
					droppedId
				}));
				this.dragRevision += 1;
			},
			// Either way the decision is made, the row leaves its section for the other one and is drawn
			// there anew, so the keyboard is put back on the control the row has in the section it reached.
			setVisibility(folderId, shown) {
				this.$emit('update:draftState', this.draft.withVisibility(folderId, shown));
				this.keepFocusOnRow(folderId);
			},
			keepFocusOnRow(folderId) {
				void this.$nextTick(() => {
					const row = this.$el?.querySelector(`[data-folder-id="${folderId}"]`);
					row?.querySelector(FOCUS_SELECTOR)?.focus();
				});
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		// The area scrolls, so it is a tab stop of its own: without the stop the tail of a list too long for
		// the panel stays out of reach of the keyboard. A stop has to show and to say what it is, so the area
		// carries the ring of the shared utility and is grouped under a name of its own.
		template: `
		<div
			class="bx-im-folder-list__container --focus-visible"
			tabindex="0"
			role="group"
			:aria-label="loc('IM_MESSENGER_FOLDER_LIST_CONTENT_ARIA_LABEL')"
			data-testid="folder-list-settings-content"
		>
			<div class="bx-im-folder-list__image" data-testid="folder-list-settings-image"></div>
			<FolderListSettingsSection testId="folder-list-settings-section-visible">
				<div
					class="bx-im-folder-list__items"
					:class="{ '--drop-zone': hasVisibleDropZone }"
					role="list"
					ref="visibleContainer"
					data-testid="folder-list-settings-items"
				>
					<FolderListSettingsItem
						v-for="folder in visibleRows"
						:key="folder.id + '-' + dragRevision"
						:item="folder"
						:shown="draft.isShown(folder.id)"
						@menuClick="onItemMenuClick(folder, $event)"
					/>
				</div>
			</FolderListSettingsSection>
			<FolderListSettingsSection
				:title="hiddenSectionTitle"
				:note="loc('IM_MESSENGER_FOLDER_LIST_HIDDEN_SECTION_NOTE')"
				testId="folder-list-settings-section-hidden"
			>
				<div class="bx-im-folder-list__drop-area">
					<div
						class="bx-im-folder-list__items"
						:class="{ '--drop-target': hasHiddenDropStrip, '--drop-zone': hasHiddenDropZone }"
						role="list"
						ref="hiddenContainer"
						data-testid="folder-list-settings-hidden-items"
					>
						<FolderListSettingsItem
							v-for="folder in hiddenRows"
							:key="folder.id + '-' + dragRevision"
							:item="folder"
							:shown="draft.isShown(folder.id)"
							@menuClick="onItemMenuClick(folder, $event)"
						/>
					</div>
					<TextSm
						v-if="hasHiddenDropStrip"
						tag="div"
						align="center"
						className="bx-im-folder-list__drop-hint"
						data-testid="folder-list-settings-hidden-drop-hint"
					>
						{{ hiddenDropHint }}
					</TextSm>
				</div>
			</FolderListSettingsSection>
		</div>
	`
	};

	const CLOSE_ICON_SIZE = 24;
	const OUTSIDE_PRESS_OPTIONS = {
		capture: true
	};

	// @vue/component
	const FolderListSettings = {
		name: 'FolderListSettings',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			UiButton: ui_vue3_components_button.Button,
			FolderListSettingsContent
		},
		emits: ['close'],
		data() {
			return {
				draftState: FolderListDraft.createState(),
				isSaving: false,
				isCreatingFolder: false,
				titleId: `bx-im-folder-list-title-${main_core.Text.getRandom()}`
			};
		},
		computed: {
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			CLOSE_ICON_SIZE: () => CLOSE_ICON_SIZE,
			folderList() {
				return this.$store.getters['recent/folders/getVisibleList'];
			},
			hiddenFolderList() {
				return this.$store.getters['recent/folders/getHiddenList'];
			},
			sortedIds() {
				return this.$store.getters['recent/folders/getList'].map(folder => folder.id);
			},
			draft() {
				return new FolderListDraft(this.draftState, {
					visible: this.folderList,
					hidden: this.hiddenFolderList,
					sortedIds: this.sortedIds
				});
			},
			layoutName() {
				return this.$store.getters['application/getLayout'].name;
			}
		},
		watch: {
			layoutName(layoutName) {
				if (layoutName === im_v2_const.Layout.createFolder) {
					this.stepAsideForCreation();
					return;
				}
				if (this.isCreatingFolder) {
					this.forceClosePanel();
				}
			}
		},
		created() {
			this.getEmitter().subscribe(im_v2_const.EventType.key.onBeforeEscape, this.onBeforeEscape);
		},
		mounted() {
			this.startFocusTrap();
			this.startOutsideClickHandling();
		},
		beforeUnmount() {
			this.stopEscapeHandling();
			this.stopFocusTrap();
			this.stopOutsideClickHandling();
			this.unsavedPopup?.destroy();
			this.unsavedPopup = null;
		},
		methods: {
			onBeforeEscape() {
				this.closePanel();
				return im_v2_lib_escManager.EscEventAction.handled;
			},
			// Every way out of the screen goes through here, so the offer to save is asked once and cannot be
			// walked around - Esc, the cross, Cancel and a click past the panel all end up in the same place.
			// A row menu opening another screen is not one of them: the exit there is not the user's to
			// decide, so it gives up the modal layer at once and asks nothing.
			closePanel() {
				if (this.unsavedPopup?.isShown()) {
					return;
				}
				if (this.draft.hasChanges()) {
					this.askToSave();
					return;
				}
				this.forceClosePanel();
			},
			forceClosePanel() {
				this.stopEscapeHandling();
				this.stopFocusTrap();
				this.stopOutsideClickHandling();
				this.$emit('close');
			},
			askToSave() {
				if (this.unsavedPopup) {
					this.unsavedPopup.show();
					return;
				}
				this.unsavedPopup = new FolderListUnsavedPopup();
				this.unsavedPopup.subscribe(FolderListUnsavedPopup.events.onSave, () => {
					void this.onSave();
				});
				this.unsavedPopup.subscribe(FolderListUnsavedPopup.events.onDiscard, () => {
					this.forceClosePanel();
				});
				this.unsavedPopup.show();
			},
			stopEscapeHandling() {
				this.getEmitter().unsubscribe(im_v2_const.EventType.key.onBeforeEscape, this.onBeforeEscape);
			},
			startFocusTrap() {
				this.focusTrap = new ui_a11y.FocusTrap(this.$el, {
					initialFocus: 'container',
					restoreFocus: true,
					isolateOutside: true
				});
				this.focusTrap.activate();
			},
			stopFocusTrap() {
				this.focusTrap?.destroy();
				this.focusTrap = null;
			},
			startOutsideClickHandling() {
				main_core.Event.bind(document, 'mousedown', this.onOutsideClick, OUTSIDE_PRESS_OPTIONS);
			},
			stopOutsideClickHandling() {
				main_core.Event.unbind(document, 'mousedown', this.onOutsideClick, OUTSIDE_PRESS_OPTIONS);
			},
			onOutsideClick(event) {
				if (main_popup.PopupManager.isAnyPopupShown() || event.composedPath().includes(this.$el)) {
					return;
				}
				this.closePanel();
			},
			onCreateClick() {
				im_v2_lib_analytics.Analytics.getInstance().folder.onClickCreateFolder(im_v2_lib_analytics.AnalyticsSection.folderList);
				im_v2_lib_folder.FolderManager.startCreation();
			},
			stepAsideForCreation() {
				this.isCreatingFolder = true;
				this.stopEscapeHandling();
				this.stopFocusTrap();
				this.stopOutsideClickHandling();
			},
			async onSave() {
				if (!this.draft.hasChanges()) {
					this.forceClosePanel();
					return;
				}
				const fields = this.draft.getSaveFields();
				this.isSaving = true;
				try {
					await new im_v2_provider_service_folder.FolderService().saveList(fields);
				} catch (error) {
					this.handleSaveError(error);
					return;
				} finally {
					this.isSaving = false;
				}
				if (fields.restore.length > 0) {
					im_v2_lib_notifier.Notifier.folder.onShowComplete();
				}
				this.forceClosePanel();
			},
			handleSaveError(error) {
				if (error?.code === im_v2_const.ErrorCode.folder.sortStaleScreen) {
					this.draftState = FolderListDraft.createState();
				}
				im_v2_lib_notifier.Notifier.folder.handleSaveListError(error);
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div
			class="bx-im-folder-list__panel"
			role="dialog"
			aria-modal="true"
			:aria-labelledby="titleId"
			data-testid="folder-list-settings-panel"
		>
			<div class="bx-im-folder-list__header" data-testid="folder-list-settings-header">
				<HeadlineXs
					tag="h2"
					:id="titleId"
					data-testid="folder-list-settings-title"
				>
					{{ loc('IM_MESSENGER_FOLDER_LIST_TITLE') }}
				</HeadlineXs>
				<div class="bx-im-folder-list__header-actions">
					<UiButton
						:size="ButtonSize.EXTRA_SMALL"
						:style="AirButtonStyle.OUTLINE"
						:text="loc('IM_MESSENGER_FOLDER_LIST_CREATE_BUTTON')"
						:dataset="{ testid: 'folder-list-settings-create-btn' }"
						@click="onCreateClick"
					/>
					<button
						type="button"
						class="bx-im-folder-list__close-button --focus-visible"
						:aria-label="loc('IM_MESSENGER_FOLDER_LIST_CLOSE_ARIA_LABEL')"
						data-testid="folder-list-settings-close-btn"
						@click="closePanel"
					>
						<BIcon :name="OutlineIcons.CROSS_L" :size="CLOSE_ICON_SIZE" :hoverable="true" />
					</button>
				</div>
			</div>
			<FolderListSettingsContent
				:draft="draft"
				@update:draftState="draftState = $event"
				@close="forceClosePanel"
			/>
			<div class="bx-im-folder-list__footer" data-testid="folder-list-settings-footer">
				<UiButton
					:size="ButtonSize.MEDIUM"
					:loading="isSaving"
					:text="loc('IM_MESSENGER_FOLDER_LIST_SAVE')"
					:dataset="{ testid: 'folder-list-settings-save-btn' }"
					@click="onSave"
				/>
				<UiButton
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.PLAIN"
					:text="loc('IM_MESSENGER_FOLDER_LIST_CANCEL')"
					:dataset="{ testid: 'folder-list-settings-cancel-btn' }"
					@click="closePanel"
				/>
			</div>
		</div>
	`
	};

	const isSelectedFolder = folder => {
		const folderLayout = im_v2_lib_folder.FolderManager.getFolderLayout(folder);
		if (!folderLayout) {
			return false;
		}
		const currentLayout = getCurrentLayout();
		if (getSelectionLayoutName(currentLayout.name) !== folderLayout.name) {
			return false;
		}

		// Personal folders all live under one layout name, so only there the folder id tells them apart.
		// Every other folder owns its layout name alone: the name match is the whole answer, and a folder
		// id left in the layout by the previous section says nothing about it.
		if (folderLayout.name !== im_v2_const.Layout.folder) {
			return true;
		}
		const {
			folderId
		} = currentLayout.params;
		return folderId === folder.id;
	};

	// The setup screen of the composite folder stands on the list of that very folder, so its tile keeps the
	// selection while the composition is being edited. The pairing belongs here alone: `FolderManager` tells
	// a folder layout from the rest to decide what a click on a tile opens, and a form has nothing to open.
	const getSelectionLayoutName = layoutName => {
		return layoutName === im_v2_const.Layout.folderAllSettings ? im_v2_const.Layout.folderAll : layoutName;
	};
	const getCurrentLayout = () => {
		return im_v2_application_core.Core.getStore().getters['application/getLayout'];
	};

	// @vue/component
	const PanelItem = {
		name: 'PanelItem',
		components: {
			BCounter: ui_vue3_components_counter.Counter,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			item: {
				type: Object,
				required: true
			},
			highlighted: {
				type: Boolean,
				default: false
			},
			dragged: {
				type: Boolean,
				default: false
			},
			reordered: {
				type: Boolean,
				default: false
			},
			shift: {
				type: Number,
				default: 0
			},
			hasMenuButton: {
				type: Boolean,
				default: false
			}
		},
		emits: ['openMenu'],
		computed: {
			CounterSize: () => ui_cnt.CounterSize,
			CounterStyle: () => ui_cnt.CounterStyle,
			muteIconName: () => ui_iconSet_api_vue.Solid.NOTIFICATION_OFF,
			menuIconName: () => ui_iconSet_api_vue.Outline.MORE_M,
			folder() {
				return this.item;
			},
			isSelected() {
				return isSelectedFolder(this.folder);
			},
			isSystemFolder() {
				return this.folder.type === im_v2_const.FolderType.system;
			},
			counter() {
				const {
					definition
				} = this.folder;
				if (this.$store.getters['recent/folders/isComposite'](this.folder.id)) {
					const sourceDefinitions = this.$store.getters['recent/folders/getSourceDefinitions'](this.folder.id);
					return this.$store.getters['counters/getCounterByRecentSections'](sourceDefinitions);
				}
				if (this.isSystemFolder) {
					const folderRecentType = definition.recentSection;
					return this.$store.getters['counters/getCounterByRecentType'](folderRecentType);
				}
				const folderChatIds = definition.chats.map(chat => chat.chatId);
				return this.$store.getters['counters/getTotalCounterByIdsWithChildren'](folderChatIds);
			},
			showCounter() {
				// "Channels" is a company-wide showcase folder, not a personal one, so no unread counter there
				return this.counter > 0 && this.folder.code !== im_v2_const.SystemFolderCode.openChannel;
			},
			// The rule of the folder as the person reads it off the rail. It stands on the folder itself and
			// asks nothing of its chats, so an empty folder under the rule is marked the same way a full one is.
			// The mark follows the same flag the menu item of the rule follows. A portal that turns the feature
			// off keeps the rules already written on its folders, and none of them silences a chat any more:
			// a mark left behind would say a folder is silent while its chats ring. The same holds for a rule
			// a folder refusing one still carries.
			showMuteMark() {
				if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isFolderMuteAvailable)) {
					return false;
				}
				return this.folder.isMuted === true && !im_v2_const.UnmutableSystemFolderCodes.includes(this.folder.code);
			},
			maxCounterValue() {
				return im_v2_lib_counter.CounterManager.getCounterDisplayLimit() - 1;
			},
			// The folder in hand is the one item drawn away from its slot: it stands where the hand holds it
			// and not where the list has put it. The owner of the gesture measures the shift, the item only
			// applies what it was handed.
			// `translate` and not `transform`: a transform of the item may be wanted for something else, and
			// the two properties apply independently of one another.
			dragStyle() {
				return this.shift === 0 ? null : {
					translate: `0 ${this.shift}px`
				};
			},
			containerClasses() {
				return {
					'--selected': this.isSelected,
					'--dragged': this.dragged,
					'--reordered': this.reordered,
					'ui-highlighter': this.highlighted
				};
			},
			iconName() {
				// A personal folder has no system code, so the map of the library has nothing to answer for it
				return this.isSystemFolder ? im_v2_lib_folder.FolderManager.getFolderIcon(this.folder.code) : ui_iconSet_api_vue.Solid.CHATS;
			},
			// The colour BitrixGPT logo the item draws is a temporary stand-in: the design system carries no
			// colour glyph for this folder yet.
			isCopilotFolder() {
				return this.isSystemFolder && this.folder.code === im_v2_const.SystemFolderCode.copilot;
			},
			// The name of the item and the states drawn on it, the way the chat title spells its own marks
			// out: a state that lives as an icon alone reaches the accessibility tree no other way. Listing
			// the states beats writing a phrase per combination - four of them for two marks.
			ariaLabel() {
				return [this.folderName, ...this.states].join(', ');
			},
			// The badge stands before the title in the DOM and the glyph says nothing at all, so the name of
			// the item is spelled out: read off the content it would come out as "1 All".
			folderName() {
				if (!this.showCounter) {
					return this.folder.title;
				}

				// A locale that has no phrase gets an empty string back from Loc, and an empty name is no name
				// at all: the reader falls back to the content and says "1 All". The title alone stands in.
				const phrase = this.loc('IM_MESSENGER_FOLDER_PANEL_ITEM_UNREAD_ARIA_LABEL');
				if (!phrase) {
					return this.folder.title;
				}

				// The real number and not the capped one the badge draws: "99+" is a size of the badge.
				// The phrase is filled in a single pass, because Loc fills it in as many passes as there are
				// placeholders: a folder named "#count#" would land in the title and be read as the number.
				const values = new Map([['#TITLE#', this.folder.title], ['#COUNT#', String(this.counter)]]);
				return phrase.replaceAll(/#TITLE#|#COUNT#/gi, placeholder => values.get(placeholder.toUpperCase()));
			},
			menuButtonAriaLabel() {
				return this.loc('IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_BUTTON_ARIA', {
					'#TITLE#': this.folder.title
				});
			},
			// A locale without the phrase adds nothing rather than a comma with nothing after it.
			states() {
				const states = [];
				if (this.showMuteMark) {
					const phrase = this.loc('IM_MESSENGER_FOLDER_PANEL_ITEM_MUTED_ARIA_LABEL');
					if (phrase) {
						states.push(phrase);
					}
				}
				return states;
			}
		},
		methods: {
			// The selection and the context menu hang on the root of the item, so the click stops here:
			// it would select the folder on its way up.
			onMenuButtonClick() {
				this.$emit('openMenu', this.$refs.menuButton);
			},
			loc(phraseCode, replacements = null) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<div
			class="bx-im-messenger-folder-panel__item"
			:class="containerClasses"
			:style="dragStyle"
			data-testid="folder-panel-item"
			:data-folder-id="folder.id"
			:data-folder-code="folder.code || null"
		>
			<button
				type="button"
				class="bx-im-messenger-folder-panel-item__button --focus-visible"
				:aria-label="ariaLabel"
				:aria-current="isSelected ? 'true' : null"
				aria-haspopup="menu"
				data-testid="folder-panel-item-button"
			>
				<BIcon
					:name="iconName"
					class="bx-im-messenger-folder-panel-item__glyph"
					:class="{ '--bitrix-gpt-logo': isCopilotFolder }"
					data-testid="folder-panel-item-icon"
				/>
				<BIcon
					v-if="showMuteMark"
					:name="muteIconName"
					class="bx-im-messenger-folder-panel-item__mute-mark"
					data-testid="folder-panel-mute-mark"
				/>
				<div
					v-else-if="showCounter"
					class="bx-im-messenger-folder-panel-item__counter"
					data-testid="folder-panel-counter"
				>
					<BCounter
						:value="counter"
						:maxValue="maxCounterValue"
						:style="CounterStyle.FILLED"
						:size="CounterSize.MEDIUM"
					/>
				</div>
				<div
					class="bx-im-messenger-folder-panel-item__title --ellipsis"
					:title="folder.title"
					data-testid="folder-panel-item-title"
				>
					{{ folder.title }}
				</div>
			</button>
			<button
				v-if="hasMenuButton"
				type="button"
				class="bx-im-messenger-folder-panel-item__menu-button --focus-visible"
				:aria-label="menuButtonAriaLabel"
				aria-haspopup="menu"
				data-testid="folder-panel-item-menu-button"
				ref="menuButton"
				@click.stop="onMenuButtonClick"
			>
				<BIcon :name="menuIconName" class="bx-im-messenger-folder-panel-item__menu-icon" />
			</button>
		</div>
	`
	};

	const isItemInListView = (list, item) => {
		const itemRect = item.getBoundingClientRect();
		const listRect = list.getBoundingClientRect();
		return itemRect.bottom > listRect.top && itemRect.top < listRect.bottom;
	};

	// From the centre of the tile the popup is bound to down to the centre of the part of the frame the list shows.
	const getFramePointerShift = (list, frame, tile) => {
		const listRect = list.getBoundingClientRect();
		const frameRect = frame.getBoundingClientRect();
		const tileRect = tile.getBoundingClientRect();
		const visibleTop = Math.max(frameRect.top, listRect.top);
		const visibleBottom = Math.min(frameRect.bottom, listRect.bottom);
		return (visibleTop + visibleBottom - (tileRect.top + tileRect.bottom)) / 2;
	};

	const PANEL_TOUR_TARGET = 'panel';

	// The step count never depends on the folders of the user, so the list is a constant of the tour.
	// `image` is the modifier class that carries the illustration of a step; a step without one renders
	// no illustration at all.
	const TOUR_STEPS = Object.freeze([Object.freeze({
		target: PANEL_TOUR_TARGET,
		titleCode: 'IM_MESSENGER_FOLDER_PANEL_TOUR_STEP_1_TITLE',
		textCode: 'IM_MESSENGER_FOLDER_PANEL_TOUR_STEP_1_TEXT',
		buttonCode: 'IM_MESSENGER_FOLDER_PANEL_TOUR_BUTTON_NEXT',
		image: '--folder'
	}), Object.freeze({
		target: im_v2_const.SystemFolderCode.all,
		titleCode: 'IM_MESSENGER_FOLDER_PANEL_TOUR_STEP_2_TITLE',
		textCode: 'IM_MESSENGER_FOLDER_PANEL_TOUR_STEP_2_TEXT_MSGVER_1',
		buttonCode: 'IM_MESSENGER_FOLDER_PANEL_TOUR_BUTTON_NEXT',
		image: '--tasks'
	}), Object.freeze({
		target: im_v2_const.SystemFolderCode.collab,
		titleCode: 'IM_MESSENGER_FOLDER_PANEL_TOUR_STEP_3_TITLE',
		textCode: 'IM_MESSENGER_FOLDER_PANEL_TOUR_STEP_3_TEXT',
		buttonCode: 'IM_MESSENGER_FOLDER_PANEL_TOUR_BUTTON_NEXT',
		image: '--projects'
	}), Object.freeze({
		target: im_v2_const.SystemFolderCode.all,
		titleCode: 'IM_MESSENGER_FOLDER_PANEL_TOUR_STEP_4_TITLE',
		textCode: 'IM_MESSENGER_FOLDER_PANEL_TOUR_STEP_4_TEXT',
		buttonCode: 'IM_MESSENGER_FOLDER_PANEL_TOUR_BUTTON_SETUP',
		image: '--settings'
	})]);

	const POPUP_ID$1 = 'im-folder-panel-onboarding-tour';
	const TITLE_ID = `${POPUP_ID$1}-title`;
	const TEXT_ID = `${POPUP_ID$1}-text`;
	const POPUP_DESIGN_CONTEXT = '--ui-context-content-dark';
	const POPUP_WIDTH$1 = 440;
	const POPUP_BACKGROUND = 'var(--ui-color-accent-soft-element-blue)';
	const POPUP_BORDER_RADIUS = '16px';
	const POPUP_RAIL_GAP = 12;
	const POPUP_ANGLE_OFFSET = 44;
	// middle of the arrow inside the left angle of main.popup: 8px from the top of the angle plus half of its 15px
	const POPUP_ANGLE_ARROW_MIDDLE = 16;
	// without forceTop the core popup flips over a tile standing low on the screen and the pointer leaves the tile
	const POPUP_BIND_OPTIONS = Object.freeze({
		position: 'bottom',
		forceTop: true
	});
	const FOREIGN_DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"], .popup-window';

	// The tour comes from the queue at a moment the user did not choose, so it leaves the focus in a field being typed in
	// and in somebody else's dialog.
	const canTakeFocusFrom = element => {
		if (!element) {
			return true;
		}
		const isEditable = element.matches('input, textarea') || element.isContentEditable;
		return !isEditable && element.closest(FOREIGN_DIALOG_SELECTOR) === null;
	};

	// @vue/component
	const OnboardingTour = {
		name: 'OnboardingTour',
		components: {
			MessengerPopup: im_v2_component_elements_popup.MessengerPopup,
			UiButton: ui_vue3_components_button.Button,
			BIcon: ui_iconSet_api_vue.BIcon,
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			TextSm: ui_system_typography_vue.TextSm,
			Text3Xs: ui_system_typography_vue.Text3Xs
		},
		props: {
			step: {
				type: Number,
				required: true
			},
			/** @type HTMLElement */
			bindElement: {
				type: Object,
				required: true
			},
			/** @type HTMLElement */
			railElement: {
				type: Object,
				required: true
			},
			/** @type HTMLElement */
			listElement: {
				type: Object,
				required: true
			},
			/** @type ?HTMLElement */
			frameElement: {
				type: Object,
				default: null
			}
		},
		emits: ['prev', 'next', 'goto', 'close'],
		computed: {
			POPUP_ID: () => POPUP_ID$1,
			TITLE_ID: () => TITLE_ID,
			TEXT_ID: () => TEXT_ID,
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			currentStep() {
				return TOUR_STEPS[this.step - 1];
			},
			stepCount() {
				return TOUR_STEPS.length;
			},
			isFirstStep() {
				return this.step === 1;
			},
			isLastStep() {
				return this.step === this.stepCount;
			},
			stepCounterLabel() {
				return this.loc('IM_MESSENGER_FOLDER_PANEL_TOUR_COUNTER_ARIA', {
					'#CURRENT#': this.step,
					'#TOTAL#': this.stepCount
				});
			},
			title() {
				return this.loc(this.currentStep.titleCode);
			},
			text() {
				return this.loc(this.currentStep.textCode);
			},
			buttonText() {
				return this.loc(this.currentStep.buttonCode);
			},
			popupConfig() {
				return {
					bindElement: this.bindElement,
					targetContainer: document.body,
					designSystemContext: POPUP_DESIGN_CONTEXT,
					width: POPUP_WIDTH$1,
					padding: 0,
					background: POPUP_BACKGROUND,
					borderRadius: POPUP_BORDER_RADIUS,
					contentBorderRadius: POPUP_BORDER_RADIUS,
					overlay: false,
					autoHide: false,
					closeByEsc: true,
					// the cross of the core popup carries a hardcoded english label, so the tour draws its own
					closeIcon: false,
					animation: 'fading',
					offsetLeft: this.getOffsetLeft(),
					offsetTop: this.getOffsetTop(),
					bindOptions: POPUP_BIND_OPTIONS,
					angle: {
						position: 'left',
						offset: POPUP_ANGLE_OFFSET
					},
					role: 'dialog',
					ariaLabelledBy: TITLE_ID,
					ariaDescribedBy: TEXT_ID
				};
			}
		},
		watch: {
			// The popup of the core is built once, out of the options it was handed then, and a config
			// recomputed for the next step never reaches it on its own. The pointer has to follow the folder
			// the step speaks of, so the step moves the live popup itself.
			step() {
				this.adjustPosition();
			},
			// A tile that leaves the rail during the step is replaced by another one, measured once the rail is laid out
			bindElement: {
				handler() {
					this.adjustPosition();
				},
				flush: 'post'
			},
			frameElement(frameElement) {
				if (frameElement) {
					this.observeHeight(frameElement);
				}
			}
		},
		mounted() {
			this.adjustPosition();
			// The container of the core popup is the node with the dialog role, and it is focusable on its
			// own: the tour is not modal, so the focus is moved there without a trap.
			if (canTakeFocusFrom(document.activeElement)) {
				main_popup.PopupManager.getPopupById(POPUP_ID$1)?.getPopupContainer()?.focus();
			}
			this.listElement.addEventListener('scroll', this.adjustPosition, {
				passive: true
			});
			this.observedHeights = new Map();
			this.resizeObserver = new ResizeObserver(this.onResize);
			this.observeHeight(this.listElement);
			if (this.frameElement) {
				this.observeHeight(this.frameElement);
			}
		},
		beforeUnmount() {
			this.listElement.removeEventListener('scroll', this.adjustPosition);
			this.resizeObserver.disconnect();
		},
		methods: {
			adjustPosition() {
				const popup = main_popup.PopupManager.getPopupById(POPUP_ID$1);
				if (!popup) {
					return;
				}
				popup.setBindElement(this.bindElement);
				popup.setOffset({
					offsetLeft: this.getOffsetLeft(),
					offsetTop: this.getOffsetTop()
				});
				popup.adjustPosition({
					...POPUP_BIND_OPTIONS,
					forceBindPosition: true
				});
			},
			observeHeight(element) {
				if (this.observedHeights.has(element)) {
					return;
				}
				this.observedHeights.set(element, element.clientHeight);
				this.resizeObserver.observe(element);
			},
			// Only the frame depends on the heights: a slider lays the list out later than the window resize, and a folder
			// added to the rail or hidden from it changes the frame while the list keeps its height.
			onResize(entries) {
				let hasHeightChanged = false;
				entries.forEach(({
					target
				}) => {
					const height = target.clientHeight;
					hasHeightChanged = hasHeightChanged || height !== this.observedHeights.get(target);
					this.observedHeights.set(target, height);
				});
				if (hasHeightChanged && this.frameElement) {
					this.adjustPosition();
				}
			},
			getOffsetLeft() {
				const railRight = this.railElement.getBoundingClientRect().right;
				return railRight - this.bindElement.getBoundingClientRect().left + POPUP_RAIL_GAP;
			},
			getOffsetTop() {
				const pointerShift = this.frameElement ? getFramePointerShift(this.listElement, this.frameElement, this.bindElement) : 0;
				return pointerShift - this.bindElement.offsetHeight / 2 - POPUP_ANGLE_OFFSET - POPUP_ANGLE_ARROW_MIDDLE;
			},
			loc(phraseCode, replacements = null) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			},
			stepLabel(number) {
				return this.loc('IM_MESSENGER_FOLDER_PANEL_TOUR_STEP_ARIA', {
					'#NUMBER#': number
				});
			}
		},
		template: `
		<MessengerPopup :id="POPUP_ID" :config="popupConfig" @close="$emit('close')">
			<div class="bx-im-folder-tour__container" :data-step="step" data-testid="im-folder-tour-popup">
				<!-- first in the container so the tab order matches the visual one -->
				<button
					type="button"
					class="bx-im-folder-tour__close"
					:aria-label="loc('IM_MESSENGER_FOLDER_PANEL_TOUR_CLOSE_ARIA')"
					data-testid="im-folder-tour-close-btn"
					@click="$emit('close')"
				>
					<BIcon :name="OutlineIcons.CROSS_L" />
				</button>
				<div v-if="currentStep.image" class="bx-im-folder-tour__image" :class="currentStep.image"></div>
				<div class="bx-im-folder-tour__content">
					<!-- the step is swapped in place, so the new title and text are announced from here;
							 the footer stays out of the region and is not read again on every step -->
					<div class="bx-im-folder-tour__body" aria-live="polite">
						<HeadlineMd
							:id="TITLE_ID"
							tag="div"
							className="bx-im-folder-tour__title"
							data-testid="im-folder-tour-title"
						>
							{{ title }}
						</HeadlineMd>
						<TextSm
							:id="TEXT_ID"
							tag="div"
							className="bx-im-folder-tour__text"
							data-testid="im-folder-tour-text"
						>{{ text }}</TextSm>
					</div>
					<div class="bx-im-folder-tour__footer">
						<div class="bx-im-folder-tour__pagination">
							<button
								type="button"
								class="bx-im-folder-tour__arrow"
								:disabled="isFirstStep"
								:aria-label="loc('IM_MESSENGER_FOLDER_PANEL_TOUR_PREV_ARIA')"
								data-testid="im-folder-tour-prev-btn"
								@click="$emit('prev')"
							>
								<BIcon :name="OutlineIcons.CHEVRON_LEFT_L" />
							</button>
							<!-- the dots are step controls of their own now, so the group is named and they stay
									 in the accessibility tree instead of being hidden behind one label -->
							<div
								class="bx-im-folder-tour__steps"
								role="group"
								:aria-label="stepCounterLabel"
								data-testid="im-folder-tour-counter"
							>
								<button
									v-for="number in stepCount"
									:key="number"
									type="button"
									class="bx-im-folder-tour__step"
									:class="{ '--current': number === step }"
									:aria-label="stepLabel(number)"
									:aria-current="number === step ? 'step' : null"
									:data-testid="'im-folder-tour-step-' + number + '-btn'"
									@click="$emit('goto', number)"
								>
									<Text3Xs v-if="number === step" className="bx-im-folder-tour__step-number">{{ number }}</Text3Xs>
								</button>
							</div>
							<button
								type="button"
								class="bx-im-folder-tour__arrow"
								:disabled="isLastStep"
								:aria-label="loc('IM_MESSENGER_FOLDER_PANEL_TOUR_NEXT_ARIA')"
								data-testid="im-folder-tour-next-btn"
								@click="$emit('next')"
							>
								<BIcon :name="OutlineIcons.CHEVRON_RIGHT_L" />
							</button>
						</div>
						<UiButton
							:size="ButtonSize.MEDIUM"
							:style="AirButtonStyle.FILLED"
							:text="buttonText"
							:dataset="{ testid: 'im-folder-tour-action-btn' }"
							class="bx-im-folder-tour__action"
							@click="$emit('next')"
						/>
					</div>
				</div>
			</div>
		</MessengerPopup>
	`
	};

	// Test label of every item of this menu is `{menu id}-{action}` - the same rule the folder panel item
	// menu follows, so a label never has to be looked up to be known.
	const MENU_ID$1 = 'im-folder-panel-settings-menu';
	class PanelSettingsMenu extends im_v2_lib_menu.BaseMenu {
		static events = {
			openFolderList: 'openFolderList'
		};
		constructor() {
			super();
			this.id = MENU_ID$1;
		}
		getMenuItems() {
			return [this.getCreateItem(), this.getListItem(), this.getSettingsItem(), this.getEditAllItem()];
		}
		getCreateItem() {
			return {
				title: main_core.Loc.getMessage('IM_MESSENGER_FOLDER_PANEL_MENU_CREATE'),
				dataset: {
					testid: `${MENU_ID$1}-create`
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().folder.onClickCreateFolder();
					im_v2_lib_folder.FolderManager.startCreation();
				}
			};
		}
		getListItem() {
			return {
				title: main_core.Loc.getMessage('IM_MESSENGER_FOLDER_PANEL_MENU_LIST'),
				dataset: {
					testid: `${MENU_ID$1}-list`
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().folder.onOpenList();
					this.emit(PanelSettingsMenu.events.openFolderList);
				}
			};
		}
		getEditAllItem() {
			const folder = this.#getCompositeAllFolder();
			if (!folder) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_MESSENGER_FOLDER_PANEL_MENU_EDIT_ALL'),
				dataset: {
					testid: `${MENU_ID$1}-edit-all`
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().folder.onClickEdit({
						folderId: folder.id
					});
					im_v2_lib_folder.FolderManager.openAllFolderSettings();
				}
			};
		}
		getSettingsItem() {
			if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isChatShellNavigationWebAvailable)) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_MESSENGER_FOLDER_PANEL_MENU_SETTINGS'),
				dataset: {
					testid: `${MENU_ID$1}-settings`
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().settings.onOpenFromFolderMenu();
					void im_v2_lib_layout.LayoutManager.getInstance().setLayout({
						name: im_v2_const.Layout.settings
					});
				}
			};
		}

		// The menu stands on no folder, so the "All" folder is found by its code; only a composite one owns
		// a composition to edit, the same condition the card menu of that folder follows.
		#getCompositeAllFolder() {
			const folder = this.store.getters['recent/folders/getByCode'](im_v2_const.SystemFolderCode.all);
			if (!folder || !this.store.getters['recent/folders/isComposite'](folder.id)) {
				return null;
			}
			return folder;
		}
	}

	// @vue/component
	const PanelSettings = {
		name: 'PanelSettings',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		emits: ['openFolderList'],
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline
		},
		created() {
			this.contextMenuManager = new PanelSettingsMenu();
			this.contextMenuManager.subscribe(PanelSettingsMenu.events.openFolderList, () => this.$emit('openFolderList'));
		},
		beforeUnmount() {
			this.contextMenuManager.destroy();
		},
		methods: {
			onSettingsClick() {
				this.contextMenuManager.openMenu({}, this.$refs.icon);
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<button
			type="button"
			class="bx-im-messenger-folder-panel__settings_container --focus-visible"
			aria-haspopup="menu"
			:aria-label="loc('IM_MESSENGER_FOLDER_PANEL_SETTINGS_ARIA_LABEL')"
			data-testid="folder-panel-settings-btn"
			ref="icon"
			@click="onSettingsClick"
		>
			<BIcon
				:name="OutlineIcons.MORE_M"
				:hoverable="true"
				class="bx-im-messenger-folder-panel__settings"
			/>
		</button>
	`
	};

	const POPUP_ID = 'im-folder-panel-sound-volume-onboarding';
	const POPUP_WIDTH = 284;
	// the angle of the core popup rests 23px from the left edge of the card, and the card itself is drawn
	// 40px left of the button: this shift brings the arrow back to the middle of the 26px button
	const POPUP_OFFSET_LEFT = 14;

	// @vue/component
	const SoundVolumeOnboarding = {
		name: 'SoundVolumeOnboarding',
		components: {
			MessengerPopup: im_v2_component_elements_popup.MessengerPopup,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			/** @type HTMLElement */
			anchor: {
				type: Object,
				required: true
			}
		},
		emits: ['shown', 'close'],
		computed: {
			POPUP_ID: () => POPUP_ID,
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			config() {
				return {
					bindElement: this.anchor,
					// the button stands in the footer of the rail, so the card opens above it
					bindOptions: {
						position: 'top'
					},
					width: POPUP_WIDTH,
					offsetLeft: POPUP_OFFSET_LEFT,
					angle: true,
					autoHide: true,
					closeByEsc: true,
					className: 'bx-im-sound-volume-onboarding-popup'
				};
			}
		},
		mounted() {
			void this.reportDisplay();
		},
		methods: {
			// The panel claims the promo on this signal, so it is given only once the card has really reached
			// the screen: a card closed before the first frame leaves the promo for the next visit.
			async reportDisplay() {
				await this.$nextTick();
				await new Promise(resolve => {
					requestAnimationFrame(resolve);
				});
				if (this.$refs.content?.isConnected) {
					this.$emit('shown');
				}
			},
			openSoundSection() {
				this.$emit('close');
				void im_v2_lib_layout.LayoutManager.getInstance().setLayout({
					name: im_v2_const.Layout.settings,
					entityId: im_v2_const.SettingsSection.sound
				});
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<MessengerPopup :id="POPUP_ID" :config="config" @close="$emit('close')">
			<div
				ref="content"
				class="bx-im-sound-volume-onboarding__container --ui-context-content-light"
				data-testid="im-folder-sound-onboarding-popup"
			>
				<div class="bx-im-sound-volume-onboarding__title">
					{{ loc('IM_MESSENGER_FOLDER_PANEL_SOUND_ONBOARDING_TITLE') }}
				</div>
				<div class="bx-im-sound-volume-onboarding__text">
					{{ loc('IM_MESSENGER_FOLDER_PANEL_SOUND_ONBOARDING_TEXT') }}
				</div>
				<button
					type="button"
					class="bx-im-sound-volume-onboarding__action --focus-visible"
					data-testid="im-folder-sound-onboarding-action-btn"
					@click="openSoundSection"
				>
					{{ loc('IM_MESSENGER_FOLDER_PANEL_SOUND_ONBOARDING_ACTION') }}
				</button>
				<button
					type="button"
					class="bx-im-sound-volume-onboarding__close --focus-visible"
					data-testid="im-folder-sound-onboarding-close-btn"
					:aria-label="loc('IM_MESSENGER_FOLDER_PANEL_SOUND_ONBOARDING_CLOSE')"
					@click="$emit('close')"
				>
					<BIcon
						:name="OutlineIcons.CROSS_M"
						color="var(--ui-color-base-white-fixed)"
					/>
				</button>
			</div>
		</MessengerPopup>
	`
	};

	// The vertical places of the panel by slot number: the top of a slot, its middle, the height of its item.

	// The pointer in window coordinates, the ones the library reports it in.

	// The box of the list in the same window coordinates.

	// One rect per item: the top is primary, the middle follows from it.
	const readSlotGeometry = items => {
		const tops = [];
		const middles = [];
		const heights = [];
		items.forEach(item => {
			const {
				top,
				height
			} = item.getBoundingClientRect();
			tops.push(top);
			middles.push(top + height / 2);
			heights.push(height);
		});
		return {
			tops,
			middles,
			heights
		};
	};

	// The top of the dragged item where the pointer holds it; the grab offset is where inside the item the
	// press landed. Thresholds run off the item and not off the pointer, which the grab would otherwise skew.
	// The slots were measured once, in the window as it stood at the press, and scrolling the list moves all
	// of them by the same distance - so adding that distance back brings the item into the system the slots
	// are kept in, and no rect has to be read a second time.
	const getDraggedTop = (pointerY, grabOffsetY, scrolledDistance) => {
		return pointerY - grabOffsetY + scrolledDistance;
	};
	const getDraggedMiddle = (draggedTop, itemHeight) => {
		return draggedTop + itemHeight / 2;
	};

	// Both axes of the box, edges included. Off beside the strip, or up over the header and down onto the
	// footer that stand above and below it, the hand holds the folder over none of the list: there is no
	// place of the panel under it to land the folder in, and nothing for the list to scroll it to. Both
	// halves of the gesture ask this one question, so the reorder and the scroll keep to one border.
	const isInsideList = (pointer, listRect) => {
		const {
			top,
			bottom,
			left,
			right
		} = listRect;
		return pointer.x >= left && pointer.x <= right && pointer.y >= top && pointer.y <= bottom;
	};

	// Walked from the slot the dragged item stands in. A slot is given up only once the dragged middle has
	// passed the middle of that slot, so two items do not swap back and forth while the dragged item stands
	// on the border between them. `while` and not `if`: a fast move passes several middles at once.
	const getLandingSlot = (draggedMiddle, slotMiddles, fromSlot) => {
		let landingSlot = fromSlot;
		while (landingSlot + 1 < slotMiddles.length && draggedMiddle > slotMiddles[landingSlot + 1]) {
			landingSlot += 1;
		}
		while (landingSlot > 0 && draggedMiddle < slotMiddles[landingSlot - 1]) {
			landingSlot -= 1;
		}
		return landingSlot;
	};
	const moveToSlot = (folderIdsBySlot, fromSlot, toSlot) => {
		const reordered = [...folderIdsBySlot];
		const [moved] = reordered.splice(fromSlot, 1);
		reordered.splice(toSlot, 0, moved);
		return reordered;
	};

	// The band along either edge of the list where the gesture asks the list to scroll, and the largest
	// step of one frame. Both in pixels.
	const AUTO_SCROLL_EDGE_ZONE = 48;
	const AUTO_SCROLL_MAX_STEP = 6;

	// Half the height of the list at most: on a list shorter than two zones they would overlap, and the
	// direction of the scroll would then fall to whichever edge is looked at first.
	const getEdgeZoneHeight = listRect => {
		return Math.min(AUTO_SCROLL_EDGE_ZONE, (listRect.bottom - listRect.top) / 2);
	};

	// How deep the pointer stands inside an edge zone, and which edge it is: up the list at the top edge,
	// down the list at the bottom one. The zones never overlap, so at most one of the two terms is left
	// standing, and the place between them comes out as no depth at all.
	const getEdgeDepth = (pointer, listRect, zoneHeight) => {
		const topGap = pointer.y - listRect.top;
		const bottomGap = listRect.bottom - pointer.y;
		return Math.max(zoneHeight - bottomGap, 0) - Math.max(zoneHeight - topGap, 0);
	};

	// The step grows with the depth and keeps its sign. Whole pixels and never less than one: a list that
	// did not move is how the end of the list is told, so a step small enough to be lost to rounding would
	// stop the scroll instead of slowing it down.
	const getStepForDepth = (depth, zoneHeight) => {
		const ramp = AUTO_SCROLL_MAX_STEP * Math.abs(depth) / zoneHeight;
		return Math.sign(depth) * Math.max(Math.round(ramp), 1);
	};

	// How far the list travels in one frame while the pointer holds a folder near its edge.
	const getAutoScrollStep = (pointer, listRect) => {
		// Outside the box there is nowhere for the list to carry the folder to, and this is what keeps the
		// gaps of the depth below from running negative - a place outside the list read as the deepest one
		// inside the zone.
		if (!isInsideList(pointer, listRect)) {
			return 0;
		}
		const zoneHeight = getEdgeZoneHeight(listRect);
		// A panel that was never laid out measures as a list of no height, and no zone of it can be entered.
		if (zoneHeight <= 0) {
			return 0;
		}
		return getStepForDepth(getEdgeDepth(pointer, listRect, zoneHeight), zoneHeight);
	};

	// A folder can be carried past the edge of a list too tall to show at once: the list travels for as
	// long as the hand is held near its edge, and stops the moment the hand leaves the list. The list
	// alone is what this knows about - where the folder lands after the list has moved is the caller's,
	// and it is told of every move by `onScroll`.
	class FolderPanelAutoScroll {
		#container;
		#onScroll;

		// The scroll of the list at the press: this is what the distance the list has travelled since is
		// counted from.
		#startScrollTop = 0;
		// What the list had left to scroll at the press. Measured there and not off `scrollHeight` as the
		// gesture runs: the folder in hand is drawn away from its slot by a transform, and the scrollable
		// area of a list takes in the transformed boxes of its children - so `scrollHeight` mid-gesture
		// answers with room no content fills, and the scroll would carry the list into white space below
		// the last folder. At the press nothing is shifted yet, so this number is the content alone.
		#maxScrollTop = 0;
		#step = 0;
		#frameId = null;
		constructor({
			container,
			onScroll
		}) {
			this.#container = container;
			this.#onScroll = onScroll;
		}
		start() {
			this.#startScrollTop = this.#container.scrollTop;
			this.#maxScrollTop = this.#container.scrollHeight - this.#container.clientHeight;
		}
		follow(pointer) {
			const step = getAutoScrollStep(pointer, this.#container.getBoundingClientRect());
			if (step === 0) {
				this.stop();
				return;
			}
			this.#step = step;
			this.#scheduleFrame();
		}

		// The whole list travels by the same distance when it scrolls, so this one number is all a snapshot
		// of the places of the list needs to stay usable - no rect is read a second time.
		get scrolled() {
			return this.#container.scrollTop - this.#startScrollTop;
		}
		stop() {
			this.#step = 0;
			if (this.#frameId !== null) {
				cancelAnimationFrame(this.#frameId);
				this.#frameId = null;
			}
		}
		#scheduleFrame() {
			if (this.#frameId !== null) {
				return;
			}
			this.#frameId = requestAnimationFrame(() => this.#tick());
		}

		// One step of the list per frame. The pointer sends no move of its own meanwhile, so the caller is
		// told of the travel and settles what the list has carried under the hand.
		#tick() {
			this.#frameId = null;
			const scrollTopBefore = this.#container.scrollTop;
			this.#container.scrollTop = Math.min(scrollTopBefore + this.#step, this.#maxScrollTop);

			// The end of the list: it has nothing left to give, and the frames would run on for nothing. The
			// top of the list is told the same way, by the clamp of the browser at zero.
			if (this.#container.scrollTop === scrollTopBefore) {
				this.stop();
				return;
			}
			this.#onScroll();
			this.#scheduleFrame();
		}
	}

	// The server takes the visible folders whole and refuses a set that does not match them, and a folder can
	// be deleted or created on another device while the gesture lasts. So an order is put against the folders
	// as they stand at the drop: what they have lost leaves it, what they have gained joins the tail.
	const orderFolderIds = (folderIds, orderedIds) => {
		const known = new Set(folderIds);
		const kept = orderedIds.filter(folderId => known.has(folderId));
		const keptIds = new Set(kept);
		return [...kept, ...folderIds.filter(folderId => !keptIds.has(folderId))];
	};
	const isSameOrder = (ids, otherIds) => {
		return ids.length === otherIds.length && ids.every((folderId, index) => folderId === otherIds[index]);
	};

	// The model of the gesture. The slots of the panel are its vertical places: measured at the press, they
	// stand still until the drop, and the folders travel between them. Every slot the hand reaches reorders
	// the registry at once, so a folder the hand is passing over moves because it has taken another place in
	// the list. The folder in hand is the one exception: it is drawn away from the top of the slot it holds
	// by a shift, so that it follows the hand instead of the place it has just taken. The list itself can
	// scroll under the hand while all this happens, and it carries every slot along by one and the same
	// distance - so the snapshot of the press keeps standing and the scroll is answered by that number.

	const EVENT_NAMESPACE = 'BX.Messenger.v2.Component.FolderDragManager';
	const DRAGGABLE_EXTENSION = 'ui.draganddrop.draggable';

	// Neither the library nor its sensors carry a delay of their own: without one the gesture would begin
	// on the very first press and take the plain opening of a folder with it.
	const HOLD_DELAY = 200;

	// What `indexOf` answers for a node outside the panel, kept as the idle value of a slot.
	const NO_SLOT = -1;

	// The idle value of the folder in hand: no folder of the registry carries it.
	const NO_FOLDER = 0;

	// The contract with `components/item.js`: an item of the panel is found by this selector and carries
	// the id of its folder in `data-folder-id`. The markup of the item changes, this block changes with it.
	const ITEM_SELECTOR = '.bx-im-messenger-folder-panel__item';
	function getFolderId(element) {
		return Number(element.dataset.folderId);
	}
	class FolderDragManager extends main_core_events.EventEmitter {
		static events = {
			start: 'start',
			move: 'move',
			end: 'end'
		};
		#container;
		#canStart;
		#libraryHandlers;
		#draggable = null;
		#autoScroll;
		#slots = null;
		// The box of the list, read at the press along with the places. The list scrolls under the hand and
		// its content travels, the box of the list itself standing still - so one reading holds for the
		// whole gesture. It is read once for a second reason as well: `#followPointer` runs on every frame
		// of the scroll, right after the frame has written `scrollTop`, and a rect read there would have
		// the browser lay the page out again at every one of them.
		#listRect = null;
		// The slot the folder in hand stands in now: the reorder carries it on from the slot the press
		// found it in, so this is where the shift of the folder is measured from.
		#draggedSlot = NO_SLOT;
		// The folder in hand by its id, which is how the list as it stands is asked where that folder is
		// now: a folder deleted next door mid-gesture carries every folder below it up a place, and the
		// slot of the press then names a neighbour of the one the hand holds.
		#draggedFolderId = NO_FOLDER;
		#initialIds = [];
		// The pointer as it was last seen, and the grip inside the item the library measured at the press.
		// Kept because the list scrolling under a hand that stands still gets no move of the pointer to
		// read the two off: the frames of the scroll settle the landing slot from these.
		#lastPointer = {
			x: 0,
			y: 0
		};
		#grabOffsetY = 0;
		constructor({
			container,
			canStart
		}) {
			super();
			this.setEventNamespace(EVENT_NAMESPACE);
			this.#container = container;
			this.#canStart = canStart;
			this.#autoScroll = new FolderPanelAutoScroll({
				container,
				onScroll: () => this.#followPointer()
			});
			// Bound once and kept: the library is handed the same reference on subscribing and unsubscribing.
			this.#libraryHandlers = new Map([['beforeStart', this.#handleBeforeStart.bind(this)], ['start', this.#handleStart.bind(this)], ['move', this.#handleMove.bind(this)], ['end', this.#handleEnd.bind(this)]]);
		}
		async init() {
			// The library takes a real node and throws on anything else.
			if (!main_core.Type.isDomNode(this.#container)) {
				return;
			}
			const {
				Draggable
			} = await main_core.Runtime.loadExtension(DRAGGABLE_EXTENSION);

			// The panel can be gone by the time the extension arrives, and a live instance would leave the
			// sensors of the library listening on the document after the panel has left the screen.
			if (this.#container === null) {
				return;
			}

			// HEADLESS is the only mode that touches no markup: the items are drawn by `v-for` over the
			// folder registry, and every other mode hides the source of the gesture. `dragElement` is left
			// out on purpose - the library then falls back to the item, which carries no handle of its own.
			this.#draggable = new Draggable({
				container: this.#container,
				draggable: ITEM_SELECTOR,
				delay: HOLD_DELAY,
				type: Draggable.HEADLESS
			});
			for (const [eventName, handler] of this.#libraryHandlers) {
				this.#draggable.subscribe(eventName, handler);
			}
		}
		destroy() {
			if (this.#draggable !== null) {
				for (const [eventName, handler] of this.#libraryHandlers) {
					this.#draggable.unsubscribe(eventName, handler);
				}
				this.#draggable.destroy();
				this.#draggable = null;
			}
			this.#container = null;
			this.#resetDrag();
			// Let go after the gesture has been given up, and not before: the frames of the scroll are
			// stopped through this very instance.
			this.#autoScroll = null;
		}
		#handleBeforeStart(event) {
			if (!this.#canStart()) {
				event.preventDefault();
			}
		}

		// One snapshot of the items for both the slot of the source and the geometry, and the geometry is
		// read once: the slots are the places of the panel, and the reorder of the gesture only changes
		// which folder stands in each of them.
		#handleStart(event) {
			const {
				source
			} = event.getData();
			const items = this.#readItems();
			const draggedSlot = items.indexOf(source);
			if (draggedSlot === NO_SLOT) {
				return;
			}
			const {
				top,
				bottom,
				left,
				right
			} = this.#container.getBoundingClientRect();
			this.#slots = readSlotGeometry(items);
			this.#listRect = {
				top,
				bottom,
				left,
				right
			};
			this.#draggedSlot = draggedSlot;
			this.#draggedFolderId = getFolderId(source);
			this.#autoScroll.start();
			// Taken here and not on `beforeStart`: that one can be turned down, and the snapshot of a
			// gesture that never began would stay behind. This is where the gesture is known to have begun.
			this.#initialIds = this.#readFolderIds();
			this.emit(FolderDragManager.events.start, {
				folderId: this.#draggedFolderId
			});
		}
		#handleMove(event) {
			if (!this.#isDragging()) {
				return;
			}
			const {
				clientX,
				clientY,
				pointerOffsetY: grabOffsetY
			} = event.getData();
			this.#lastPointer = {
				x: clientX,
				y: clientY
			};
			this.#grabOffsetY = grabOffsetY;
			this.#autoScroll.follow(this.#lastPointer);
			this.#followPointer();
		}

		// The landing slot is settled from the geometry and not from the `over` of the library: `over` is
		// sent only for an item other than the source, and the source is drawn away from its slot rather
		// than taken out of the flow. Called on a move of the pointer and again on every frame of the auto
		// scroll, which carries the slots under a pointer that stands still.
		#followPointer() {
			const {
				tops: slotTops,
				middles: slotMiddles,
				heights: slotHeights
			} = this.#slots;
			const draggedTop = getDraggedTop(this.#lastPointer.y, this.#grabOffsetY, this.#autoScroll.scrolled);

			// A slot is given up only while the hand stands over the list - the very box the scroll of the
			// gesture asks about. The library reports the pointer wherever it goes on the document, and off
			// the list there is nothing to reorder by: the run would go on following the up and down of a
			// hand that has left the panel, and in a strip too tall to show at once it would carry the
			// folder through slots the hand never stood over. The folder in hand goes on following the
			// pointer meanwhile, and a hand held at an edge inside the list still scrolls it - which is the
			// road the slots out of sight are reached by.
			if (isInsideList(this.#lastPointer, this.#listRect)) {
				const draggedMiddle = getDraggedMiddle(draggedTop, slotHeights[this.#draggedSlot]);
				const landingSlot = getLandingSlot(draggedMiddle, slotMiddles, this.#draggedSlot);
				if (landingSlot !== this.#draggedSlot) {
					this.#reorderTo(landingSlot);
				}
			}

			// Measured off the slot the folder holds now, the landing one after the reorder above: the hand
			// is where it is, whatever place the folder has taken under it. The scrolled distance is in the
			// top of the item as well, so the item stays under the hand while its slot travels away.
			this.emit(FolderDragManager.events.move, {
				shift: draggedTop - slotTops[this.#draggedSlot],
				isOrderChanged: this.#isOrderChanged(this.#readFolderIds())
			});
		}

		// The order of the gesture goes to the model and no further: the send waits for the drop, and the
		// panel redraws the run of folders from the registry as it stands.
		#reorderTo(landingSlot) {
			const folderIds = this.#readFolderIds();
			// The place of the folder in hand in the list as it stands, and not the slot of the press: the
			// two part company the moment the list loses a folder above the one the hand holds.
			const draggedIndex = folderIds.indexOf(this.#draggedFolderId);
			// A folder deleted next door mid-gesture is none to move, and it leaves the list shorter than
			// the slots the press measured - a slot the list no longer reaches is no place to move one to.
			if (draggedIndex === NO_SLOT || landingSlot >= folderIds.length) {
				return;
			}
			void im_v2_application_core.Core.getStore().dispatch('recent/folders/sort', moveToSlot(folderIds, draggedIndex, landingSlot));
			this.#draggedSlot = landingSlot;
		}
		#handleEnd() {
			if (!this.#isDragging()) {
				return;
			}

			// Read before the state of the gesture is dropped: the order of the press is part of that
			// state. The way back is put against the folders as they stand, so a folder deleted or created
			// next door mid-gesture is not in it.
			const folderIds = this.#readFolderIds();
			const isOrderChanged = this.#isOrderChanged(folderIds);
			const previousIds = orderFolderIds(folderIds, this.#initialIds);

			// The panel gives up the shift of the folder in hand on this event, and the folder settles into
			// the slot it already holds.
			this.emit(FolderDragManager.events.end);
			this.#resetDrag();
			if (!isOrderChanged) {
				return;
			}

			// The library calls this handler and has nowhere to await it, and the refusal is answered
			// inside, so nothing of the send escapes.
			void this.#saveOrder(folderIds, previousIds);
		}

		// The one question the move and the drop both ask. Asked of the folders as they stand and not kept
		// as a flag: a folder carried away and brought back is where it began, and a flag would go on
		// saying it had been moved.
		#isOrderChanged(folderIds) {
			return !isSameOrder(folderIds, orderFolderIds(folderIds, this.#initialIds));
		}

		// The order the gesture built stands in the model already, so the drop only takes it to the server -
		// and gives the model the order of the press back if the server turns it down.
		async #saveOrder(folderIds, previousIds) {
			try {
				await new im_v2_provider_service_folder.FolderService().sort(folderIds);
			} catch {
				// The way back is put only against the order this very send left behind: the gesture is over
				// the moment the folder is let go, and the next one can have moved the folders since.
				if (isSameOrder(this.#readFolderIds(), folderIds)) {
					await im_v2_application_core.Core.getStore().dispatch('recent/folders/sort', previousIds);
				}

				// The sort reports nothing of its own: left silent, a refusal would read as a folder that
				// simply travelled back on its own.
				im_v2_lib_notifier.Notifier.onDefaultError();
			}
		}
		#isDragging() {
			return this.#draggedSlot !== NO_SLOT;
		}
		#readItems() {
			return [...this.#container.querySelectorAll(ITEM_SELECTOR)];
		}

		// The order of the registry and not of the markup: the panel is drawn from this very list, so a slot
		// number is the place of its folder here. Read off the items it would lag behind - the redraw of the
		// framework waits for the end of the task, and two moves of the pointer can share one.
		#readFolderIds() {
			return im_v2_application_core.Core.getStore().getters['recent/folders/getVisibleList'].map(folder => folder.id);
		}

		// The one place the state of a gesture is given up, and the frames of the auto scroll are part of
		// that state: both the drop and the panel going away come through here, and a frame left behind
		// would go on carrying the list after the hand has let the folder go.
		#resetDrag() {
			this.#autoScroll?.stop();
			this.#slots = null;
			this.#listRect = null;
			this.#draggedSlot = NO_SLOT;
			this.#draggedFolderId = NO_FOLDER;
			this.#initialIds = [];
			this.#lastPointer = {
				x: 0,
				y: 0
			};
			this.#grabOffsetY = 0;
		}
	}

	const SectionCode = Object.freeze({
		manage: 'manage',
		navigate: 'navigate'
	});

	// Test label of every item of this menu is `{menu id}-{action}` - the same rule the folder list item
	// menu follows, so a label never has to be looked up to be known.
	const MENU_ID = 'im-folder-panel-item-menu';
	class PanelItemMenu extends im_v2_lib_menu.BaseMenu {
		static events = {
			openFolderList: 'openFolderList'
		};
		constructor() {
			super();
			this.id = MENU_ID;
		}
		getMenuItems() {
			if (this.#isSystemFolder()) {
				return [this.getEditAllItem(), this.getReadAllItem(), this.getMuteItem(), this.getHideItem(), this.getListItem()];
			}
			return [...this.groupItems([this.getUpdateItem(), this.getMuteItem(), this.getHideItem(), this.getDeleteItem()], SectionCode.manage), ...this.groupItems([this.getListItem()], SectionCode.navigate)];
		}
		getMenuGroups() {
			if (this.#isSystemFolder()) {
				return [];
			}
			return [{
				code: SectionCode.manage
			}, {
				code: SectionCode.navigate
			}];
		}
		getEditAllItem() {
			// Only a composite folder owns a composition to edit; the remaining system folders are filled
			// by the server and keep the navigation item alone.
			if (!this.#isCompositeFolder()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_EDIT_ALL'),
				dataset: {
					testid: `${MENU_ID}-edit-all`
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().folder.onClickEdit({
						folderId: this.context.folderId,
						subSection: im_v2_lib_analytics.AnalyticsSubSection.folderContextMenu
					});
					im_v2_lib_folder.FolderManager.openAllFolderSettings();
				}
			};
		}
		getUpdateItem() {
			return {
				title: main_core.Loc.getMessage('IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_UPDATE'),
				dataset: {
					testid: `${MENU_ID}-update`
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().folder.onClickEdit({
						folderId: this.context.folderId,
						subSection: im_v2_lib_analytics.AnalyticsSubSection.folderContextMenu
					});
					void im_v2_lib_layout.LayoutManager.getInstance().setLayout({
						name: im_v2_const.Layout.updateFolder,
						entityId: String(this.context.folderId)
					});
				}
			};
		}

		// The right to hide is the answer of the server alone - the rule stands over the sources of the
		// general list, and the client keeps no registry of those. A folder that gave no answer may not be
		// hidden: there is no third state for the missing field to mean. No confirmation either, the folder
		// list screen brings the folder back.
		getHideItem() {
			if (this.context.canHide !== true) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_HIDE'),
				dataset: {
					testid: `${MENU_ID}-hide`
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().folder.onClickHide({
						folderId: this.context.folderId,
						subSection: im_v2_lib_analytics.AnalyticsSubSection.folderContextMenu
					});
					void new im_v2_provider_service_folder.FolderService().hide(this.context.folderId);
				}
			};
		}

		// The rule of the folder, one slot for both halves of it: the title says what the click does, the way
		// the mute item of a chat does. A folder the server refuses a rule gets no item at all - a greyed out
		// item would offer an action that does not exist.
		getMuteItem() {
			if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isFolderMuteAvailable) || this.#isUnmutableFolder()) {
				return null;
			}
			const isMuted = this.#isMutedFolder();
			const titleCode = isMuted ? 'IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_UNMUTE' : 'IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_MUTE';
			return {
				title: main_core.Loc.getMessage(titleCode),
				dataset: {
					testid: `${MENU_ID}-mute`
				},
				onClick: () => {
					void new im_v2_provider_service_folder.FolderService().setMuted(this.context.folderId, !isMuted);
				}
			};
		}
		getDeleteItem() {
			return {
				title: main_core.Loc.getMessage('IM_MESSENGER_FOLDER_PANEL_ITEM_MENU_DELETE'),
				design: ui_system_menu.MenuItemDesign.Alert,
				dataset: {
					testid: `${MENU_ID}-delete`
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().folder.onClickDelete({
						folderId: this.context.folderId,
						subSection: im_v2_lib_analytics.AnalyticsSubSection.folderContextMenu
					});
					FolderDeleteAction.run(this.context.folderId);
				}
			};
		}
		getListItem() {
			return {
				title: main_core.Loc.getMessage('IM_MESSENGER_FOLDER_PANEL_MENU_LIST'),
				dataset: {
					testid: `${MENU_ID}-list`
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().folder.onOpenList(im_v2_lib_analytics.AnalyticsSubSection.folderContextMenu);
					this.emit(PanelItemMenu.events.openFolderList);
				}
			};
		}
		getReadAllItem() {
			if (!this.#hasReadAllOperation()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIB_MENU_READ_ALL_CHATS'),
				icon: ui_iconSet_api_core.Outline.CHATS_WITH_CHECK,
				dataset: {
					testid: `${MENU_ID}-read-all`
				},
				onClick: () => this.#onReadAllClick()
			};
		}
		#hasReadAllOperation() {
			if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isChatShellNavigationWebAvailable)) {
				return false;
			}
			return im_v2_lib_menu.ReadAllOperation.isAvailableFor(this.context.folder);
		}
		#onReadAllClick() {
			im_v2_lib_analytics.Analytics.getInstance().recentHeaderMenu.onReadAllFolderFromFolderMenu(this.context.folder);
			im_v2_lib_menu.ReadAllOperation.runByFolder(this.context.folder);
		}
		#isUnmutableFolder() {
			return im_v2_const.UnmutableSystemFolderCodes.includes(this.context.folder?.code);
		}
		#isMutedFolder() {
			return this.context.folder?.isMuted === true;
		}
		#isSystemFolder() {
			return this.context.folderType === im_v2_const.FolderType.system;
		}
		#isCompositeFolder() {
			return this.store.getters['recent/folders/isComposite'](this.context.folderId);
		}
	}

	const TOUR_QUEUE_ID = 'im-folder-all-onboarding-tour';
	class TourLauncher extends QueuedLauncher {
		constructor() {
			super(TOUR_QUEUE_ID);
		}
	}

	const NO_TOUR_STEP = 0;
	const FIRST_TOUR_STEP = 1;
	const LAST_TOUR_STEP = TOUR_STEPS.length;
	const SOUND_ONBOARDING_QUEUE_ID = 'im-folder-panel-sound-volume-onboarding';

	// The state of the gesture in one place: the folder in hand, the shift it is drawn with and whether
	// the gesture has put that folder anywhere else. The folders the hand is passing over need no state of
	// their own - they have taken another place in the list, and the panel draws the list.

	// A function and not a module-level constant: the gesture assigns its fields one by one, so a shared
	// object would carry the previous gesture's state into the next one.
	function createDefaultDragState() {
		return {
			folderId: null,
			shift: 0,
			isOrderChanged: false
		};
	}

	// @vue/component
	const FolderPanel = {
		name: 'FolderPanel',
		components: {
			PanelSettings,
			PanelItem,
			FolderListSettings,
			OnboardingTour,
			SoundVolumeOnboarding,
			FolderAllSettingsBanner,
			BitrixGptFolderPromo
		},
		data() {
			return {
				showFolderList: false,
				tourStep: NO_TOUR_STEP,
				drag: createDefaultDragState(),
				isSelectionTravelling: false,
				soundOnboardingAnchor: null,
				isSoundOnboardingVisible: false
			};
		},
		computed: {
			// The panel draws the registry and nothing else, gesture or no gesture: the gesture reorders the
			// registry itself, and an item moves because its folder has taken another place here. So a folder
			// the registry has lost while the gesture runs leaves the panel with it on its own, because the
			// source the panel draws from is never swapped out for another one during the gesture.
			folderList() {
				return this.$store.getters['recent/folders/getVisibleList'];
			},
			selection() {
				const slot = this.folderList.findIndex(folder => isSelectedFolder(folder));
				return {
					folderId: this.folderList[slot]?.id ?? null,
					slot
				};
			},
			hasAllFolder() {
				return Boolean(this.$store.getters['recent/folders/getByCode'](im_v2_const.SystemFolderCode.all));
			},
			// No active folder means no plate at all: resting in the first slot would read as "All" chosen.
			// The active folder in hand hides it too - there the card carries the background itself.
			isSelectionVisible() {
				return this.selection.folderId !== null && this.selection.folderId !== this.drag.folderId;
			},
			highlightedTourTarget() {
				const target = TOUR_STEPS[this.tourStep - 1]?.target ?? null;
				if (target === null || target === PANEL_TOUR_TARGET) {
					return target;
				}
				const item = this.getFolderElement(target);
				const list = this.$refs.list;
				return item && list && isItemInListView(list, item) ? target : null;
			},
			tourAnchorElement() {
				const target = this.highlightedTourTarget;
				if (target !== null && target !== PANEL_TOUR_TARGET) {
					return this.getFolderElement(target);
				}
				return this.getFolderElement(im_v2_const.SystemFolderCode.all) ?? this.getFirstFolderElement();
			},
			isPanelHighlighted() {
				return this.highlightedTourTarget === PANEL_TOUR_TARGET;
			},
			isTourVisible() {
				return this.tourStep !== NO_TOUR_STEP;
			}
		},
		watch: {
			// Whether the folder itself changed is about the previous state, and nothing computed can answer
			// it: the plate travels only there, and takes any other change of slot at once.
			selection(current, previous) {
				this.isSelectionTravelling = current.folderId !== previous.folderId;
			}
		},
		created() {
			this.itemElements = new Map();
			this.isUnmounting = false;
			this.tourLauncher = new TourLauncher();
			this.soundOnboardingLauncher = new QueuedLauncher(SOUND_ONBOARDING_QUEUE_ID);
			this.focusBeforeTour = null;
			// The owner of the gesture is a class instance and stays out of reactive state: a Vue proxy
			// around it breaks the access to its private fields on `destroy`.
			this.dragManager = null;
			this.contextMenuManager = new PanelItemMenu();
			this.contextMenuManager.subscribe(PanelItemMenu.events.openFolderList, this.onOpenFolderList);
		},
		mounted() {
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.messenger.onClose, this.onMessengerClose);
			// the root of the settings component is the button itself, and the promo card points at it
			this.soundOnboardingAnchor = this.$refs.settings?.$el ?? null;
			this.startTour();
			this.startSoundOnboarding();
			this.initDragManager();
		},
		beforeUnmount() {
			this.isUnmounting = true;
			this.tourLauncher.cancel();
			this.soundOnboardingLauncher.cancel();
			main_core_events.EventEmitter.unsubscribe(im_v2_const.EventType.messenger.onClose, this.onMessengerClose);
			this.contextMenuManager.destroy();
			this.dragManager?.destroy();
		},
		methods: {
			openFolderLayout(layout) {
				const layoutManager = im_v2_lib_layout.LayoutManager.getInstance();
				const targetLayout = layout.name === im_v2_const.Layout.folderAll ? layoutManager.resolveLayoutEntityId(layout) : layout;
				main_core_events.EventEmitter.emit(im_v2_const.EventType.recent.closeNestedList);
				void layoutManager.setLayout(targetLayout);
			},
			onSelectFolder(folder) {
				const layout = im_v2_lib_folder.FolderManager.getFolderLayout(folder);
				if (!layout) {
					return;
				}
				im_v2_lib_analytics.Analytics.getInstance().folder.onOpenFolder(folder);
				if (im_v2_lib_folder.FolderManager.isFolderLayout(layout.name)) {
					this.openFolderLayout(layout);
					return;
				}
				void im_public.Messenger.openNavigationItem({
					id: layout.name
				});
			},
			onFolderContextMenu(folder, event) {
				const raisedByPointer = event.button === 2;
				const target = raisedByPointer ? {
					left: event.pageX,
					top: event.pageY
				} : this.itemElements.get(folder.id) ?? event.currentTarget;
				this.contextMenuManager.openMenu(this.getFolderMenuContext(folder), target);
			},
			// The button of the item opens the menu of the right click at itself and takes the focus back
			// once the menu closes.
			onFolderMenuButton(folder, button) {
				this.contextMenuManager.openMenuFromKeyboard(this.getFolderMenuContext(folder), button);
			},
			getFolderMenuContext(folder) {
				return {
					folderId: folder.id,
					folderType: folder.type,
					folder,
					canHide: folder.canHide
				};
			},
			onOpenFolderList() {
				this.showFolderList = true;
			},
			initDragManager() {
				this.dragManager = new FolderDragManager({
					container: this.$refs.list,
					// The tour scrolls the panel to the folder its step speaks of and aims a popup at that
					// item, so a folder travelling under the popup would leave it pointing at a place its
					// folder has left.
					canStart: () => this.canStartDragging()
				});
				this.dragManager.subscribe(FolderDragManager.events.start, this.onDragStart);
				this.dragManager.subscribe(FolderDragManager.events.move, this.onDragMove);
				this.dragManager.subscribe(FolderDragManager.events.end, this.onDragEnd);
				void this.dragManager.init();
			},
			canStartDragging() {
				return !this.isTourVisible;
			},
			onDragStart(event) {
				this.drag.folderId = event.getData().folderId;
			},
			onDragMove(event) {
				const {
					shift,
					isOrderChanged
				} = event.getData();

				// The fields and not a fresh `drag`: only the folder in hand is drawn with a shift, and a
				// new object would redraw the whole panel on every move of the pointer.
				this.drag.shift = shift;
				this.drag.isOrderChanged = isOrderChanged;
			},
			// The order is in the model already, so the panel only drops the shift and the folder in hand
			// settles into the slot it holds. The whole state goes at once here: it happens once per gesture,
			// so the redraw it costs is the cheaper half of the trade.
			onDragEnd() {
				this.drag = createDefaultDragState();
			},
			// The folder in hand goes where the hand holds it and not where its slot is; every other folder
			// stands in its slot, because the gesture has moved it there in the list.
			getShift(folder) {
				return folder.id === this.drag.folderId ? this.drag.shift : 0;
			},
			// A gesture that has moved the folder ends with a click of the browser the user never made, and
			// the item is a button. So the folder in hand steps out of the way of the pointer for as long as
			// its place is changed: the release lands in the list under it, and the click the browser then
			// aims at the common ancestor of the press and the release has no handler to reach.
			isReordered(folder) {
				return this.drag.isOrderChanged && folder.id === this.drag.folderId;
			},
			startTour() {
				if (!im_v2_lib_promo.PromoManager.getInstance().needToShow(im_v2_const.PromoId.folderAllOnboarding)) {
					return;
				}
				void this.tourLauncher.request(() => {
					if (this.isUnmounting || !im_v2_lib_promo.PromoManager.getInstance().needToShow(im_v2_const.PromoId.folderAllOnboarding) || !isMessengerOnTop()) {
						this.tourLauncher.finish();
						return;
					}
					this.focusBeforeTour = document.activeElement;
					this.setTourStep(FIRST_TOUR_STEP);
				});
			},
			setTourStep(step) {
				this.scrollTourTargetIntoView(step);
				this.tourStep = step;
				if (step === LAST_TOUR_STEP) {
					this.markTourAsWatched();
				}
			},
			onTourNext() {
				if (this.tourStep < LAST_TOUR_STEP) {
					this.setTourStep(this.tourStep + 1);
					return;
				}
				this.openAllFolderSettings();
			},
			onTourPrev() {
				if (this.tourStep > FIRST_TOUR_STEP) {
					this.setTourStep(this.tourStep - 1);
				}
			},
			onTourGoto(step) {
				if (step !== this.tourStep) {
					this.setTourStep(step);
				}
			},
			onTourClose() {
				if (this.isUnmounting) {
					return;
				}
				if (this.isTourVisible) {
					this.markTourAsWatched();
				}
				this.finishTour();
			},
			onMessengerClose() {
				this.isUnmounting = true;
				this.hideTour();
				this.tourLauncher.cancel();
				this.isSoundOnboardingVisible = false;
				this.soundOnboardingLauncher.cancel();
			},
			openAllFolderSettings() {
				// the user goes on to the settings screen rather than back to where the tour came in
				this.focusBeforeTour = null;
				this.hideTour();
				im_v2_lib_folder.FolderManager.openAllFolderSettings();
			},
			finishTour() {
				this.hideTour();
				this.returnFocus();
			},
			returnFocus() {
				restoreFocus(this.focusBeforeTour, this.$refs.container);
			},
			getFocusFallback() {
				return this.$refs.container;
			},
			hideTour() {
				this.tourStep = NO_TOUR_STEP;
				this.tourLauncher.finish();
			},
			markTourAsWatched() {
				void im_v2_lib_promo.PromoManager.getInstance().markAsWatched(im_v2_const.PromoId.folderAllOnboarding);
			},
			startSoundOnboarding() {
				if (!this.canShowSoundOnboarding()) {
					return;
				}
				void this.soundOnboardingLauncher.request(() => {
					if (this.isUnmounting || !this.canShowSoundOnboarding() || !isMessengerOnTop()) {
						this.soundOnboardingLauncher.finish();
						return;
					}
					this.isSoundOnboardingVisible = true;
				});
			},
			// The three-dots button comes with the folders, the settings item inside its menu with the shell
			// navigation, and the two flags do not coincide. The card sends the user to the settings, so it
			// follows the flag of the entry point and not the flag of the button it hangs on.
			canShowSoundOnboarding() {
				return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isChatShellNavigationWebAvailable) && this.soundOnboardingAnchor !== null && im_v2_lib_promo.PromoManager.getInstance().needToShow(im_v2_const.PromoId.soundVolume);
			},
			// The card reports itself once it has really reached the screen, so a card the queue let out over
			// a messenger already on its way out leaves the promo for the next visit.
			onSoundOnboardingShown() {
				if (!im_v2_lib_promo.PromoManager.getInstance().needToShow(im_v2_const.PromoId.soundVolume)) {
					this.closeSoundOnboarding();
					return;
				}
				void im_v2_lib_promo.PromoManager.getInstance().markAsWatched(im_v2_const.PromoId.soundVolume);
			},
			closeSoundOnboarding() {
				this.isSoundOnboardingVisible = false;
				this.soundOnboardingLauncher.finish();
			},
			registerItemElement(folderId, item) {
				if (item) {
					this.itemElements.set(folderId, item.$el);
					return;
				}
				this.itemElements.delete(folderId);
			},
			scrollTourTargetIntoView(step) {
				const {
					target
				} = TOUR_STEPS[step - 1];
				const item = target === PANEL_TOUR_TARGET ? this.getFirstFolderElement() : this.getFolderElement(target);
				item?.scrollIntoView({
					block: 'nearest'
				});
			},
			getFolderElement(code) {
				const folder = this.folderList.find(item => item.code === code);
				return folder ? this.itemElements.get(folder.id) : null;
			},
			getFirstFolderElement() {
				return this.itemElements.get(this.folderList[0]?.id);
			}
		},
		template: `
		<div class="bx-im-messenger-folder-panel__wrapper">
			<div
				class="bx-im-messenger-folder-panel__container"
				data-testid="folder-panel-container"
				tabindex="-1"
				ref="container"
			>
				<div
					class="bx-im-messenger-folder-panel__list --hidden-scroll"
					data-testid="folder-panel-list"
					ref="list"
				>
					<div
						class="bx-im-messenger-folder-panel__items"
						:class="{ 'ui-highlighter': isPanelHighlighted }"
						data-testid="folder-panel-items"
						ref="items"
					>
						<div
							v-if="isSelectionVisible"
							class="bx-im-messenger-folder-panel__selection"
							:class="{ '--travelling': isSelectionTravelling }"
							:style="{ '--im-folder-panel__slot': selection.slot }"
							data-testid="folder-panel-selection"
						></div>
						<PanelItem
							v-for="folder in folderList"
							:key="folder.id"
							:item="folder"
							:highlighted="folder.code === highlightedTourTarget"
							:dragged="folder.id === drag.folderId"
							:reordered="isReordered(folder)"
							:shift="getShift(folder)"
							:hasMenuButton="hasAllFolder"
							:ref="(item) => registerItemElement(folder.id, item)"
							@click="onSelectFolder(folder)"
							@contextmenu.prevent="onFolderContextMenu(folder, $event)"
							@openMenu="onFolderMenuButton(folder, $event)"
						/>
					</div>
				</div>
				<div class="bx-im-messenger-folder-panel__footer" data-testid="folder-panel-footer">
					<PanelSettings ref="settings" @openFolderList="onOpenFolderList" />
				</div>
			</div>
			<Transition name="bx-im-folder-list-panel">
				<FolderListSettings v-if="showFolderList" @close="showFolderList = false" />
			</Transition>
			<OnboardingTour
				v-if="isTourVisible"
				:step="tourStep"
				:bindElement="tourAnchorElement"
				:railElement="$refs.container"
				:listElement="$refs.list"
				:frameElement="isPanelHighlighted ? $refs.items : null"
				@prev="onTourPrev"
				@next="onTourNext"
				@goto="onTourGoto"
				@close="onTourClose"
			/>
			<SoundVolumeOnboarding
				v-if="isSoundOnboardingVisible"
				:anchor="soundOnboardingAnchor"
				@shown="onSoundOnboardingShown"
				@close="closeSoundOnboarding"
			/>
			<FolderAllSettingsBanner v-if="hasAllFolder" :getFocusFallback="getFocusFallback" />
			<BitrixGptFolderPromo :getFolderElement="getFolderElement" />
		</div>
	`
	};

	const LayoutComponentMap = {
		[im_v2_const.Layout.chat]: {
			list: im_v2_component_list_container_recent.RecentListContainer,
			content: im_v2_component_content_chat.ChatContent
		},
		[im_v2_const.Layout.createChat]: {
			list: im_v2_component_list_container_recent.RecentListContainer,
			content: im_v2_component_content_chatForms_forms.CreateChatContent
		},
		[im_v2_const.Layout.updateChat]: {
			list: im_v2_component_list_container_recent.RecentListContainer,
			content: im_v2_component_content_chatForms_forms.UpdateChatContent
		},
		[im_v2_const.Layout.createFolder]: {
			list: im_v2_component_list_container_recent.RecentListContainer,
			content: im_v2_component_content_folderForms.FolderCreation
		},
		[im_v2_const.Layout.updateFolder]: {
			list: im_v2_component_list_container_recent.RecentListContainer,
			content: im_v2_component_content_folderForms.FolderUpdateContent
		},
		[im_v2_const.Layout.copyCollab]: {
			list: im_v2_component_list_container_recent.RecentListContainer,
			content: im_v2_component_content_chatForms_forms.CollabV2CopyContent
		},
		[im_v2_const.Layout.channel]: {
			list: im_v2_component_list_container_channel.ChannelListContainer,
			content: im_v2_component_content_chat.ChatContent
		},
		[im_v2_const.Layout.notification]: {
			list: im_v2_component_list_container_recent.RecentListContainer,
			content: im_v2_component_content_notification.NotificationContent
		},
		[im_v2_const.Layout.openlines]: {
			content: im_v2_component_content_openlines.OpenlinesContent
		},
		[im_v2_const.Layout.openlinesV2]: {
			list: im_v2_component_list_container_openline.OpenlineListContainer,
			content: im_v2_component_content_openlinesV2.OpenlinesV2Content
		},
		[im_v2_const.Layout.conference]: {
			list: im_v2_component_list_container_recent.RecentListContainer,
			content: im_v2_component_content_chat.ChatContent
		},
		[im_v2_const.Layout.settings]: {
			content: im_v2_component_content_settings.SettingsContent
		},
		[im_v2_const.Layout.copilot]: {
			list: im_v2_component_list_container_aiAssistant.AiAssistantListContainer,
			content: im_v2_component_content_chat.ChatContent
		},
		[im_v2_const.Layout.collab]: {
			list: im_v2_component_list_container_collab.CollabListContainer,
			content: im_v2_component_content_chat.ChatContent
		},
		[im_v2_const.Layout.vibecodeApp]: {
			list: im_v2_component_list_container_vibecodeApp.VibecodeAppListContainer,
			content: im_v2_component_content_chat.ChatContent
		},
		[im_v2_const.Layout.market]: {
			content: im_v2_component_content_market.MarketContent
		},
		[im_v2_const.Layout.taskComments]: {
			list: im_v2_component_list_container_task.TaskListContainer,
			content: im_v2_component_content_chat.ChatContent
		},
		[im_v2_const.Layout.meeting]: {
			list: im_v2_component_list_container_meeting.MeetingListContainer,
			content: im_v2_component_content_chat.ChatContent
		},
		[im_v2_const.Layout.folder]: {
			list: im_v2_component_list_container_folder.PersonalFolderListContainer,
			content: im_v2_component_content_chat.ChatContent
		},
		[im_v2_const.Layout.folderAll]: {
			list: im_v2_component_list_container_folder.AllFolderListContainer,
			content: im_v2_component_content_chat.ChatContent
		},
		[im_v2_const.Layout.folderAllSettings]: {
			list: im_v2_component_list_container_folder.AllFolderListContainer,
			content: im_v2_component_content_folderForms.AllFolderSettings
		}
	};

	// Layouts with no list of their own: on the left they show the list of the section where plain chats
	// live, picked in `listComponent()` of the root component. Their entries above stay as the fallback
	// for the case when that section is the chats one. The list is closed and manual - a new layout
	// without a list of its own belongs here only by a deliberate decision, and layouts with no list at
	// all (openlines, settings, market) do not belong here.
	const LayoutsWithRegularChatsList = new Set([im_v2_const.Layout.createChat, im_v2_const.Layout.updateChat, im_v2_const.Layout.createFolder, im_v2_const.Layout.updateFolder, im_v2_const.Layout.copyCollab, im_v2_const.Layout.notification, im_v2_const.Layout.conference]);

	// @vue/component
	const Messenger = {
		name: 'MessengerRoot',
		components: {
			ListNavigator: im_v2_component_list_navigator.ListNavigator,
			OpenlinesContent: im_v2_component_content_openlines.OpenlinesContent,
			DesktopOverlay,
			FolderPanel,
			PlayerBar: im_v2_component_playerBar.PlayerBar
		},
		provide() {
			return {
				[im_v2_lib_a11y.CHAT_DETAIL_FOCUS_CONTEXT]: this.focusContext
			};
		},
		setup() {
			// A class instance must stay out of the reactive state, and the context coordinates the detail
			// areas of this messenger instance alone - it goes down together with it.
			const focusContext = new im_v2_lib_a11y.ChatDetailFocusContext();
			ui_vue3.onBeforeUnmount(() => focusContext.destroy());
			return {
				focusContext
			};
		},
		data() {
			return {
				openlinesContentOpened: false
			};
		},
		computed: {
			layout() {
				return this.$store.getters['application/getLayout'];
			},
			layoutName() {
				return this.layout.name;
			},
			entityId() {
				return this.layout.entityId;
			},
			hasListComponent() {
				return Boolean(this.listComponent);
			},
			listComponent() {
				// A layout with no list of its own shows the list of the section where plain chats live
				// now. Its own map entry is the fallback of that rule: with no All folder the resolver
				// answers with the chats layout and the entry is taken after all.
				const listLayoutName = LayoutsWithRegularChatsList.has(this.layoutName) ? im_v2_lib_folder.FolderManager.getRegularChatsLayout().name : this.layoutName;
				return LayoutComponentMap[listLayoutName].list;
			},
			contentComponent() {
				return LayoutComponentMap[this.layoutName].content;
			},
			isOpenline() {
				return this.layout.name === im_v2_const.Layout.openlines;
			},
			isFolderAvailable() {
				return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isChatFoldersWebAvailable);
			},
			isPlayerBarShown() {
				if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isBackgroundAudioPlaybackAvailable)) {
					return false;
				}
				return im_v2_lib_playback.PlaybackService.getInstance().getSnapshot() !== null;
			},
			layoutContentClasses() {
				return {
					'--with-player-bar': this.isPlayerBarShown,
					'--with-folder-panel': this.isFolderAvailable
				};
			},
			containerClasses() {
				return {
					'--dark-theme': im_v2_lib_theme.ThemeManager.isDarkTheme(),
					'--light-theme': im_v2_lib_theme.ThemeManager.isLightTheme(),
					'--desktop': im_v2_lib_desktop.DesktopManager.isDesktop(),
					'--air-design': im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isAirDesignEnabled)
				};
			}
		},
		watch: {
			layoutName: {
				handler(newLayoutName) {
					if (newLayoutName !== im_v2_const.Layout.openlines) {
						return;
					}
					this.openlinesContentOpened = true;
				},
				immediate: true
			}
		},
		created() {
			// before the init: the address of the page is read there, and a thread named by it asks for a
			// panel of the sidebar through this very emitter
			im_v2_lib_router.Router.bindEvents({
				emitter: this.getEmitter()
			});
			im_v2_lib_init.InitManager.init();
			// emit again because external code expects to receive it after the messenger is opened (not via quick-access).
			im_v2_lib_counter.CounterManager.getInstance().emitCounters();
			im_v2_lib_layout.LayoutManager.getInstance().bindEvents({
				emitter: this.getEmitter()
			});
			im_v2_lib_bulkActions.BulkActionsManager.getInstance().bindEvents({
				emitter: this.getEmitter()
			});
			im_v2_lib_pageContext.ChatPageContextManager.init();
			im_v2_lib_logger.Logger.warn('MessengerRoot created');
			void this.getLayoutManager().prepareInitialLayout();
		},
		mounted() {
			im_v2_lib_escManager.EscManager.getInstance().register({
				messengerContainer: this.$refs.container,
				context: {
					emitter: this.getEmitter()
				}
			});
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.slider.onClose, this.handleSliderClose);
			main_core_events.EventEmitter.emit(im_v2_const.EventType.messenger.onReady);
		},
		beforeUnmount() {
			this.getLayoutManager().destroy();
			im_v2_lib_escManager.EscManager.getInstance().unregister();
			main_core_events.EventEmitter.unsubscribe(im_v2_const.EventType.slider.onClose, this.handleSliderClose);
			main_core_events.EventEmitter.emit(im_v2_const.EventType.messenger.onClose);
		},
		methods: {
			onSelectChat({
				layoutName,
				dialogId
			}) {
				void this.getLayoutManager().setLayout({
					name: layoutName,
					entityId: dialogId,
					params: layoutName === this.layoutName ? this.layout.params : {}
				});
			},
			getLayoutManager() {
				return im_v2_lib_layout.LayoutManager.getInstance();
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			handleSliderClose() {
				main_core_events.EventEmitter.emit(im_v2_const.EventType.messenger.onClose);
			}
		},
		template: `
		<div class="bx-im-messenger__scope bx-im-messenger__container --ui-context-content-light" :class="containerClasses" ref="container" data-testid="im-messenger">
			<div class="bx-im-messenger__layout_container">
				<div class="bx-im-messenger__layout_content" :class="layoutContentClasses">
					<FolderPanel v-if="isFolderAvailable" />
					<div v-if="hasListComponent" class="bx-im-messenger__list_container">
						<ListNavigator :listComponent="listComponent" @selectChat="onSelectChat" />
					</div>
					<PlayerBar v-if="isPlayerBarShown" />
					<div class="bx-im-messenger__content_container" :class="{'--with-list': hasListComponent}">
						<div class="bx-im-messenger__content_layout">
							<div v-if="openlinesContentOpened" class="bx-im-messenger__openlines_container" :class="{'--hidden': !isOpenline}">
								<OpenlinesContent v-show="isOpenline" :entityId="entityId" />
							</div>
							<component v-if="!isOpenline" :is="contentComponent" :entityId="entityId" />
						</div>
					</div>
				</div>
			</div>
		</div>
		<DesktopOverlay />
	`
	};

	exports.Messenger = Messenger;

})(this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {}, BX.Event, BX, window, BX, BX, BX.Vue3, BX.Messenger.Integration.Viewer, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.Content, BX.Messenger.v2.Component, BX.Messenger.v2.Const, BX.Messenger.v2.Css, BX.Messenger.v2.Css, BX.Messenger.v2.Css, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Component.Desktop, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX, BX.SidePanel, BX.Messenger.v2.Lib, BX.UI.IconSet, window, BX.UI.System.Typography.Vue, BX.Vue3.Components, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Application, BX.Messenger.v2.Service, BX.Messenger.v2.Component.Elements, BX.Main, BX.UI.Accessibility, BX.Messenger.v2.Lib, BX.UI, BX.UI.System, BX.UI.System, BX.Messenger.v2.Lib, BX.UI, BX.UI.Vue3.Components, window, BX.UI.System, BX.UI.IconSet, BX.Messenger.v2.Component.Content, BX.Messenger.v2.Component.Content, BX.Messenger.v2.Component.Content, BX.Messenger.v2.Component.Content, BX.Messenger.v2.Component.Content, BX.Messenger.v2.Component.Content, BX.Messenger.v2.Component.Content, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.IM.V2.Component.List.Container);
//# sourceMappingURL=messenger.bundle.js.map
