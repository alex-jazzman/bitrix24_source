/* eslint-disable */
declare namespace BX.Disk.DockedUploaderInternal.Lib {
	/**
	 * Splits a list into consecutive chunks of at most `size` elements, keeping order.
	 * The batched queue endpoints cap a request (server ceiling 500 rows), so the callers
	 * slice their volleys client-side: ownership at 200 rows, the commit flush at 25.
	 */
	function chunkList<T>(list: T[], size: number): T[][];
}
