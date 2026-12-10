import BaseCache from './base-cache';
import { type ICacheStorage } from './storage/i-cache-storage';
import LsCacheStorage from './storage/ls-storage';

/**
 * Cache backed by localStorage, so entries survive page reloads.
 *
 * Pass an own key to keep entries apart from other caches: caches without a key
 * share one localStorage stack.
 */
export default class LocalStorageCache<T = unknown> extends BaseCache<T>
{
	/**
	 * @private
	 */
	storage: ICacheStorage;

	constructor(key?: string)
	{
		super();
		this.storage = new LsCacheStorage(key);
	}
}
