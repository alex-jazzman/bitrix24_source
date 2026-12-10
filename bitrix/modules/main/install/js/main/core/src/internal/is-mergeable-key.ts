/**
 * Checks that a deep merge may copy the source key.
 *
 * An own `__proto__` key (e.g. from JSON.parse) would let the merge descend into the target's
 * prototype, Object.prototype for a plain target. `constructor` and `prototype` stay ordinary
 * data: an inherited `constructor` is a function, which the merges replace instead of descending
 * into, so they cannot reach Object.prototype.
 * @param key
 * @return {boolean}
 */
export default function isMergeableKey(key: string): boolean
{
	return key !== '__proto__';
}
