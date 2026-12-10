/**
 * @module call/calls/layout/rerank-delta
 */
jn.define('call/calls/layout/rerank-delta', (require, exports, module) => {
	/**
	 * The four transition kinds tracked between flushes (ALG-05 groups 1->4).
	 * @type {RerankTransitionKind[]}
	 */
	const KINDS = ['startedTalking', 'stoppedTalking', 'videoOn', 'videoOff'];

	/**
	 * Opposite transition for each kind. Recording a transition whose opposite is still
	 * pending in the same batch collapses the pair: a participant that "started then
	 * immediately stopped" (or turned video on then off) leaves no trace, so the flush
	 * never promotes on a transition that has already been undone.
	 * @type {Record<RerankTransitionKind, RerankTransitionKind>}
	 */
	const OPPOSITE = {
		startedTalking: 'stoppedTalking',
		stoppedTalking: 'startedTalking',
		videoOn: 'videoOff',
		videoOff: 'videoOn',
	};

	/**
	 * Event accumulator for the rerank window (ALG-05). Collects confirmed talking/camera
	 * transitions between flushes as Sets of userId (duplicates within a batch collapse),
	 * collapses opposite pairs on record, and drains a SIG-01 `Delta` snapshot atomically.
	 *
	 * Pure and dependency-free (no `state`/DOM/native modules) so it is unit-testable in
	 * isolation and can be held as an instance field by `CallLayout` (ADR: the accumulator
	 * stays a field of `CallLayout`). It captures EVENTS (started/stopped/videoOn/videoOff),
	 * not a diff of snapshots — a diff cannot tell started from stopped nor keep batch order.
	 */
	class RerankDelta
	{
		#sets = {
			startedTalking: new Set(),
			stoppedTalking: new Set(),
			videoOn: new Set(),
			videoOff: new Set(),
		};

		/**
		 * Records one confirmed transition. If the opposite transition for the same id is
		 * still pending in this batch, the pair is collapsed (the opposite is removed and
		 * nothing is added); otherwise the id joins its kind's Set.
		 * @param {RerankTransitionKind} kind
		 * @param {number} id
		 */
		record(kind, id)
		{
			const opposite = OPPOSITE[kind];
			if (!opposite)
			{
				return;
			}

			if (this.#sets[opposite].has(id))
			{
				this.#sets[opposite].delete(id);
			}
			else
			{
				this.#sets[kind].add(id);
			}
		}

		/**
		 * Returns a SIG-01 `Delta` snapshot (arrays per group) and atomically clears the
		 * accumulator, so the next batch starts empty and no transition is counted twice.
		 * @return {Delta}
		 */
		drain()
		{
			const snapshot = {
				startedTalking: Array.from(this.#sets.startedTalking),
				stoppedTalking: Array.from(this.#sets.stoppedTalking),
				videoOn: Array.from(this.#sets.videoOn),
				videoOff: Array.from(this.#sets.videoOff),
			};

			this.clear();

			return snapshot;
		}

		/**
		 * Drops a single id from every group — a participant that left `Connected` must not
		 * carry pending transitions into the next flush.
		 * @param {number} id
		 */
		resetFor(id)
		{
			for (const kind of KINDS)
			{
				this.#sets[kind].delete(id);
			}
		}

		/**
		 * Reconciles the accumulator against live state (Q-1): drops every id whose
		 * participant is no longer `Connected`. Transitions of participants that stayed
		 * `Connected` are preserved.
		 * @param {function(number): boolean} isConnected
		 */
		reconcile(isConnected)
		{
			for (const kind of KINDS)
			{
				for (const id of Array.from(this.#sets[kind]))
				{
					if (!isConnected(id))
					{
						this.#sets[kind].delete(id);
					}
				}
			}
		}

		/**
		 * Empties every group. Used by drain (atomic reset) and on layout destroy.
		 */
		clear()
		{
			for (const kind of KINDS)
			{
				this.#sets[kind].clear();
			}
		}
	}

	module.exports = { RerankDelta };
});
