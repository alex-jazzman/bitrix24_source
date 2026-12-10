/* eslint-disable */
declare namespace BX.Disk.DockedUploaderInternal.Lib {
	/**
	 * The deadline every lazy `Runtime.loadExtension` of the widget is awaited under. Past it the
	 * wait is rejected, so a caller that answers a refused load already has an answer for a load
	 * that never came.
	 *
	 * The threshold answers the CALLER; it cancels nothing. main.core offers no way to take a load
	 * back, and an extension that arrives late is still worth having, so the chain behind `load` is
	 * left running untouched: a late arrival is simply found ready by whoever asks next.
	 */
	function withLoadTimeout<T>(load: Promise<T>): Promise<T>;
}
