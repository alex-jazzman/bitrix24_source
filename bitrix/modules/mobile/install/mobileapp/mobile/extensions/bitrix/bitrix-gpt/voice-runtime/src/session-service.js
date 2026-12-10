/**
 * @module bitrix-gpt/voice-runtime/src/session-service
 */
jn.define('bitrix-gpt/voice-runtime/src/session-service', (require, exports, module) => {
	const { VoiceSessionProtocol } = require('bitrix-gpt/voice-session');
	const { VoicePreference, VOICE_PREFERENCE_CHANGED_EVENT } = require('bitrix-gpt/voice-preference');
	const { createInitialState, createSnapshot } = require('bitrix-gpt/voice-runtime/src/state');
	const { COMMAND_EVENT, STATE_EVENT, LEVEL_EVENT, CHAT_EVENT, CHAT_RESULT_EVENT, ACTIONS } = VoiceSessionProtocol;

	class VoiceSessionService
	{
		constructor(createSession, events = BX, preference = VoicePreference)
		{
			this.createSession = createSession;
			this.events = events;
			this.preference = preference;
			this.session = null;
			this.clientId = null;
			this.context = {};
			this.revision = 0;
			this.levelSequence = 0;
			this.navigationId = 0;
			this.navigations = new Map();
			this.visibleClients = new Set();
			this.onButtonVisibility = ({ clientId, visible }) => {
				visible ? this.visibleClients.add(clientId) : this.visibleClients.delete(clientId);
			};
			this.onAppActive = () => this.session?.refreshRecognitionStage();
			this.onCommand = (command) => void this.handle(command).catch(console.error);
			this.onPreferenceChanged = ({ enabled }) => {
				if (enabled === false)
				{
					this.clientId = null;
					void this.session?.collapse();
				}
			};

			this.onChatResult = ({ clientId, navigationId, success }) => {
				const navigation = this.navigations.get(navigationId);
				if (navigation?.clientId === clientId)
				{
					success ? navigation.resolve() : navigation.reject(new Error('chat_open_failed'));
				}
			};
		}

		start()
		{
			this.events.addCustomEvent(COMMAND_EVENT, this.onCommand);
			this.events.addCustomEvent('BitrixGPT.Button:change', this.onButtonVisibility);
			this.events.addCustomEvent('onAppActive', this.onAppActive);
			this.events.addCustomEvent(CHAT_RESULT_EVENT, this.onChatResult);
			this.events.addCustomEvent(VOICE_PREFERENCE_CHANGED_EVENT, this.onPreferenceChanged);
		}

		async handle({ clientId, action, context, requestId, args = [] })
		{
			if (typeof clientId !== 'string')
			{
				return;
			}

			if (action === 'sync')
			{
				if (this.session)
				{
					this.session.refreshRecognitionStage();
				}
				this.publish();

				return;
			}

			if (action === 'openRecognitionChat')
			{
				let accepted = false;
				try
				{
					const snapshot = this.session?.getSnapshot();
					const fallback = snapshot?.recognitionFallback;
					const active = this.visibleClients.has(clientId) || (this.clientId === clientId && snapshot?.visible);
					if (!this.preference.isEnabled() || !active || this.recognitionNavigation || this.session?.chatOpening
						|| !fallback || fallback.attemptId !== args[0]?.attemptId)
					{
						return;
					}
					this.recognitionNavigation = requestId;
					accepted = true;
					if (this.clientId !== clientId)
					{
						void this.session.collapse();
					}
					this.clientId = clientId;
					this.context = { ...context };
					this.chatClientId = clientId;
					this.chatRequestId = requestId;
					await this.session.openRecognitionChat(args[0]);
				}
				finally
				{
					if (accepted && this.chatClientId === clientId && this.recognitionNavigation === requestId)
					{
						this.recognitionNavigation = null;
					}
					this.events.postComponentEvent(CHAT_EVENT, [{ clientId, requestId, finished: true }]);
				}

				return;
			}

			if (action === 'open')
			{
				if (args[0]?.onlyIfIdle === true)
				{
					await this.openIfIdle(clientId, context, args[0].requestId);
				}
				else
				{
					await this.open(clientId, context);
				}

				return;
			}

			if (!this.session || this.clientId !== clientId)
			{
				return;
			}

			if (action === 'detach')
			{
				this.clientId = null;
				await this.session.collapse();

				return;
			}

			if (!ACTIONS.has(action))
			{
				return;
			}

			if (action === 'openChat')
			{
				this.chatClientId = clientId;
				this.chatRequestId = requestId;
				try
				{
					await this.session.openChat();
				}
				finally
				{
					this.events.postComponentEvent(CHAT_EVENT, [{ clientId, requestId, finished: true }]);
				}

				return;
			}

			if (['askAgain', 'record', 'newChat', 'stop'].includes(action))
			{
				await this.session[action]({ ...this.context });

				return;
			}

			if (action === 'sendSuggestion')
			{
				await this.session.sendSuggestion(args[0], { ...this.context }, args[1]);

				return;
			}

			await this.session[action](...args);
		}

		/**
		 * @param {string} dialogId
		 * @param {?VoiceWidgetLabels} [analytics] labels of the widget for the open_chat event
		 * @return {Promise<void>}
		 */
		openChat(dialogId, analytics = null)
		{
			const navigationId = ++this.navigationId;
			let timer = null;

			return new Promise((resolve, reject) => {
				this.navigations.set(navigationId, { clientId: this.chatClientId, resolve, reject });
				timer = setTimeout(() => reject(new Error('chat_open_failed')), 30000);
				this.events.postComponentEvent(CHAT_EVENT, [{
					clientId: this.chatClientId, requestId: this.chatRequestId, navigationId, dialogId, analytics,
				}]);
			}).finally(() => {
				clearTimeout(timer);
				this.navigations.delete(navigationId);
			});
		}

		ensureSession(context)
		{
			if (this.session)
			{
				return;
			}

			this.session = this.createSession(
				context,
				(dialogId, analytics) => this.openChat(dialogId, analytics),
			);
			this.unsubscribe = this.session.subscribe(() => this.publish());
			this.unsubscribeLevel = this.session.subscribeLevel((level) => {
				this.events.postComponentEvent(LEVEL_EVENT, [{
					clientId: this.clientId, revision: this.revision, sequence: ++this.levelSequence, level,
				}]);
			});
		}

		async open(clientId, context)
		{
			if (!this.preference.isEnabled())
			{
				return;
			}

			this.ensureSession(context);
			this.updateContext(context);
			if (this.clientId !== null && this.clientId !== clientId)
			{
				void this.session.collapse();
			}

			await this.openSession(clientId);
		}

		async openIfIdle(clientId, context, requestId)
		{
			let accepted = false;
			try
			{
				if (!this.preference.isEnabled())
				{
					return;
				}

				this.ensureSession(context);
				if (!this.visibleClients.has(clientId)
					|| Application.isBackground() || !this.session.canOpenIdle())
				{
					return;
				}

				this.updateContext(context);
				accepted = await this.openSession(clientId);
			}
			finally
			{
				this.publish({ openRequestId: requestId, openAccepted: accepted });
			}
		}

		updateContext(context)
		{
			const snapshot = this.session.getSnapshot();
			this.context = { ...context };
			if (snapshot.phase === 'idle' && !snapshot.busy && !snapshot.transcript && !snapshot.dialogId)
			{
				this.session.context = { ...this.context };
			}
		}

		async openSession(clientId)
		{
			this.clientId = clientId;
			await this.session.open(this.context);

			return this.clientId === clientId && this.session.getSnapshot().visible;
		}

		publish(result = {})
		{
			this.events.postComponentEvent(STATE_EVENT, [{
				clientId: this.clientId,
				revision: ++this.revision,
				supportsIdleOpen: true,
				canOpenIdle: this.session ? this.session.canOpenIdle() : true,
				...result,
				snapshot: this.session?.getSnapshot() ?? createSnapshot(createInitialState()),
			}]);
		}
	}

	module.exports = { VoiceSessionService };
});
