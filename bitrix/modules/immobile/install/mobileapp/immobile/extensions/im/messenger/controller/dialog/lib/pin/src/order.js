/**
 * @module im/messenger/controller/dialog/lib/pin/order
 */
jn.define('im/messenger/controller/dialog/lib/pin/order', (require, exports, module) => {
	/**
	 * The single place where CONTRACT-ALG-01 lives on the client: the header panel and the list of
	 * pinned messages take the order from here, so the two surfaces cannot drift apart the way they
	 * did before.
	 *
	 * Both sets come from the server ordered by messageId DESC and are never re-sorted here: the
	 * helper only merges them. The header reads the position in that merge; records carry no numbers.
	 *
	 * @class PinOrder
	 */
	class PinOrder
	{
		/**
		 * The stepping sequence of the header. One message carrying both marks gives two entries:
		 * the shared one first, the personal one right after it (rule 3).
		 *
		 * @param {PinOrderBlocks} blocks
		 * @return {Array<PinOrderEntry>}
		 */
		static headerSequence({ commonPins = [], personalPins = [] })
		{
			const sequence = [];
			let commonIndex = 0;
			let personalIndex = 0;

			while (commonIndex < commonPins.length && personalIndex < personalPins.length)
			{
				if (personalPins[personalIndex].messageId > commonPins[commonIndex].messageId)
				{
					sequence.push(PinOrder.#toEntry(personalPins[personalIndex], true));
					personalIndex++;
				}
				else
				{
					sequence.push(PinOrder.#toEntry(commonPins[commonIndex], false));
					commonIndex++;
				}
			}

			commonPins.slice(commonIndex).forEach((pin) => sequence.push(PinOrder.#toEntry(pin, false)));
			personalPins.slice(personalIndex).forEach((pin) => sequence.push(PinOrder.#toEntry(pin, true)));

			return sequence;
		}

		/**
		 * Place of the record in the merged sequence and the length of that same sequence.
		 * Position is 1-based; zero means the record is not in the sequence.
		 *
		 * @param {PinOrderEntry} entry
		 * @param {PinOrderBlocks} blocks
		 * @return {PinOrderPosition}
		 */
		static positionInSequence(entry, blocks)
		{
			return PinOrder.placeInSequence(entry, PinOrder.headerSequence(blocks));
		}

		/**
		 * The same place, but over a sequence the surface has already merged. A surface that walks
		 * its whole sequence takes this form: merging the blocks again for every record turns one
		 * panel refresh into as many merges as there are records.
		 *
		 * @param {PinOrderEntry} entry
		 * @param {Array<PinOrderEntry>} sequence
		 * @return {PinOrderPosition}
		 */
		static placeInSequence(entry, sequence)
		{
			return {
				position: PinOrder.#indexInSequence(entry, sequence) + 1,
				total: sequence.length,
			};
		}

		/**
		 * The step goes from a newer message to an older one and cycles after the earliest one
		 * (AC-017).
		 *
		 * @param {PinOrderEntry} entry
		 * @param {PinOrderBlocks} blocks
		 * @return {PinOrderEntry|null}
		 */
		static nextEntry(entry, blocks)
		{
			const sequence = PinOrder.headerSequence(blocks);

			if (sequence.length === 0)
			{
				return null;
			}

			const index = PinOrder.#indexInSequence(entry, sequence);
			const nextIndex = index >= sequence.length - 1 ? 0 : index + 1;

			return sequence[nextIndex];
		}

		/**
		 * @param {PinModelState|PersonalPinModelState} pin
		 * @param {boolean} isPersonal
		 * @return {PinOrderEntry}
		 */
		static #toEntry(pin, isPersonal)
		{
			return { ...pin, isPersonal };
		}

		/**
		 * A message carrying both marks sits in the sequence twice, so the kind of the mark tells the
		 * two entries apart.
		 *
		 * @param {PinOrderEntry} entry
		 * @param {Array<PinOrderEntry>} sequence
		 * @return {number} -1 when the entry has left the sequence
		 */
		static #indexInSequence(entry, sequence)
		{
			const isPersonal = Boolean(entry?.isPersonal);

			return sequence.findIndex(
				(item) => item.messageId === entry?.messageId && item.isPersonal === isPersonal,
			);
		}
	}

	module.exports = { PinOrder };
});
