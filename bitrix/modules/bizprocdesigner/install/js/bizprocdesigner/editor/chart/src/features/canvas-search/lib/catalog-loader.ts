/**
 * The catalogs the titles of references of the canvas search come from, loaded on a non-empty pass of the search:
 * the fields of the document of the template and its global constants and variables, each only when a block
 * refers to it and the cache does not know it yet. The loader goes to the network only through the caches it is
 * given, changes none of them and tells nothing to the user: a refusal is written down by the cache.
 */

import { Type } from 'main.core';
import { toRaw } from 'ui.vue3';

import { CATALOG_REFERENCE_OBJECTS, collectReferencedObjects } from '../../../entities/blocks/lib';
import { documentFieldsCache, getDocumentTypeKey } from '../../../shared/utils/document-fields-cache';
import { GLOBAL_FIELD_MODES, globalFieldsCache } from '../../../shared/utils/global-fields-cache';

/**
 * @typedef {{
 *     readBlocks: function(): ?Array<Block>,
 *     readDocumentType: function(): ?Array<string>,
 *     readDocumentTypeSigned: function(): ?string,
 *     onSettled: function(): void,
 *     documentFields?: {
 *         has: function(Array<string>): boolean,
 *         hasFailed: function(Array<string>): boolean,
 *         fetchFields: function(Array<string>): Promise<mixed>,
 *     },
 *     globalFields?: {
 *         has: function(string, string): boolean,
 *         load: function(string, string): Promise<mixed>,
 *     },
 * }} CatalogLoaderOptions
 */

/**
 * @typedef {{ object: string, key: string, load: function(): Promise<mixed> }} CatalogRequest
 */

const GLOBAL_CATALOGS = Object.freeze([
	[CATALOG_REFERENCE_OBJECTS.GLOBAL_CONST, GLOBAL_FIELD_MODES.CONSTANT],
	[CATALOG_REFERENCE_OBJECTS.GLOBAL_VAR, GLOBAL_FIELD_MODES.VARIABLE],
]);

/**
 * @param {CatalogLoaderOptions} options
 * @returns {{ onSearchPass: function(string): void }}
 */
export function createCatalogLoader({
	readBlocks,
	readDocumentType,
	readDocumentTypeSigned,
	onSettled,
	documentFields = documentFieldsCache,
	globalFields = globalFieldsCache,
})
{
	/** @type {Set<string>} */
	const keysInFlight = new Set();

	/**
	 * @returns {Array<CatalogRequest>}
	 */
	function collectCandidates()
	{
		const candidates = [];

		const documentType = readDocumentType();
		if (Type.isArrayFilled(documentType))
		{
			const key = `${CATALOG_REFERENCE_OBJECTS.DOCUMENT}:${getDocumentTypeKey(documentType)}`;
			if (
				!keysInFlight.has(key)
				&& !documentFields.has(documentType)
				&& !documentFields.hasFailed(documentType)
			)
			{
				candidates.push({
					object: CATALOG_REFERENCE_OBJECTS.DOCUMENT,
					key,
					load: () => documentFields.fetchFields(documentType),
				});
			}
		}

		const documentTypeSigned = readDocumentTypeSigned();
		if (Type.isStringFilled(documentTypeSigned))
		{
			for (const [object, mode] of GLOBAL_CATALOGS)
			{
				const key = `${object}:${documentTypeSigned}`;
				if (!keysInFlight.has(key) && !globalFields.has(mode, documentTypeSigned))
				{
					candidates.push({ object, key, load: () => globalFields.load(mode, documentTypeSigned) });
				}
			}
		}

		return candidates;
	}

	/**
	 * @param {CatalogRequest} request
	 * @returns {Promise<void>}
	 */
	async function start({ key, load })
	{
		keysInFlight.add(key);

		try
		{
			await load();
		}
		catch
		{
			// The cache writes a refusal down itself, and a refusal is signalled like an answer.
		}
		finally
		{
			keysInFlight.delete(key);
			onSettled();
		}
	}

	return {
		onSearchPass(needle)
		{
			if (!Type.isStringFilled(needle))
			{
				return;
			}

			const candidates = collectCandidates();
			if (candidates.length === 0)
			{
				return;
			}

			const referenced = collectReferencedObjects(
				toRaw(readBlocks()) ?? [],
				new Set(candidates.map(({ object }) => object)),
			);

			for (const request of candidates)
			{
				if (referenced.has(request.object))
				{
					start(request);
				}
			}
		},
	};
}
