/** Byte-based progress: uploaded bytes out of the total, the unit of all aggregates. */
export type ByteProgress = {
	uploaded: number;
	total: number;
};
