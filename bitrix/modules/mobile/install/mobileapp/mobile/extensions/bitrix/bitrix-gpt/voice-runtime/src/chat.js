/**
 * @module bitrix-gpt/voice-runtime/src/chat
 */
jn.define('bitrix-gpt/voice-runtime/src/chat', (require, exports, module) => {
	const { runAction } = require('rest/transport');
	const { Uuid } = require('utils/uuid');
	const { clone } = require('utils/object');
	const ANSWER_POLL_INTERVAL_MS = 2000;
	const ANSWER_POLL_MAX_INTERVAL_MS = 15000;
	const ANSWER_TIMEOUT_MS = 10 * 60 * 1000;
	const REQUEST_TIMEOUT_MS = 35000;
	const RETRYABLE_ANSWER_CODES = new Set(['NETWORK_ERROR', 'TIMEOUT']);
	const CHAT_CREATION_REJECTION_CODES = new Set([
		'ACCESS_DENIED',
		'AI_NOT_AVAILABLE',
		'AI_NOT_ACTIVE',
		'IMBOT_NOT_INSTALLED',
		'COPILOT_NOT_INSTALLED',
		'CREATION_ERROR',
	]);

	class VoiceChat
	{
		/**
		 * @param {VoiceContext} context
		 * @param {VoiceActionRequest} [request]
		 * @param {function(Function): Function} [subscribeToPull] Returns an unsubscribe callback.
		 * @param {function(): Promise<boolean|null>} [supportsChatByKey]
		 */
		constructor(
			context,
			request = runAction,
			subscribeToPull = VoiceChat.subscribeToPull,
			supportsChatByKey = VoiceChat.supportsChatByKey,
		)
		{
			this.context = context;
			this.request = request;
			this.subscribeToPull = subscribeToPull;
			this.supportsChatByKey = supportsChatByKey;
			this.unsubscribeFromPull = null;
			this.failedMessageIds = new Set();
			this.templateId = Uuid.getV4().toLowerCase();
			// Separate from templateId: stable across retries of the same creation attempt.
			this.creationKey = Uuid.getV4().toLowerCase();
			/** @type {'key'|'legacy'|null} Fixed on the first creation attempt, never switched after. */
			this.creationMode = null;
			this.chatId = null;
			this.chatCreation = null;
			this.message = null;
			this.pageContext = null;
			this.analytics = null;
			this.cancelled = false;
			this.messageId = null;
			this.stopped = false;
			this.stopRequest = null;
			this.answerPollRequested = false;
			this.completedMessageIds = new Set();
		}

		/**
		 * @param {?VoiceWidgetLabels} [analytics] labels of the widget for a chat created here
		 * @return {Promise<number>}
		 */
		async getChatId(analytics = null)
		{
			if (this.chatId !== null)
			{
				return this.chatId;
			}

			if (this.chatCreation)
			{
				return this.chatCreation;
			}

			try
			{
				const { data } = await this.request('im.v2.Copilot.DraftChat.get');
				this.chatId = data.chat.id;

				return this.chatId;
			}
			catch (error)
			{
				if (!error?.errors?.some(({ code }) => code === 'DRAFT_CHAT_NOT_AVAILABLE'))
				{
					throw error;
				}
			}

			this.checkCancelled();
			if (!this.chatCreation)
			{
				// Chat.add is not idempotent, and neither is a fresh key: retry only when the
				// identity check confirms the failure belongs to the still-current attempt.
				const creation = this.createChat(analytics).catch((error) => {
					if (this.chatCreation !== creation)
					{
						throw error;
					}

					const canRetryLegacy = this.creationMode === 'legacy'
						&& error?.errors?.length > 0
						&& error.errors.every(({ code }) => CHAT_CREATION_REJECTION_CODES.has(code));

					// An unresolved mode means nothing was sent, so repeating costs nothing.
					if (this.creationMode === null || this.creationMode === 'key' || canRetryLegacy)
					{
						this.chatCreation = null;
					}

					throw error;
				});
				this.chatCreation = creation;
			}

			return this.chatCreation;
		}

		/**
		 * @param {?VoiceWidgetLabels} [analytics]
		 * @return {Promise<number>}
		 */
		async createChat(analytics = null)
		{
			if (this.creationMode === null)
			{
				const supported = await this.supportsChatByKey();
				if (supported === null)
				{
					// An unread flag is not a "no": pinning the conversation to the non-idempotent
					// legacy path on a network hiccup brings back the very failure this feature removes.
					throw new Error('CHAT_BY_KEY_UNKNOWN');
				}

				this.creationMode = supported ? 'key' : 'legacy';
			}

			if (this.creationMode === 'key')
			{
				const keyedData = { creationKey: this.creationKey, copilotMainRole: 'copilot_assistant' };
				if (analytics)
				{
					keyedData.copilotAnalytics = analytics;
				}
				const { data } = await this.request('im.v2.Copilot.Chat.getOrCreate', { data: keyedData });

				this.chatId = data.chatId;

				return this.chatId;
			}

			const fields = { type: 'COPILOT', copilotMainRole: 'copilot_assistant' };
			if (analytics)
			{
				fields.copilotAnalytics = analytics;
			}
			const { data } = await this.request('im.v2.Chat.add', { data: { fields } });

			this.chatId = data.chatId;

			return this.chatId;
		}

		/** @return {Promise<boolean|null>} null when the flag could not be read at all. */
		static async supportsChatByKey()
		{
			try
			{
				const { checkFeatureFlag, FeatureFlagType } = require('feature-flag');

				return await checkFeatureFlag(FeatureFlagType.BITRIX_GPT_VOICE_CHAT_BY_KEY) === true;
			}
			catch
			{
				return null;
			}
		}

		/**
		 * Retries the same message using a stable server deduplication identifier.
		 * @param {string} text
		 * @param {VoiceContext} [context]
		 * @param {?VoiceWidgetLabels} [analytics] labels of the widget for the analytics of the server
		 * @return {Promise<string>}
		 */
		async send(text, context = this.context, analytics = null)
		{
			this.checkCancelled();
			this.message ??= text;
			this.analytics ??= analytics ? clone(analytics) : null;
			this.pageContext ??= clone(context.pageContext ?? {
				system: { module: context.module ?? 'mobile', url: context.url },
				custom: { mobile: { voice: context } },
			});
			const chatId = await this.getChatId(this.analytics);
			this.checkCancelled();

			this.unsubscribeFromPull ??= this.subscribeToPull((command, params) => this.onPullEvent(command, params));
			const { data } = await this.request('im.v2.Chat.Message.send', {
				data: {
					chatId,
					fields: {
						message: this.message,
						templateId: this.templateId,
						copilot: this.analytics
							? { pageContext: this.pageContext, analytics: this.analytics }
							: { pageContext: this.pageContext },
					},
				},
			});

			this.messageId = Number(data.id);
			if (this.completedMessageIds.has(this.messageId))
			{
				this.answerPollRequested = true;
			}

			return `chat${chatId}`;
		}

		/** Reads only the response linked to the sent message. */
		waitForAnswer()
		{
			return this.pollAnswer().finally(() => this.unsubscribe());
		}

		async pollAnswer()
		{
			if (!Number.isInteger(this.messageId) || this.messageId <= 0)
			{
				throw new Error('INVALID_MESSAGE');
			}

			this.checkAnswerFailed();
			const deadline = Date.now() + ANSWER_TIMEOUT_MS;
			let pollInterval = ANSWER_POLL_INTERVAL_MS;
			while (Date.now() < deadline)
			{
				this.checkCancelled();
				this.checkAnswerFailed();
				if (this.stopped)
				{
					return '';
				}
				const pollRequested = this.answerPollRequested;
				this.answerPollRequested = false;
				if (pollRequested)
				{
					pollInterval = ANSWER_POLL_INTERVAL_MS;
				}

				// Polls must remain sequential to avoid overlapping requests.
				// eslint-disable-next-line no-await-in-loop
				const result = await this.getAnswer(Math.min(REQUEST_TIMEOUT_MS, deadline - Date.now()))
					.catch((error) => {
						const codes = error?.errors?.map(({ code }) => code) ?? [error?.message];
						if (codes.length > 0 && codes.every((code) => RETRYABLE_ANSWER_CODES.has(code)))
						{
							return { status: 'pending' };
						}

						throw error;
					})
				;
				this.checkAnswerFailed();
				this.checkCancelled();
				if (this.stopped)
				{
					return '';
				}

				if (result.status === 'completed' && typeof result.text === 'string')
				{
					return result.text;
				}

				if (result.status === 'stopped')
				{
					this.stopped = true;

					return '';
				}

				if (result.status !== 'pending')
				{
					throw new Error('ANSWER_FAILED');
				}

				if (this.answerPollRequested)
				{
					this.answerPollRequested = false;
					pollInterval = ANSWER_POLL_INTERVAL_MS;

					continue;
				}

				const remaining = deadline - Date.now();
				if (remaining <= 0)
				{
					break;
				}

				// eslint-disable-next-line no-await-in-loop
				await this.wait(Math.min(pollInterval, remaining));
				pollInterval = Math.min(pollInterval * 2, ANSWER_POLL_MAX_INTERVAL_MS);
			}

			throw new Error('TIMEOUT');
		}

		/** Terminal events wake the poll only for their original question. */
		onPullEvent(command, params)
		{
			if (
				this.cancelled || this.stopped
				|| command !== 'copilotGenerationState'
				|| Number(params?.chatId) !== this.chatId
			)
			{
				return;
			}

			const messageId = Number(params.messageId);
			if (!Number.isInteger(messageId) || messageId <= 0)
			{
				return;
			}

			if (this.messageId !== null && messageId !== this.messageId)
			{
				return;
			}

			if (params.status === 'completed')
			{
				this.completedMessageIds.add(messageId);
			}

			if (params.status === 'completed' || params.status === 'stopped')
			{
				if (messageId === this.messageId)
				{
					this.answerPollRequested = true;
					this.wake?.();
				}

				return;
			}

			if (params.status !== 'error')
			{
				return;
			}

			// The pull can arrive before Message.send returns the new message ID.
			this.failedMessageIds.add(messageId);
			if (messageId === this.messageId)
			{
				this.cancelAnswerRequest?.(new Error('ANSWER_FAILED'));
				this.wake?.();
			}
		}

		checkAnswerFailed()
		{
			if (this.failedMessageIds.has(this.messageId))
			{
				throw new Error('ANSWER_FAILED');
			}
		}

		unsubscribe()
		{
			this.unsubscribeFromPull?.();
			this.unsubscribeFromPull = null;
		}

		static subscribeToPull(callback)
		{
			BX.addCustomEvent('onPullEvent-im', callback);

			return () => BX.removeCustomEvent('onPullEvent-im', callback);
		}

		getAnswer(timeoutMs = REQUEST_TIMEOUT_MS)
		{
			let timeout = null;
			let xhr = null;

			return new Promise((resolve, reject) => {
				this.cancelAnswerRequest = (error = new Error('CANCELLED')) => {
					if (this.stopped)
					{
						resolve({ status: 'stopped' });
					}
					else
					{
						reject(error);
					}
					xhr?.abort();
				};
				timeout = setTimeout(() => {
					reject(new Error('TIMEOUT'));
					xhr?.abort();
				}, timeoutMs);
				this.request('mobile.BitrixGptVoice.getAnswer', {
					data: { messageId: this.messageId },
					onCreate: (request) => {
						xhr = request;
					},
				}).then(({ data }) => resolve(data)).catch(reject);
			}).finally(() => {
				clearTimeout(timeout);
				this.cancelAnswerRequest = null;
			});
		}

		wait(timeoutMs = ANSWER_POLL_INTERVAL_MS)
		{
			return new Promise((resolve) => {
				this.wake = () => {
					clearTimeout(this.timer);
					this.wake = null;
					resolve();
				};
				this.timer = setTimeout(this.wake, timeoutMs);
			});
		}

		prepareNextMessage()
		{
			this.unsubscribe();
			this.failedMessageIds.clear();
			this.completedMessageIds.clear();
			this.message = null;
			this.pageContext = null;
			this.analytics = null;
			this.messageId = null;
			this.templateId = Uuid.getV4().toLowerCase();
			this.stopped = false;
			this.stopRequest = null;
			this.answerPollRequested = false;
		}

		createNextTurn()
		{
			const chat = new VoiceChat(this.context, this.request, this.subscribeToPull, this.supportsChatByKey);
			chat.chatId = this.chatId;
			chat.creationKey = this.creationKey;
			chat.creationMode = this.creationMode;

			return chat;
		}

		stop()
		{
			if (!this.stopRequest)
			{
				const request = this.request('im.v2.Copilot.Generation.stop', {
					data: { chatId: this.chatId, messageId: this.messageId },
				})
					.catch((error) => {
						if (this.stopRequest === request)
						{
							this.stopRequest = null;
						}

						throw error;
					})
				;
				this.stopRequest = request;
			}

			return this.stopRequest;
		}

		checkCancelled()
		{
			if (this.cancelled)
			{
				throw new Error('CANCELLED');
			}
		}

		/** Prevents sending after an outstanding chat lookup completes. */
		cancel()
		{
			this.cancelled = true;
			this.unsubscribe();
			this.cancelAnswerRequest?.();
			this.wake?.();
		}
	}

	module.exports = { VoiceChat };
});
