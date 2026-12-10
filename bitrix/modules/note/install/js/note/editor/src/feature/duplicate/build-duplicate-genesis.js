import * as Y from 'yjs';
import { prosemirrorJSONToYDoc } from '@tiptap/y-tiptap';

import { getEditorSchema } from '../../utils/build-schema';
import { uint8ArrayToBase64 } from '../../utils/binary';

/**
 * The genesis state of a copy: its JSON as a Y.Doc, encoded the way saveYjsState takes it. Built under
 * the same fragment name and schema the provider reads the document with (see ydoc-factory.js).
 */
export function buildDuplicateGenesis(json: Object, schema: Object = getEditorSchema()): string
{
	const doc = prosemirrorJSONToYDoc(schema, json, 'prosemirror');
	try
	{
		return uint8ArrayToBase64(Y.encodeStateAsUpdate(doc));
	}
	finally
	{
		doc.destroy();
	}
}
