/* eslint-disable */
type HandOutOptions = {
	signersListId?: number | null;
	templateIds?: number[] | null;
};

declare namespace BX.Sign.V2.B2e {
	/**
	 * The popup of the hand-out (TPL-02) - the single entry point of the feature for the grids that open it.
	 *
	 * The answer is the operation that was started, or nothing when the popup was closed without starting
	 * one. A refusal of the start never reaches the caller: it is answered inside the popup, so the grid
	 * that opened it has nothing to handle.
	 */
	function openHandOutPopup(options?: HandOutOptions): Promise<number | null>;
}
