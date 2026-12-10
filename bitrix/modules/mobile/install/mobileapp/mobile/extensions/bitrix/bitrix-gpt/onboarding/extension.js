/**
 * @module bitrix-gpt/onboarding
 */
jn.define('bitrix-gpt/onboarding', (require, exports, module) => {
	const { Loc } = require('loc');
	const { Tourist } = require('tourist');
	const { AhaMoment } = require('ui-system/popups/aha-moment');
	const { OnboardingProtocol } = require('bitrix-gpt/onboarding/protocol');
	const HISTORY_EVENT = 'bitrix_gpt_voice_onboarding_shown';

	class GptOnboarding
	{
		/**
		 * @param {GptOnboardingOptions} options
		 */
		constructor({ canShow, prepare, onClosed, onTargetClick })
		{
			this.canShow = canShow;
			this.prepare = prepare;
			this.onClosed = onClosed;
			this.onTargetClick = onTargetClick;
			/** @type {GptOnboardingAttempt|null} */
			this.attempt = null;
		}

		/** @param {GptOnboardingAttempt} attempt */
		isCurrent(attempt)
		{
			return this.attempt === attempt && !attempt.cancelled && !attempt.terminal
				&& OnboardingProtocol.isPresentationCurrent(attempt.lease.ownerToken) && this.canShow();
		}

		/**
		 * @param {GptOnboardingLease} lease
		 * @return {Promise<void>}
		 */
		async show(lease)
		{
			if (this.attempt)
			{
				return;
			}
			const attempt = {
				lease,
				staged: false,
				cancelled: false,
				shown: false,
				remembering: false,
				terminal: false,
				controller: null,
			};
			this.attempt = attempt;
			try
			{
				await Tourist.ready();
				if (!this.isCurrent(attempt) || !this.canOffer())
				{
					this.finish(attempt);

					return;
				}
				await this.prepare(lease);
				if (!this.isCurrent(attempt) || !this.canOffer())
				{
					this.finish(attempt);

					return;
				}

				const title = Loc.getMessage('BITRIX_GPT_ONBOARDING_TITLE');
				const description = Loc.getMessage('BITRIX_GPT_VOICE_ONBOARDING_DESCRIPTION');
				attempt.staged = true;
				const controller = AhaMoment.show({
					testId: 'bitrix-gpt-onboarding',
					targetRef: 'bitrix-gpt-button',
					gptCoachPresentationV1: true,
					ownerToken: lease.ownerToken,
					title,
					description,
					canShow: () => this.isCurrent(attempt),
					onShown: (payload) => this.confirmShown(attempt, payload),
					onTargetClick: ({ ownerToken }) => {
						if (ownerToken === lease.ownerToken && this.isCurrent(attempt) && attempt.shown)
						{
							this.onTargetClick(lease);
						}
					},
					onHide: (payload) => this.onTerminal(attempt, payload),
					onCancelled: (payload) => this.onTerminal(attempt, payload),
					onShowSkipped: () => this.finish(attempt),
				});
				// A pre-staging skip may finish synchronously inside AhaMoment.show().
				if (this.attempt === attempt)
				{
					attempt.controller = controller;
				}
			}
			catch (error)
			{
				console.error(error);
				if (attempt.controller)
				{
					this.cancel();
				}
				else
				{
					this.finish(attempt);
				}
			}
		}

		canOffer()
		{
			return Tourist.areEventsLoaded?.() === true
				&& Tourist.firstTime(HISTORY_EVENT);
		}

		async confirmShown(confirmedAttempt, { ownerToken })
		{
			const attempt = this.attempt;
			if (attempt !== confirmedAttempt || ownerToken !== attempt.lease.ownerToken
				|| !this.isCurrent(attempt) || attempt.shown)
			{
				return;
			}
			attempt.shown = true;
			attempt.remembering = true;
			try
			{
				await Tourist.remember(HISTORY_EVENT, { count: 1 });
			}
			catch (error)
			{
				console.error(error);
			}
			finally
			{
				attempt.remembering = false;
				if (attempt.terminal)
				{
					this.finish(attempt);
				}
			}
		}

		onTerminal(attempt, { ownerToken })
		{
			if (ownerToken === attempt.lease.ownerToken)
			{
				this.finish(attempt);
			}
		}

		/** @param {GptOnboardingAttempt} completedAttempt */
		finish(completedAttempt)
		{
			const attempt = this.attempt;
			if (attempt !== completedAttempt)
			{
				return;
			}
			attempt.terminal = true;
			if (attempt.remembering)
			{
				return;
			}
			this.attempt = null;
			this.onClosed(attempt.lease);
		}

		cancel()
		{
			const attempt = this.attempt;
			if (!attempt || attempt.cancelled)
			{
				return;
			}
			attempt.cancelled = true;
			if (attempt.staged)
			{
				attempt.controller?.hide();
			}
			else
			{
				this.finish(attempt);
			}
		}
	}

	module.exports = { GptOnboarding };
});
