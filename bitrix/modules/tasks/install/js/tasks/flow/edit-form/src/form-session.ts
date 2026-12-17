import { Event, Type } from 'main.core';
import { SidePanel } from 'main.sidepanel';
import { PopupManager } from 'main.popup';
import { FocusNavigator, InteractivityChecker } from 'ui.a11y';

/**
 * @typedef {'closed' | 'origin-destroyed' | 'open-failed'} TerminalReason
 * @typedef {'saved' | 'not-saved' | 'unknown'} TerminalOutcome
 * @typedef {{isOriginAlive: () => boolean, resolveReturnTarget: () => HTMLElement | null,
 * onTerminal: (result: {reason: TerminalReason, outcome: TerminalOutcome}) => void}} OpeningContext
 */

export class FormSession
{
	/** @type {OpeningContext | null} */
	#context;
	/** @type {Array<{node: HTMLElement, isOpen: () => boolean}>} */
	#surfaces = [];
	/** @type {TerminalReason | null} */
	#reason = null;
	/** @type {TerminalOutcome} */
	#outcome = 'not-saved';
	/** @type {TerminalOutcome} */
	#outcomeBeforeSaving = 'not-saved';
	#active = true;
	#generation = 0;
	#scheduled = false;
	#returnConsumed = false;
	#userNavigated = false;
	#openingTarget;
	#onComplete;

	/**
	 * @param {OpeningContext | null} context
	 * @param {(outcome: TerminalOutcome) => void} onComplete
	 */
	constructor(context, onComplete)
	{
		this.#context = context;
		this.#onComplete = onComplete;
		this.#openingTarget = document.activeElement;
		Event.bind(document, 'pointerdown', this.#onUserNavigation, true);
		Event.bind(document, 'keydown', this.#onUserNavigation, true);
	}

	getGeneration()
	{
		return this.#generation;
	}

	isCurrent(generation = this.#generation)
	{
		return this.#active && this.#reason === null && generation === this.#generation;
	}

	isOriginAlive()
	{
		return !this.#context || this.#context.isOriginAlive();
	}

	hasOpeningContext()
	{
		return !Type.isNil(this.#context);
	}

	getOpeningTarget()
	{
		return this.#openingTarget;
	}

	getOutcome()
	{
		return this.#outcome;
	}

	markSaving()
	{
		this.#outcomeBeforeSaving = this.#outcome;
		this.#outcome = 'unknown';
	}

	// A refusal of the server leaves the outcome of the earlier attempts, an unconfirmed one included.
	markRefused()
	{
		this.#outcome = this.#outcomeBeforeSaving;
	}

	markSaved()
	{
		this.#outcome = 'saved';
	}

	addSurface(node, isOpen)
	{
		this.#surfaces.push({ node, isOpen });
	}

	finish(reason = 'closed')
	{
		if (!this.#active)
		{
			return;
		}

		if (this.#reason === null || reason === 'origin-destroyed')
		{
			this.#reason = reason;
			this.#generation++;
		}

		if (this.#scheduled)
		{
			return;
		}

		this.#scheduled = true;
		queueMicrotask(() => {
			this.#scheduled = false;
			if (!this.#active || this.#surfaces.some((surface) => surface.isOpen()))
			{
				return;
			}

			this.#finalize();
		});
	}

	#finalize()
	{
		Event.unbind(document, 'pointerdown', this.#onUserNavigation, true);
		Event.unbind(document, 'keydown', this.#onUserNavigation, true);
		this.#onComplete(this.#outcome);
		this.#active = false;
		const reason = this.isOriginAlive() ? this.#reason : 'origin-destroyed';
		this.#context?.onTerminal({ reason, outcome: this.#outcome });

		if (!this.#context || this.#returnConsumed)
		{
			return;
		}

		this.#returnConsumed = true;
		if (reason === 'origin-destroyed' || !this.#canReturn())
		{
			return;
		}

		const target = this.#context.resolveReturnTarget();
		if (!this.#canReturn() || !Type.isElementNode(target) || !InteractivityChecker.isFocusable(target))
		{
			return;
		}

		FocusNavigator.restoreFocus(target, { preventScroll: true });
	}

	#canReturn()
	{
		if (!this.isOriginAlive() || this.#userNavigated)
		{
			return false;
		}

		const active = document.activeElement;
		if (
			active !== document.body && active !== this.#openingTarget
			&& !this.#surfaces.some((surface) => surface.node.contains(active))
		)
		{
			return false;
		}

		const topSlider = SidePanel.Instance.getTopSlider();
		if (topSlider?.isOpen() && !this.#owns(topSlider.getContainer()))
		{
			return false;
		}

		return !PopupManager.getPopups().some((popup) => (
			popup.isShown() && !this.#owns(popup.getPopupContainer())
		));
	}

	#owns(node)
	{
		return this.#surfaces.some((surface) => surface.node === node || surface.node.contains(node));
	}

	// Only the latest press or key counts: a user back in the form, a cancelled close included, has not left it.
	#onUserNavigation = (event) => {
		if (Type.isElementNode(event.target))
		{
			this.#userNavigated = !this.#owns(event.target);
		}
	};
}
