/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Lib {
		/** Byte-based progress: uploaded bytes out of the total, the unit of all aggregates. */
		type ByteProgress = {
			uploaded: number;
			total: number;
		};

		/**
		 * Progress is measured by data volume, not by file count (LBS section 12 item 13, the key
		 * difference from legacy). These are pure helpers over byte aggregates; the store
		 * feeds them the numbers (owner: live transport bytes + committed; other tabs and
		 * restore: the contract aggregates readySize/uploadedSize).
		 */
		/** Integer percent in [0, 100]; 0 when there is nothing to upload. */
		function computePercent(progress: ByteProgress): number;

		/**
		 * Every byte has left, but the server has not confirmed the files yet: the bar stops one short
		 * of the end, so "100%" is said only of what is really saved.
		 */
		function holdUntilConfirmed(percent: number, isConfirmed: boolean): number;

		/** Sum byte-progress parts (overall = sum of leaf bytes; folder = sum of descendant bytes). */
		function sumProgress(parts: ByteProgress[]): ByteProgress;
	}
}

export {};
