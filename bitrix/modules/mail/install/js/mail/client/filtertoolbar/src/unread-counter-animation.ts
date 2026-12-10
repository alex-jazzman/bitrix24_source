import { Event } from 'main.core';

export class UnreadCounterAnimation
{
	#getValue;
	#setValue;
	#isVisible;
	#isReducedMotion;
	#requestFrame;
	#cancelFrame;
	#duration;
	#frameId = null;
	#contextKey = null;
	#target = 0;
	#destroyed = false;
	#visibilityHandler;

	constructor(config)
	{
		this.#getValue = config.getValue;
		this.#setValue = config.setValue;
		this.#isVisible = config.isVisible ?? (() => !document.hidden);
		this.#isReducedMotion = config.isReducedMotion
			?? (() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true)
		;
		this.#requestFrame = config.requestFrame ?? ((callback) => requestAnimationFrame(callback));
		this.#cancelFrame = config.cancelFrame ?? ((id) => cancelAnimationFrame(id));
		this.#duration = config.duration ?? 600;
		this.#visibilityHandler = () => {
			if (!this.#isVisible() && this.#frameId !== null)
			{
				this.#finish();
			}
		};
		Event.bind(document, 'visibilitychange', this.#visibilityHandler);
	}

	update(target, { animate = false, contextKey = '' } = {})
	{
		if (this.#destroyed)
		{
			return;
		}

		const nextTarget = Math.max(0, Math.trunc(Number(target) || 0));
		const current = Math.max(0, Math.trunc(Number(this.#getValue()) || 0));
		const sameContext = this.#contextKey !== null && contextKey === this.#contextKey;
		this.#contextKey = contextKey;
		this.#target = nextTarget;
		this.cancel();

		if (
			!animate
			|| !sameContext
			|| nextTarget <= current
			|| !this.#isVisible()
			|| this.#isReducedMotion()
		)
		{
			this.#setValue(nextTarget);

			return;
		}

		const delta = nextTarget - current;
		let startedAt = null;
		const step = (timestamp) => {
			if (this.#destroyed)
			{
				return;
			}

			if (!this.#isVisible() || this.#isReducedMotion())
			{
				this.#finish();

				return;
			}

			startedAt ??= timestamp;
			const progress = Math.min(1, (timestamp - startedAt) / this.#duration);
			const value = Math.min(nextTarget, Math.floor(current + delta * progress));
			if (value !== this.#getValue())
			{
				this.#setValue(value);
			}

			if (progress >= 1)
			{
				this.#frameId = null;
				if (this.#getValue() !== nextTarget)
				{
					this.#setValue(nextTarget);
				}

				return;
			}

			this.#frameId = this.#requestFrame(step);
		};

		this.#frameId = this.#requestFrame(step);
	}

	cancel()
	{
		if (this.#frameId !== null)
		{
			this.#cancelFrame(this.#frameId);
			this.#frameId = null;
		}
	}

	destroy()
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		this.cancel();
		Event.unbind(document, 'visibilitychange', this.#visibilityHandler);
	}

	#finish()
	{
		this.cancel();
		if (!this.#destroyed)
		{
			this.#setValue(this.#target);
		}
	}
}
