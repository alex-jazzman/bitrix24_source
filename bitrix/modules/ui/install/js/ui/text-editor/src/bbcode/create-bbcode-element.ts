import { type BBCodeElementNode, type BBCodeScheme } from 'ui.bbcode.model';

import { type BBCodeElementOptions } from './types';

/**
 * Builds a BBCode element through the editor's scheme.
 *
 * `inline` is passed by five call sites, though the node constructor reads only `value` and
 * `attributes`: inline-ness comes from the tag group in the scheme, so the flag is accepted and dropped.
 */
export function createBBCodeElement(scheme: BBCodeScheme, options: BBCodeElementOptions): BBCodeElementNode
{
	return scheme.createElement(options);
}
