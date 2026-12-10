/**
 * @module bitrix-gpt/button/broker
 */
/* global nativeRequire */
jn.define('bitrix-gpt/button/broker', (require, exports, module) => {
	const { requireLazy } = require('require-lazy');
	const { Uuid } = require('utils/uuid');
	const { OnboardingProtocol, OnboardingEvents } = require('bitrix-gpt/onboarding/protocol');
	const { isVoiceWidgetAvailable } = require('bitrix-gpt/button/availability');
	const { VoiceSessionProtocol } = require('bitrix-gpt/voice-session');
	const { VoicePreference, VOICE_PREFERENCE_CHANGED_EVENT } = require('bitrix-gpt/voice-preference');
	const {
		COMMAND_EVENT, STATE_EVENT, FALLBACK_NOTIFY_EVENT, FALLBACK_NOTIFY_RESULT_EVENT, FALLBACK_REVOKE_EVENT,
	} = VoiceSessionProtocol;

	class ButtonBroker
	{
		constructor(button, events = BX)
		{
			this.button = button;
			this.events = events;
			this.visibleClients = new Set();
			this.activeTaskChats = new Set();
			this.clientId = null;
			this.visible = null;
			this.desiredBadge = undefined;
			this.appliedBadge = undefined;
			this.stateRevision = 0;
			this.recognitionFallback = null;
			this.fallbackNotifications = new Map();
			this.deliverySequence = 0;
			this.fallbackRefreshRevision = 0;
			this.disposed = false;
			this.enabled = true;
			this.queue = Promise.resolve();
			this.onboardingClients = new Set();
			this.failedOnboardingClients = new Set();
			/** @type {GptOnboardingDelivery|null} */
			this.onboardingDelivery = null;
			/** @type {GptOnboardingOpenClaim|null} */
			this.openClaim = null;
			this.sessionPending = false;
			this.idleOpenAllowed = false;
			this.foreground = !Application.isBackground();
			this.onboardingClosed = (lease) => this.closeOnboarding(lease);
			this.onboardingClaim = (lease) => this.claimOnboarding(lease);
			/** @param {GptOnboardingClaimReleasedPayload} payload */
			this.onboardingClaimReleased = ({ ownerToken }) => this.completeClaim(ownerToken);
			this.onAppPaused = () => {
				this.foreground = false;
				this.syncOnboarding();
			};

			this.onAppActive = () => {
				this.foreground = true;
				this.failedOnboardingClients.clear();
				this.syncOnboarding();
			};

			this.onVoiceCommand = ({ action, clientId }) => {
				if (action === 'open')
				{
					if (this.openClaim?.clientId === clientId)
					{
						this.openClaim.started = true;
					}
					this.sessionPending = true;
					this.syncOnboarding();
				}
			};

			this.change = ({
				clientId, visible, disposed = false, fallbackDeliveryResult = null,
				onboardingEligible = false,
			}) => {
				if (!onboardingEligible || !this.onboardingClients.has(clientId))
				{
					this.failedOnboardingClients.delete(clientId);
				}

				if (onboardingEligible && !disposed)
				{
					this.onboardingClients.add(clientId);
				}
				else
				{
					this.onboardingClients.delete(clientId);
				}

				if (disposed && this.openClaim?.clientId === clientId)
				{
					this.completeClaim(this.openClaim.ownerToken);
				}

				for (const notification of this.fallbackNotifications.values())
				{
					notification.failedClients.delete(clientId);
					if (disposed && notification.delivery?.clientId === clientId)
					{
						notification.shown ||= fallbackDeliveryResult?.deliveryId === notification.delivery.deliveryId
							&& fallbackDeliveryResult.status === 'shown';
						notification.delivery = null;
					}
				}
				const wasVisible = this.visibleClients.has(clientId);
				this.visibleClients.delete(clientId);
				if (visible)
				{
					this.visibleClients.add(clientId);
				}

				this.selectClient();
				this.updateNativeVisibility();
				this.refreshFallbackStage();
				this.syncFallbackNotification();
				this.syncOnboarding();
				if (wasVisible !== Boolean(visible))
				{
					this.verifyClients(clientId);
				}
			};

			this.taskChat = ({ dialogCode, active }) => {
				if (!dialogCode)
				{
					return;
				}

				if (active)
				{
					this.activeTaskChats.add(dialogCode);
				}
				else
				{
					this.activeTaskChats.delete(dialogCode);
				}

				this.selectClient();
				this.updateNativeVisibility();
				this.refreshFallbackStage();
				this.syncFallbackNotification();
				this.syncOnboarding();
			};

			this.state = ({ revision, snapshot, canOpenIdle } = {}) => {
				if (!Number.isInteger(revision) || revision <= this.stateRevision || !snapshot)
				{
					return;
				}

				this.stateRevision = revision;
				this.idleOpenAllowed = canOpenIdle === true;
				this.sessionPending = false;
				this.recognitionFallback = snapshot.recognitionFallback;
				this.syncFallbackNotification();
				this.syncOnboarding();
				this.updateNativeBadge(this.getBadge(snapshot));
			};

			this.fallbackResult = (result = {}) => this.onFallbackResult(result);
			this.tap = () => {
				if (this.enabled && this.visible && this.clientId)
				{
					if (this.openClaim)
					{
						return;
					}

					if (this.onboardingDelivery)
					{
						this.claimOnboarding(this.onboardingDelivery.lease);

						return;
					}
					this.events.postComponentEvent('BitrixGPT.Button:tap', [{ clientId: this.clientId }]);
				}
			};
		}

		start()
		{
			this.events.addCustomEvent('BitrixGPT.Button:change', this.change);
			this.events.addCustomEvent('BitrixGPT.Button:taskChat', this.taskChat);
			this.events.addCustomEvent(STATE_EVENT, this.state);
			this.events.addCustomEvent(FALLBACK_NOTIFY_RESULT_EVENT, this.fallbackResult);
			this.events.addCustomEvent(OnboardingEvents.CLOSED, this.onboardingClosed);
			this.events.addCustomEvent(OnboardingEvents.CLAIM, this.onboardingClaim);
			this.events.addCustomEvent(OnboardingEvents.CLAIM_RELEASED, this.onboardingClaimReleased);
			this.events.addCustomEvent(COMMAND_EVENT, this.onVoiceCommand);
			this.events.addCustomEvent('onAppPaused', this.onAppPaused);
			this.events.addCustomEvent('onAppActive', this.onAppActive);
			OnboardingProtocol.setPresentationToken(null);
			OnboardingProtocol.setOpenToken(null);
			this.events.postComponentEvent(COMMAND_EVENT, [{ clientId: 'gpt-onboarding', action: 'sync' }], 'background');
			this.button.on(this.button.Events.Tap, this.tap);
			this.updateNativeBadge(null);
			this.updateNativeVisibility();
			this.events.postComponentEvent('BitrixGPT.Button:ready', []);
		}

		selectClient()
		{
			this.clientId = this.activeTaskChats.size === 0 ? ([...this.visibleClients].pop() ?? null) : null;
		}

		/**
		 * A screen can be closed without hide events (iOS: the feed opened from the menu), and its client
		 * stays visible. Another client's visibility change makes the rest of the visible clients recheck.
		 */
		verifyClients(changedClientId)
		{
			const clientIds = [...this.visibleClients].filter((clientId) => clientId !== changedClientId);
			if (clientIds.length > 0)
			{
				this.events.postComponentEvent('BitrixGPT.Button:verify', [{ clientIds }]);
			}
		}

		setEnabled(enabled)
		{
			this.enabled = enabled === true;
			this.updateNativeVisibility();
			this.refreshFallbackStage();
			this.syncFallbackNotification();
			this.syncOnboarding();
		}

		canOnboard()
		{
			return !this.disposed && this.enabled && this.visible && this.foreground && !Application.isBackground()
				&& this.onboardingClients.has(this.clientId) && this.idleOpenAllowed
				&& !this.sessionPending;
		}

		syncOnboarding()
		{
			const eligible = this.canOnboard();
			if (this.openClaim && !this.openClaim.started
				&& (!eligible || this.openClaim.clientId !== this.clientId))
			{
				OnboardingProtocol.setOpenToken(null);
			}

			if (!eligible || this.onboardingDelivery?.lease.clientId !== this.clientId)
			{
				this.revokeOnboarding();
			}

			if (!eligible || this.onboardingDelivery || this.openClaim
				|| this.failedOnboardingClients.has(this.clientId))
			{
				return;
			}
			const lease = {
				clientId: this.clientId,
				ownerToken: Uuid.getV4(),
			};
			this.onboardingDelivery = { lease, revoked: false };
			OnboardingProtocol.setPresentationToken(lease.ownerToken);
			this.events.postComponentEvent(OnboardingEvents.REQUEST, [lease]);
		}

		/** @param {GptOnboardingLease} lease */
		matchesDelivery(lease)
		{
			const current = this.onboardingDelivery?.lease;

			return Boolean(current) && current.clientId === lease?.clientId
				&& current.ownerToken === lease.ownerToken;
		}

		/** @param {GptOnboardingLease} lease */
		isDeliveryCurrent(lease)
		{
			return this.matchesDelivery(lease) && !this.onboardingDelivery.revoked
				&& lease.clientId === this.clientId
				&& this.canOnboard() && OnboardingProtocol.isPresentationCurrent(lease.ownerToken);
		}

		revokeOnboarding()
		{
			const delivery = this.onboardingDelivery;
			if (delivery && !delivery.revoked)
			{
				delivery.revoked = true;
				OnboardingProtocol.setPresentationToken(null);
				this.events.postComponentEvent(OnboardingEvents.REVOKE, [delivery.lease]);
			}
		}

		/** @param {GptOnboardingLease} lease */
		closeOnboarding(lease)
		{
			if (!this.matchesDelivery(lease))
			{
				return;
			}
			this.failedOnboardingClients.add(lease.clientId);
			this.onboardingDelivery = null;
			OnboardingProtocol.setPresentationToken(null);
			if (this.openClaim)
			{
				this.openClaimedButton();
			}
			else
			{
				this.syncOnboarding();
			}
		}

		/** @param {GptOnboardingLease} lease */
		claimOnboarding(lease)
		{
			if (this.openClaim || !this.isDeliveryCurrent(lease))
			{
				return;
			}
			this.openClaim = { clientId: lease.clientId, ownerToken: lease.ownerToken, sent: false, started: false };
			OnboardingProtocol.setOpenToken(this.openClaim.ownerToken);
			this.revokeOnboarding();
		}

		openClaimedButton()
		{
			const claim = this.openClaim;
			if (!claim || claim.sent)
			{
				return;
			}

			if (!this.canOnboard() || claim.clientId !== this.clientId)
			{
				this.completeClaim(claim.ownerToken);

				return;
			}
			claim.sent = true;
			this.events.postComponentEvent('BitrixGPT.Button:tap', [{
				clientId: claim.clientId, ownerToken: claim.ownerToken,
			}]);
		}

		completeClaim(ownerToken)
		{
			if (this.openClaim?.ownerToken === ownerToken)
			{
				this.openClaim = null;
				OnboardingProtocol.setOpenToken(null);
			}
		}

		refreshFallbackStage()
		{
			if (this.enabled && this.clientId && this.recognitionFallback?.stage === 'delayed')
			{
				this.fallbackRefreshRevision = this.stateRevision;
				this.events.postComponentEvent(COMMAND_EVENT, [{ clientId: this.clientId, action: 'sync' }], 'background');
			}
		}

		syncFallbackNotification()
		{
			const fallback = this.recognitionFallback;
			const notify = fallback?.stage === 'delayed'
				|| (fallback?.stage === 'unavailable' && fallback.code !== 'RECOGNITION_DEADLINE');
			const key = notify
				? `${fallback.attemptId}:${fallback.stage}`
				: null;
			const clientId = this.enabled && !this.disposed ? this.clientId : null;
			for (const [notificationKey, notification] of this.fallbackNotifications)
			{
				if (notificationKey !== key || notification.delivery?.clientId !== clientId)
				{
					this.revokeFallbackNotification(notification);
				}

				if (notification.attemptId !== fallback?.attemptId)
				{
					this.fallbackNotifications.delete(notificationKey);
				}
			}

			if (!key || !clientId
				|| (fallback.stage === 'delayed' && this.stateRevision <= this.fallbackRefreshRevision))
			{
				return;
			}

			if (!this.fallbackNotifications.has(key))
			{
				this.fallbackNotifications.set(key, {
					attemptId: fallback.attemptId,
					stage: fallback.stage,
					shown: false,
					delivery: null,
					failedClients: new Set(),
				});
			}
			const notification = this.fallbackNotifications.get(key);
			if (notification.shown || notification.delivery || notification.failedClients.has(clientId))
			{
				return;
			}

			notification.delivery = {
				attemptId: fallback.attemptId,
				stage: fallback.stage,
				clientId,
				deliveryId: ++this.deliverySequence,
			};
			this.events.postComponentEvent(FALLBACK_NOTIFY_EVENT, [{ ...notification.delivery }]);
		}

		revokeFallbackNotification(notification)
		{
			if (notification.delivery && !notification.delivery.revoked)
			{
				notification.delivery.revoked = true;
				this.events.postComponentEvent(FALLBACK_REVOKE_EVENT, [{ ...notification.delivery }]);
			}
		}

		onFallbackResult({ attemptId, stage, clientId, deliveryId, status })
		{
			const notification = this.fallbackNotifications.get(`${attemptId}:${stage}`);
			if (!notification?.delivery || notification.delivery.deliveryId !== deliveryId
				|| notification.delivery.clientId !== clientId || !['shown', 'notShown'].includes(status))
			{
				return;
			}

			notification.shown ||= status === 'shown';
			if (status === 'notShown')
			{
				notification.failedClients.add(clientId);
			}

			if (notification.delivery.revoked || status === 'notShown')
			{
				notification.delivery = null;
			}
			this.syncFallbackNotification();
		}

		dispose()
		{
			this.disposed = true;
			this.revokeOnboarding();
			OnboardingProtocol.setOpenToken(null);
			for (const notification of this.fallbackNotifications.values())
			{
				this.revokeFallbackNotification(notification);
			}
			this.fallbackNotifications.clear();
			this.events.removeCustomEvent('BitrixGPT.Button:change', this.change);
			this.events.removeCustomEvent('BitrixGPT.Button:taskChat', this.taskChat);
			this.events.removeCustomEvent(STATE_EVENT, this.state);
			this.events.removeCustomEvent(FALLBACK_NOTIFY_RESULT_EVENT, this.fallbackResult);
			this.events.removeCustomEvent(OnboardingEvents.CLOSED, this.onboardingClosed);
			this.events.removeCustomEvent(OnboardingEvents.CLAIM, this.onboardingClaim);
			this.events.removeCustomEvent(OnboardingEvents.CLAIM_RELEASED, this.onboardingClaimReleased);
			this.events.removeCustomEvent(COMMAND_EVENT, this.onVoiceCommand);
			this.events.removeCustomEvent('onAppPaused', this.onAppPaused);
			this.events.removeCustomEvent('onAppActive', this.onAppActive);
			this.button.off?.(this.button.Events.Tap, this.tap);
		}

		getBadge(snapshot)
		{
			if (snapshot.recognitionFallback)
			{
				return snapshot.recognitionFallback.stage === 'unavailable' ? 'attention' : null;
			}

			if (snapshot.error || snapshot.availabilityError || snapshot.transcriptionError
				|| snapshot.sendError || snapshot.answerError)
			{
				return 'attention';
			}

			if (snapshot.sending || snapshot.transcribing || snapshot.phase === 'thinking')
			{
				return 'thinking';
			}

			if (snapshot.phase === 'answer' && snapshot.answer && !snapshot.answerViewed)
			{
				return 'done';
			}

			return null;
		}

		updateNativeBadge(badge)
		{
			this.desiredBadge = badge;
			this.queue = this.queue.then(async () => {
				if (this.desiredBadge === this.appliedBadge)
				{
					return;
				}

				const desiredBadge = this.desiredBadge;
				await this.button.setBadge(desiredBadge);
				this.appliedBadge = desiredBadge;
			}).catch(console.error);
		}

		updateNativeVisibility()
		{
			this.queue = this.queue.then(async () => {
				const visible = this.enabled && this.clientId !== null;
				if (visible === this.visible)
				{
					return;
				}

				if (visible)
				{
					await this.button.show();
				}
				else
				{
					await this.button.hide();
				}

				this.visible = visible;
				this.syncOnboarding();
			}).catch(console.error);
		}
	}

	function createButtonBrokerBootstrap({
		isAvailable = isVoiceWidgetAvailable,
		loadButton = () => nativeRequire('gptbutton'),
		startSession = async () => {
			const { startVoiceSession } = await requireLazy('bitrix-gpt/voice-runtime', false);
			startVoiceSession();
		},
		events = BX,
		connection = device,
	} = {})
	{
		let broker = null;
		let pending = null;
		let listening = false;
		let retryRequested = false;
		let sessionStarted = false;
		let availabilityRevision = 0;
		const onPreferenceChanged = ({ enabled }) => {
			const revision = ++availabilityRevision;
			if (enabled === false)
			{
				broker?.setEnabled(false);

				return;
			}

			if (!VoicePreference.isEnabled())
			{
				return;
			}

			if (broker)
			{
				void isAvailable().then((available) => {
					if (available && revision === availabilityRevision && VoicePreference.isEnabled())
					{
						broker?.setEnabled(true);
					}
				}).catch(console.error);

				return;
			}

			retry();
		};

		const retry = () => {
			if (pending)
			{
				retryRequested = true;
			}
			else
			{
				void start();
			}
		};

		const onConnectionChanged = (status) => {
			if (status === 'online')
			{
				retry();
			}
		};

		const initialize = async () => {
			const revision = availabilityRevision;
			try
			{
				if (!await isAvailable() || revision !== availabilityRevision || !VoicePreference.isEnabled())
				{
					return;
				}

				const button = loadButton();
				if (!button?.show)
				{
					return;
				}

				if (!sessionStarted)
				{
					await startSession();
					sessionStarted = true;
				}

				if (revision !== availabilityRevision || !VoicePreference.isEnabled())
				{
					return;
				}
				const nextBroker = new ButtonBroker(button, events);
				nextBroker.start();
				broker = nextBroker;
				events.removeCustomEvent('onAppActive', retry);
				connection?.off?.('connectionStatusChanged', onConnectionChanged);
			}
			catch (error)
			{
				console.error(error);
			}
		};

		function start()
		{
			if (broker)
			{
				return Promise.resolve();
			}

			if (!listening)
			{
				listening = true;
				events.addCustomEvent('onAppActive', retry);
				connection?.on?.('connectionStatusChanged', onConnectionChanged);
				events.addCustomEvent(VOICE_PREFERENCE_CHANGED_EVENT, onPreferenceChanged);
			}

			pending ??= initialize().finally(() => {
				pending = null;
				if (retryRequested && !broker)
				{
					retryRequested = false;
					void start();
				}
			});

			return pending;
		}

		return start;
	}

	let bootstrap = null;
	function startButtonBroker()
	{
		if (!bootstrap)
		{
			// The broker starts once per app launch: drop availability kept from the previous launch.
			VoicePreference.resetPortalAvailability();
			bootstrap = createButtonBrokerBootstrap();
		}

		return bootstrap();
	}

	module.exports = { ButtonBroker, startButtonBroker, createButtonBrokerBootstrap };
});
