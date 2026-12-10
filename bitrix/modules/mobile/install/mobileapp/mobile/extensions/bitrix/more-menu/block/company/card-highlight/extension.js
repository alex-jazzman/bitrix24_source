/**
 * @module more-menu/block/company/card-highlight
 */
jn.define('more-menu/block/company/card-highlight', (require, exports, module) => {
	const { Color } = require('tokens');

	const BORDER_WIDTH = 3;
	const FADE_DURATION = 450;
	const HOLD_DURATION = 150;
	const PAUSE_DURATION = 120;

	/**
	 * The ring a card of the company section draws over itself while the step of a hint points at it.
	 * The section hands the intention over and does not take it back, so the card picks the moment: the
	 * very frame it stands with its data, and never a second time. The run is the same for every card of
	 * the section, and the shape of the ring is the one of the card it lies on.
	 *
	 * @class CardHighlight
	 */
	class CardHighlight
	{
		constructor()
		{
			this.setRef = this.setRef.bind(this);

			/** @type {?object} */
			this.ref = null;
			this.timers = [];
			this.isStarted = false;
		}

		/**
		 * The ring blinks twice: it fades in, holds, fades out, waits and does it again. Every step is
		 * measured from the start of the run.
		 *
		 * @return {Array<{opacity: number, at: number}>}
		 */
		static getSchedule()
		{
			const firstFadeOutAt = FADE_DURATION + HOLD_DURATION;
			const secondFadeInAt = firstFadeOutAt + FADE_DURATION + PAUSE_DURATION;
			const secondFadeOutAt = secondFadeInAt + FADE_DURATION + HOLD_DURATION;

			return [
				{ opacity: 1, at: 0 },
				{ opacity: 0, at: firstFadeOutAt },
				{ opacity: 1, at: secondFadeInAt },
				{ opacity: 0, at: secondFadeOutAt },
			];
		}

		/**
		 * The whole run, one fade past its last step: the ring has to be gone by the time the card
		 * reports the highlight over.
		 *
		 * @return {number}
		 */
		static getDuration()
		{
			const schedule = this.getSchedule();

			return schedule[schedule.length - 1].at + FADE_DURATION;
		}

		/**
		 * Runs the highlight, once and for good, and reports back either way: a card that gave the ring
		 * no place in its tree has nothing to draw the eye to, and the section is waiting to hear that
		 * the highlight is over.
		 *
		 * @param {?Function} [onComplete]
		 */
		play(onComplete)
		{
			if (this.isStarted)
			{
				return;
			}

			this.isStarted = true;

			if (!this.ref)
			{
				onComplete?.();

				return;
			}

			CardHighlight.getSchedule().forEach(({ opacity, at }) => {
				if (at === 0)
				{
					this.#animate(opacity);

					return;
				}

				this.timers.push(setTimeout(() => this.#animate(opacity), at));
			});

			this.timers.push(setTimeout(() => {
				onComplete?.();
			}, CardHighlight.getDuration()));
		}

		/**
		 * The card is leaving the screen: what is still scheduled would animate a view that is gone and
		 * report the end of a highlight nobody is waiting for any more.
		 */
		stop()
		{
			this.timers.forEach((timer) => clearTimeout(timer));
			this.timers = [];
		}

		/**
		 * @param {?object} ref
		 */
		setRef(ref)
		{
			this.ref = ref;
		}

		#animate(opacity)
		{
			this.ref?.animate({
				opacity,
				duration: FADE_DURATION,
			});
		}

		/**
		 * The ring lies over the whole card, its own border included, and a tap goes through it to the
		 * card underneath. It is drawn invisible: the run is what makes it seen.
		 *
		 * @param {{testId: string, borderRadius: number}} params
		 * @return {object}
		 */
		render({ testId, borderRadius })
		{
			return View({
				testId,
				ref: this.setRef,
				clickable: false,
				style: {
					position: 'absolute',
					top: 0,
					right: 0,
					bottom: 0,
					left: 0,
					opacity: 0,
					borderWidth: BORDER_WIDTH,
					borderColor: Color.accentMainPrimary.toHex(),
					borderRadius,
				},
			});
		}
	}

	module.exports = { CardHighlight };
});
