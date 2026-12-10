/**
 * @module bitrix-gpt/button
 */
jn.define('bitrix-gpt/button', (require, exports, module) => {
	const { startButtonBroker } = require('bitrix-gpt/button/broker');
	const { isVoiceWidgetAvailable } = require('bitrix-gpt/button/availability');
	const { Uuid } = require('utils/uuid');
	const { isSameWidget, isVoiceButtonVisible, getVisiblePage } = require('bitrix-gpt/button/visibility');
	const { VoiceSessionClient, VoiceSessionProtocol } = require('bitrix-gpt/voice-session');
	const { requireLazy } = require('require-lazy');
	const { VoicePreference, VOICE_PREFERENCE_CHANGED_EVENT } = require('bitrix-gpt/voice-preference');
	const { OnboardingProtocol, OnboardingEvents } = require('bitrix-gpt/onboarding/protocol');
	const {
		FALLBACK_NOTIFY_EVENT, FALLBACK_NOTIFY_RESULT_EVENT, FALLBACK_REVOKE_EVENT, RecognitionChatIntent,
	} = VoiceSessionProtocol;
	const clients = new WeakMap();
	let widgetLoading = null;

	function loadVoiceWidget()
	{
		widgetLoading ??= requireLazy('bitrix-gpt/voice-widget', false).then((widget) => {
			if (!widget?.VoiceWidgetPresenter)
			{
				throw new Error('voice_widget_load_failed');
			}

			return widget;
		}).catch((error) => {
			widgetLoading = null;

			throw error;
		});

		return widgetLoading;
	}

	class VoiceButton
	{
		constructor(layout, getContext, isAvailable = isVoiceWidgetAvailable, loadWidget = loadVoiceWidget)
		{
			this.layout = layout;
			this.getContext = getContext;
			this.isAvailable = isAvailable;
			this.loadWidget = loadWidget;
			this.openRevision = 0;
			this.id = Uuid.getV4();
			this.available = false;
			this.availabilityRevision = 0;
			this.requestedAvailable = false;
			this.revision = 0;
			this.disposed = false;
			this.visible = false;
			this.wasActiveTab = false;
			this.presenter = null;
			this.presenterLoading = null;
			this.fallbackNotification = null;
			this.fallbackDeliveryResult = null;
			this.fallbackDeliveryId = 0;
			this.onboardingVisible = false;
			/** @type {GptOnboardingLease|null} */
			this.onboardingLease = null;
			/** @type {GptOnboardingOpenAttempt|null} */
			this.onboardingOpen = null;
			this.onboarding = null;
			this.onOnboardingRequest = (lease) => {
				if (lease?.clientId !== this.id || this.onboardingLease?.ownerToken === lease.ownerToken)
				{
					return;
				}

				if (this.disposed || !OnboardingProtocol.isPresentationCurrent(lease.ownerToken))
				{
					BX.postComponentEvent(OnboardingEvents.CLOSED, [lease], 'background');

					return;
				}
				this.onboardingLease = lease;
				void this.showOnboarding(lease);
			};

			this.onOnboardingRevoke = (lease) => {
				if (lease?.clientId === this.id && lease.ownerToken === this.onboardingLease?.ownerToken)
				{
					this.cancelOnboarding();
				}
			};
			this.recording = new VoiceSessionClient({
				clientId: this.id,
				getContext: () => ({ url: component.publicUrl.split('?')[0], ...this.getContext() }),
				isActive: () => !this.disposed && this.available && (this.visible || Boolean(this.presenter?.widget)),
				onOpenChat: async (dialogId, isNavigationCurrent, analytics) => {
					const { openVoiceChat } = await this.ensurePresenter();
					await this.presenter.whenClosed();
					const canNavigate = () => !this.disposed && isNavigationCurrent();
					if (!canNavigate())
					{
						throw new Error('chat_navigation_cancelled');
					}
					await openVoiceChat(dialogId, canNavigate, analytics);
				},
			});
			let buttonStateKey = null;
			this.unsubscribeFallback = this.recording.subscribe((snapshot) => {
				if (!this.canShowOnboarding())
				{
					this.cancelOnboarding();
				}

				if (this.onboardingOpen?.commandSent)
				{
					this.onboardingOpen.visible ||= snapshot.visible;
					if (this.onboardingOpen.visible && !snapshot.visible && !this.presenter?.opening)
					{
						this.completeOnboardingOpen();
					}
				}
				const fallback = snapshot.recognitionFallback;
				const fallbackKey = fallback ? `${fallback.attemptId}:${fallback.stage}:${snapshot.visible}` : null;
				const key = `${fallbackKey}:${this.canShowOnboarding()}`;
				if (key !== buttonStateKey)
				{
					buttonStateKey = key;
					if (this.fallbackNotification && !this.isFallbackNotificationCurrent(this.fallbackNotification))
					{
						this.revokeFallbackNotification();
					}
					this.publishButtonVisibility();
				}
			});
			this.onFallbackNotify = (delivery) => {
				if (delivery?.clientId === this.id)
				{
					void this.showFallbackNotification(delivery);
				}
			};

			this.onFallbackRevoke = (delivery) => {
				if (delivery?.clientId !== this.id)
				{
					return;
				}
				this.fallbackDeliveryId = Math.max(this.fallbackDeliveryId, delivery.deliveryId);
				if (this.fallbackNotification?.deliveryId === delivery.deliveryId)
				{
					this.revokeFallbackNotification();
				}
				else
				{
					const shown = this.fallbackDeliveryResult?.deliveryId === delivery.deliveryId
						&& this.fallbackDeliveryResult.status === 'shown';
					this.reportFallbackDelivery(delivery, shown);
				}
			};
			this.onShown = () => this.setAvailable(this.requestedAvailable);

			this.onHidden = () => {
				this.openRevision++;

				return this.onShown();
			};

			// iOS sends onViewHidden only after the transition has finished.
			this.onWillHide = () => {
				this.revision++;
				this.onboardingVisible = false;
				this.cancelOnboarding();
				this.publishButtonVisibility();
				if (!this.presenter?.opening && !this.presenter?.widget && !this.recording?.getSnapshot().visible)
				{
					this.hideButton();
				}
			};

			this.onAppPaused = () => {
				this.hideButton();
				void this.recording?.collapse('background');
			};

			this.onTabSelected = () => {
				this.hideButton();
				void this.recording?.collapse('navigation');

				return this.onShown();
			};
			this.onStreamTabSelected = () => this.onShown();
			this.onRemoved = () => this.dispose();
			this.onVerify = ({ clientIds } = {}) => {
				if (this.visible && clientIds?.includes(this.id))
				{
					void this.verifyVisibility();
				}
			};

			this.onPreferenceChanged = ({ enabled }) => {
				if (enabled === false)
				{
					void this.recording?.collapse();
				}

				void this.setAvailable(this.requestedAvailable);
			};

			this.onTap = ({ clientId, ownerToken = null }) => {
				if (clientId === this.id && (ownerToken || (this.available && this.visible)))
				{
					void this.open(ownerToken);
				}
			};
			layout.on('onViewShown', this.onShown);
			layout.on('onViewWillHidden', this.onWillHide);
			layout.on('onViewHidden', this.onHidden);
			layout.on('onViewRemoved', this.onRemoved);
			BX.addCustomEvent('BitrixGPT.Button:tap', this.onTap);
			BX.addCustomEvent(OnboardingEvents.REQUEST, this.onOnboardingRequest);
			BX.addCustomEvent(OnboardingEvents.REVOKE, this.onOnboardingRevoke);
			BX.addCustomEvent(FALLBACK_NOTIFY_EVENT, this.onFallbackNotify);
			BX.addCustomEvent(FALLBACK_REVOKE_EVENT, this.onFallbackRevoke);
			BX.addCustomEvent('onTabsSelected', this.onTabSelected);
			BX.addCustomEvent('stream.tabs:onTabSelected', this.onStreamTabSelected);
			BX.addCustomEvent('onAppPaused', this.onAppPaused);
			BX.addCustomEvent('onAppActive', this.onShown);
			BX.addCustomEvent('BitrixGPT.Button:ready', this.onShown);
			BX.addCustomEvent('BitrixGPT.Button:verify', this.onVerify);
			BX.addCustomEvent(VOICE_PREFERENCE_CHANGED_EVENT, this.onPreferenceChanged);
		}

		/**
		 * @param {GptOnboardingLease} lease
		 * @return {Promise<void>}
		 */
		async showOnboarding(lease)
		{
			const revision = this.revision;
			try
			{
				const { GptOnboarding } = await requireLazy('bitrix-gpt/onboarding', false);
				if (this.onboardingLease !== lease || revision !== this.revision
					|| !OnboardingProtocol.isPresentationCurrent(lease.ownerToken) || !this.canShowOnboarding())
				{
					this.closeOnboarding(lease);

					return;
				}
				this.onboarding ??= new GptOnboarding({
					canShow: () => this.canShowOnboarding(),
					prepare: (preparedLease) => this.setAvailable(
						this.requestedAvailable,
						() => OnboardingProtocol.isPresentationCurrent(preparedLease.ownerToken) && this.canShowOnboarding(),
					),
					onClosed: (closedLease) => this.closeOnboarding(closedLease),
					onTargetClick: (targetLease) => BX.postComponentEvent(OnboardingEvents.CLAIM, [targetLease], 'background'),
				});
				await this.onboarding.show(lease);
			}
			catch (error)
			{
				console.error(error);
				this.closeOnboarding(lease);
			}
		}

		/** @param {GptOnboardingLease} lease */
		closeOnboarding(lease)
		{
			if (this.onboardingLease === lease)
			{
				this.onboardingLease = null;
				BX.postComponentEvent(OnboardingEvents.CLOSED, [lease], 'background');
			}
		}

		cancelOnboarding()
		{
			if (this.onboarding?.attempt)
			{
				this.onboarding.cancel();
			}
			else if (this.onboardingLease)
			{
				this.closeOnboarding(this.onboardingLease);
			}
		}

		async setAvailable(available, canContinue = () => true)
		{
			this.requestedAvailable = available;
			const revision = ++this.availabilityRevision;
			const enabled = available && await this.isAvailable();
			if (this.disposed || revision !== this.availabilityRevision || !canContinue())
			{
				return;
			}

			this.available = enabled;
			if (!enabled)
			{
				this.hideButton();

				return;
			}

			await this.refreshVisibility(canContinue);
		}

		hideButton()
		{
			this.availabilityRevision++;
			this.revision++;
			this.openRevision++;
			this.visible = false;
			this.onboardingVisible = false;
			this.cancelOnboarding();
			this.revokeFallbackNotification();
			this.publishButtonVisibility();
		}

		async refreshVisibility(canContinue = () => true)
		{
			const revision = ++this.revision;
			const isCurrent = () => !this.disposed && revision === this.revision && canContinue();
			try
			{
				const state = await this.readVisibility(isCurrent);
				if (state)
				{
					this.visible = state.visible;
					this.onboardingVisible = state.onboardingVisible;
					this.publishButtonVisibility();
				}
			}
			catch
			{
				if (isCurrent())
				{
					this.hideButton();
				}
			}
		}

		/**
		 * The recheck asked by the broker only hides the button. A client that stays visible publishes nothing,
		 * so the broker keeps the client it has chosen for the button.
		 */
		async verifyVisibility()
		{
			const revision = this.revision;
			const isCurrent = () => !this.disposed && revision === this.revision;
			try
			{
				const state = await this.readVisibility(isCurrent);
				if (state?.visible === false)
				{
					this.revision++;
					this.visible = false;
					this.onboardingVisible = false;
					this.publishButtonVisibility();
				}
			}
			catch
			{
				if (isCurrent())
				{
					this.hideButton();
				}
			}
		}

		async readVisibility(isCurrent)
		{
			const navigator = PageManager.getNavigator();
			const navigation = await navigator.getNavigationContext();
			if (!isCurrent())
			{
				return null;
			}
			const rootVisible = navigation.isTabActive === true || await navigator.checkIsVisibleAsync();
			if (!isCurrent())
			{
				return null;
			}
			const modalStack = navigation.presentedItem
				? await navigation.presentedItem.getStack()
				: [];
			if (!isCurrent())
			{
				return null;
			}
			const visiblePage = await getVisiblePage(navigator);
			if (!isCurrent())
			{
				return null;
			}

			const root = navigation.children?.[0];
			const rootControl = root?.jsObjectName && globalThis[root.jsObjectName];
			const selectedRootControl = rootControl?.nestedWidgets?.()[rootControl.getCurrentItem()?.id];
			this.wasActiveTab ||= navigation.isTabActive === true;
			// An outgoing tab can keep its window visible until the native transition finishes.
			const inactiveTab = this.wasActiveTab && navigation.isTabActive === false;
			const visible = !inactiveTab && isVoiceButtonVisible({
				navigation,
				rootVisible,
				isRoot: isSameWidget(rootControl, this.layout) || isSameWidget(selectedRootControl, this.layout),
				widgetCode: this.getContext().widgetCode,
				voiceWidgetCode: this.id,
				modalStack,
				visiblePage,
			});

			return { visible, onboardingVisible: visible && navigation.isTabActive !== false };
		}

		canShowOnboarding()
		{
			return !this.disposed && this.available && this.requestedAvailable && this.visible
				&& this.onboardingVisible && !Application.isBackground() && VoicePreference.isEnabled()
				&& !this.presenter?.widget && !this.presenter?.opening && !this.presenter?.closing
				&& this.recording.canOpenIdle();
		}

		publishButtonVisibility()
		{
			if (!this.canShowOnboarding())
			{
				this.cancelOnboarding();
			}

			if (this.fallbackNotification && !this.isFallbackNotificationCurrent(this.fallbackNotification))
			{
				this.revokeFallbackNotification();
			}
			BX.postComponentEvent('BitrixGPT.Button:change', [{
				clientId: this.id,
				visible: this.available && this.visible,
				disposed: this.disposed,
				onboardingEligible: this.canShowOnboarding(),
				fallbackDeliveryResult: this.disposed ? this.fallbackDeliveryResult : null,
			}], 'background');
		}

		getFallbackLayout()
		{
			if (this.presenter?.opening || this.presenter?.closing
				|| (this.recording.getSnapshot().visible && !this.presenter?.widget))
			{
				return null;
			}

			return this.presenter?.widget || this.layout;
		}

		isFallbackNotificationCurrent(notification)
		{
			const fallback = this.recording.getSnapshot().recognitionFallback;

			return this.fallbackNotification === notification && !notification.revoked
				&& !this.disposed && this.available && this.visible
				&& fallback?.attemptId === notification.attemptId && fallback.stage === notification.stage
				&& RecognitionChatIntent.isAllowed(notification.attemptId)
				&& !RecognitionChatIntent.has(notification.attemptId)
				&& (!notification.layoutWidget || notification.layoutWidget === this.getFallbackLayout());
		}

		async showFallbackNotification(delivery)
		{
			if (delivery.deliveryId <= this.fallbackDeliveryId)
			{
				if (this.fallbackNotification?.deliveryId !== delivery.deliveryId)
				{
					const shown = this.fallbackDeliveryResult?.deliveryId === delivery.deliveryId
						&& this.fallbackDeliveryResult.status === 'shown';
					this.reportFallbackDelivery(delivery, shown);
				}

				return;
			}
			this.fallbackDeliveryId = delivery.deliveryId;
			const fallback = this.recording.getSnapshot().recognitionFallback;
			if (this.disposed || !this.available || !this.visible
				|| fallback?.attemptId !== delivery.attemptId || fallback.stage !== delivery.stage)
			{
				this.reportFallbackDelivery(delivery, false);

				return;
			}
			this.revokeFallbackNotification();
			const notification = { ...delivery, shown: false, revoked: false, toast: null };
			this.fallbackNotification = notification;
			try
			{
				const { showRecognitionFallback } = await this.ensurePresenter();
				await this.refreshVisibility();
				notification.layoutWidget = this.getFallbackLayout();
				if (notification.layoutWidget && this.isFallbackNotificationCurrent(notification))
				{
					notification.toast = showRecognitionFallback({
						stage: notification.stage,
						layoutWidget: notification.layoutWidget,
						isCurrent: () => this.isFallbackNotificationCurrent(notification),
						onOpenChat: () => {
							void this.recording.openRecognitionChat({ attemptId: notification.attemptId });
							this.revokeFallbackNotification();
						},
					});
					notification.shown = Boolean(notification.toast);
				}
			}
			catch (error)
			{
				console.error(error);
			}
			finally
			{
				this.reportFallbackDelivery(notification, notification.shown);
				if (!notification.shown && this.fallbackNotification === notification)
				{
					this.fallbackNotification = null;
				}
			}
		}

		reportFallbackDelivery({ attemptId, stage, clientId, deliveryId }, shown)
		{
			const result = { attemptId, stage, clientId, deliveryId, status: shown ? 'shown' : 'notShown' };
			if (!this.fallbackDeliveryResult || this.fallbackDeliveryResult.deliveryId <= deliveryId)
			{
				this.fallbackDeliveryResult = result;
			}
			BX.postComponentEvent(FALLBACK_NOTIFY_RESULT_EVENT, [result], 'background');
		}

		revokeFallbackNotification()
		{
			const notification = this.fallbackNotification;
			if (!notification)
			{
				return;
			}
			this.fallbackNotification = null;
			notification.revoked = true;
			try
			{
				notification.toast?.close();
			}
			catch (error)
			{
				console.error(error);
			}
			this.reportFallbackDelivery(notification, notification.shown);
		}

		ensurePresenter()
		{
			this.presenterLoading ??= this.loadWidget().then((widget) => {
				if (this.disposed)
				{
					throw new Error('voice_button_disposed');
				}
				this.presenter ??= new widget.VoiceWidgetPresenter({
					session: this.recording,
					parentWidget: this.layout,
					widgetCode: this.id,
					onWidgetChanged: () => {
						this.completeOnboardingOpen();
						this.publishButtonVisibility();
					},
				});

				return widget;
			}).catch((error) => {
				this.presenterLoading = null;

				throw error;
			});

			return this.presenterLoading;
		}

		completeOnboardingOpen()
		{
			const claim = this.onboardingOpen;
			if (claim)
			{
				this.onboardingOpen = null;
				BX.postComponentEvent(OnboardingEvents.CLAIM_RELEASED, [{ ownerToken: claim.ownerToken }], 'background');
			}
		}

		startOnboardingOpen(ownerToken)
		{
			if (this.onboardingOpen)
			{
				return false;
			}

			if (ownerToken)
			{
				if (!OnboardingProtocol.isOpenCurrent(ownerToken) || !this.canShowOnboarding())
				{
					BX.postComponentEvent(OnboardingEvents.CLAIM_RELEASED, [{ ownerToken }], 'background');

					return false;
				}
				this.onboardingOpen = { ownerToken, commandSent: false, visible: false };
			}

			return true;
		}

		async open(ownerToken = null)
		{
			if (!this.startOnboardingOpen(ownerToken))
			{
				return;
			}
			const revision = ++this.openRevision;
			const isCurrent = () => !this.disposed && this.available && this.visible && revision === this.openRevision
				&& (!ownerToken || (OnboardingProtocol.isOpenCurrent(ownerToken) && this.canShowOnboarding()));
			const fallback = this.recording.getSnapshot().recognitionFallback;
			if (fallback && isCurrent())
			{
				void this.recording.openRecognitionChat({ attemptId: fallback.attemptId });

				return;
			}

			try
			{
				await this.setAvailable(this.requestedAvailable, isCurrent);
				if (!isCurrent())
				{
					return;
				}
				await this.ensurePresenter();
				if (!isCurrent())
				{
					return;
				}
				const currentFallback = this.recording.getSnapshot().recognitionFallback;
				if (currentFallback)
				{
					void this.recording.openRecognitionChat({ attemptId: currentFallback.attemptId });
				}
				else
				{
					await this.openRecording(ownerToken);
				}
			}
			catch (error)
			{
				console.error(error);
			}
			finally
			{
				if (ownerToken && !this.onboardingOpen?.commandSent)
				{
					this.completeOnboardingOpen();
				}
			}
		}

		async openRecording(ownerToken)
		{
			if (ownerToken)
			{
				this.onboardingOpen.commandSent = true;
			}
			const accepted = await this.recording.open(ownerToken ? { onlyIfIdle: true, requestId: ownerToken } : {});
			if (ownerToken && accepted === false && !this.presenter?.opening)
			{
				this.completeOnboardingOpen();
			}
		}

		dispose()
		{
			this.disposed = true;
			this.cancelOnboarding();
			this.completeOnboardingOpen();
			this.revokeFallbackNotification();
			this.unsubscribeFallback();
			this.revision++;
			this.openRevision++;
			this.available = false;
			this.publishButtonVisibility();
			this.presenter?.dispose();
			void this.recording?.dispose();
			this.layout.off('onViewShown', this.onShown);
			this.layout.off('onViewWillHidden', this.onWillHide);
			this.layout.off('onViewHidden', this.onHidden);
			this.layout.off('onViewRemoved', this.onRemoved);
			BX.removeCustomEvent('BitrixGPT.Button:tap', this.onTap);
			BX.removeCustomEvent(OnboardingEvents.REQUEST, this.onOnboardingRequest);
			BX.removeCustomEvent(OnboardingEvents.REVOKE, this.onOnboardingRevoke);
			BX.removeCustomEvent(FALLBACK_NOTIFY_EVENT, this.onFallbackNotify);
			BX.removeCustomEvent(FALLBACK_REVOKE_EVENT, this.onFallbackRevoke);
			BX.removeCustomEvent('onTabsSelected', this.onTabSelected);
			BX.removeCustomEvent('stream.tabs:onTabSelected', this.onStreamTabSelected);
			BX.removeCustomEvent('onAppPaused', this.onAppPaused);
			BX.removeCustomEvent('onAppActive', this.onShown);
			BX.removeCustomEvent('BitrixGPT.Button:ready', this.onShown);
			BX.removeCustomEvent('BitrixGPT.Button:verify', this.onVerify);
			BX.removeCustomEvent(VOICE_PREFERENCE_CHANGED_EVENT, this.onPreferenceChanged);
			clients.delete(this.layout);
		}
	}

	function setVoiceButton(layout, visible, getContext = () => ({}))
	{
		if (!layout || (!visible && !clients.has(layout)))
		{
			return;
		}

		if (!clients.has(layout))
		{
			clients.set(layout, new VoiceButton(layout, getContext));
		}

		const client = clients.get(layout);
		if (visible)
		{
			client.getContext = getContext;
		}

		void client.setAvailable(visible);
	}

	module.exports = { setVoiceButton, VoiceButton, startButtonBroker };
});
