import { Type } from 'main.core';
import { FieldRegistry } from '../field-registry/field-registry';
import { getTypeExtension, loadTypeExtension } from '../../infrastructure/service/type-loader/type-loader';

/**
 * Loads the extensions of the given field types ahead of the form, so the form draws them at once
 * instead of through lazy wrappers. Registered types and types outside the map are skipped. Never
 * rejects: after it a type is either registered or goes to the server synchronously.
 */
export async function preloadFieldTypes(types: string[]): Promise<void>
{
	const extensions: Set<string> = new Set();

	new Set(types).forEach((type) => {
		const extension = FieldRegistry.has(type) ? null : getTypeExtension(type);
		if (!Type.isNull(extension))
		{
			extensions.add(extension);
		}
	});

	await Promise.all([...extensions].map((extension) => loadTypeExtension(extension)));
}
