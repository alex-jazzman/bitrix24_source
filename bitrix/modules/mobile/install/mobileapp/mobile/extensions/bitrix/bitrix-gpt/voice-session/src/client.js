/**
 * @module bitrix-gpt/voice-session/src/client
 */
jn.define('bitrix-gpt/voice-session/src/client', (require, exports, module) => {
	const {
		COMMAND_EVENT, STATE_EVENT, LEVEL_EVENT, CHAT_EVENT, CHAT_RESULT_EVENT, ACTIONS, RecognitionChatIntent,
	} = require('bitrix-gpt/voice-session/src/protocol');

	class VoiceSessionClient
	{
		constructor({ clientId, getContext, onOpenChat, isActive = () => true, events = BX })
		{
			this.clientId = clientId;
			this.getContext = getContext;
			this.isActive = isActive;
			this.events = events;
			this.listeners = new Set();
			this.levelListeners = new Set();
			this.revision = 0;
			this.levelSequence = 0;
			this.disposed = false;
			this.navigation = null;
			this.navigationSequence = 0;
			this.openRequests = new Map();
			this.idleOpenAllowed = false;
			this.snapshot = { visible: false, phase: 'idle', busy: true, transcript: '', level: null };
			this.onState = ({
				clientId: owner, revision, snapshot, openRequestId, openAccepted, supportsIdleOpen, canOpenIdle,
			}) => {
				const completeOpen = this.openRequests.get(openRequestId);
				if (completeOpen)
				{
					this.openRequests.delete(openRequestId);
					completeOpen(openAccepted === true);
				}

				if (revision <= this.revision)
				{
					return;
				}
				this.revision = revision;
				this.supportsIdleOpen = supportsIdleOpen === true;
				this.idleOpenAllowed = canOpenIdle === true;
				if (owner !== this.clientId && !this.navigation?.recognition)
				{
					this.navigation = null;
				}
				const previousLevel = this.getLevel();
				this.snapshot = { ...snapshot, visible: owner === this.clientId && snapshot.visible };
				this.snapshot.level = previousLevel;
				this.setLevel(owner === this.clientId && snapshot.phase === 'recording' ? snapshot.level : null);
				this.listeners.forEach((listener) => listener(this.getSnapshot()));
			};

			this.onLevel = ({ clientId: owner, revision, sequence, level }) => {
				if (revision !== this.revision || sequence <= this.levelSequence)
				{
					return;
				}
				this.levelSequence = sequence;
				if (owner === this.clientId && this.snapshot.visible && this.snapshot.phase === 'recording')
				{
					this.setLevel(level);
				}
			};

			this.onChat = ({ clientId: owner, requestId, navigationId, dialogId, finished, analytics = null }) => {
				if (owner === this.clientId)
				{
					const navigation = this.navigation;
					if (finished)
					{
						if (navigation?.requestId === requestId)
						{
							this.navigation = null;
						}

						return;
					}
					const isCurrent = () => !this.disposed && navigation?.requestId === requestId
						&& this.navigation === navigation;
					const complete = (success) => events.postComponentEvent(CHAT_RESULT_EVENT, [{
						clientId: this.clientId, navigationId, success,
					}], 'background');
					void Promise.resolve().then(() => {
						if (isCurrent())
						{
							return onOpenChat(dialogId, isCurrent, analytics);
						}

						throw new Error('chat_navigation_cancelled');
					}).then(() => complete(true), () => complete(false)).finally(() => {
						if (isCurrent())
						{
							this.navigation = null;
						}
					});
				}
			};
			events.addCustomEvent(STATE_EVENT, this.onState);
			events.addCustomEvent(LEVEL_EVENT, this.onLevel);
			events.addCustomEvent(CHAT_EVENT, this.onChat);
			void this.command('sync');
		}

		getSnapshot()
		{
			return { ...this.snapshot };
		}

		canOpenIdle()
		{
			return !this.disposed && this.idleOpenAllowed;
		}

		subscribe(listener)
		{
			this.listeners.add(listener);

			return () => this.listeners.delete(listener);
		}

		getLevel()
		{
			return this.snapshot.level;
		}

		subscribeLevel(listener)
		{
			this.levelListeners.add(listener);

			return () => this.levelListeners.delete(listener);
		}

		setLevel(level)
		{
			const value = Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : null;
			if (this.snapshot.level !== value)
			{
				this.snapshot.level = value;
				this.levelListeners.forEach((listener) => listener(value));
			}
		}

		command(action, ...args)
		{
			const recognition = action === 'openRecognitionChat';
			const opensChat = action === 'openChat' || recognition;
			if (opensChat)
			{
				if (this.disposed || this.navigation || !this.isActive() || (!recognition && this.snapshot.busy))
				{
					return Promise.resolve();
				}

				if (recognition)
				{
					const fallback = this.snapshot.recognitionFallback;
					const attemptId = args[0]?.attemptId ?? fallback?.attemptId;
					if (!fallback || fallback.attemptId !== attemptId || !RecognitionChatIntent.select(attemptId))
					{
						return Promise.resolve();
					}
					args = [{ attemptId }];
				}
				this.navigation = { requestId: ++this.navigationSequence, recognition };
			}

			if (['open', 'collapse', 'cancel', 'newChat', 'detach'].includes(action))
			{
				this.navigation = null;
			}

			if (!this.disposed)
			{
				this.events.postComponentEvent(COMMAND_EVENT, [{
					clientId: this.clientId,
					action,
					args,
					requestId: opensChat ? this.navigation.requestId : undefined,
					context: action === 'open' || recognition ? this.getContext() : undefined,
				}], 'background');
			}

			return Promise.resolve();
		}

		open({ onlyIfIdle = false, requestId = null } = {})
		{
			if (!onlyIfIdle)
			{
				return this.command('open');
			}

			if (this.disposed || !this.supportsIdleOpen || !requestId || this.openRequests.has(requestId))
			{
				return Promise.resolve(false);
			}

			return new Promise((resolve) => {
				this.openRequests.set(requestId, resolve);
				void this.command('open', { onlyIfIdle: true, requestId });
			});
		}

		dispose()
		{
			void this.command('detach');
			this.disposed = true;
			this.events.removeCustomEvent(STATE_EVENT, this.onState);
			this.events.removeCustomEvent(LEVEL_EVENT, this.onLevel);
			this.events.removeCustomEvent(CHAT_EVENT, this.onChat);
			this.openRequests.forEach((resolve) => resolve(false));
			this.openRequests.clear();
			this.listeners.clear();
			this.levelListeners.clear();
		}
	}

	ACTIONS.forEach((action) => {
		VoiceSessionClient.prototype[action] = function(...args) {
			return this.command(action, ...args);
		};
	});

	module.exports = { VoiceSessionClient };
});
