/**
 * The bounds of a personal limit, in whole gigabytes, as the contract draws them.
 *
 * Two places read the same two numbers: the transport, which must not assemble a request the server
 * would only refuse, and the field the limit is typed into, which says what is wrong before
 * anything travels at all. Written down twice, the two would part the day the contract moves one of
 * them, and the field would let through exactly what the transport refuses.
 *
 * The judgement itself stays with the server - it holds these bounds too and answers a limit
 * outside them with a refusal of its own. What stands here spares the administrator that wait and
 * is never the only thing keeping a wrong limit out.
 */
export const MIN_QUOTA_GB = 1;

/**
 * One pebibyte. The limit is stored as bytes in a bigint, and a larger one overflows the column it
 * is kept in - so the ceiling is where the storage ends rather than where somebody drew a line.
 */
export const MAX_QUOTA_GB = 1_048_576;

/**
 * What a gigabyte of a limit is worth in bytes. The limit is typed in gigabytes and lives in bytes
 * everywhere else - it is stored as bytes and it comes back in the row as bytes - so the two are
 * told apart by this one number.
 *
 * The server counts a gigabyte the same way while storing the limit. Counted differently here, the
 * interface would draw a line the portal does not hold: a limit called smaller than the size
 * already taken while the server holds it larger, or the other way round.
 */
export const BYTES_IN_GIGABYTE = 1024 ** 3;
