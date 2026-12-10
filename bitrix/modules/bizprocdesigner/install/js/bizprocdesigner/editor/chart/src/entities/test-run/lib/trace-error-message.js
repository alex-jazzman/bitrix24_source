import { Type } from 'main.core';

import { DEBUG_TRACE_TYPES } from '../../debug-bar/constants';
import { type DebugTraceSchema } from '../../debug-bar/types';

/**
 * The reason of an error the way the user reads it: the message of the exception a failed activity threw,
 * otherwise the text of the entry. The file, the line and the rest of the context stay in the journal.
 */
export function errorMessageOf(trace: DebugTraceSchema): string | null
{
	if (trace.type !== DEBUG_TRACE_TYPES.ERROR)
	{
		return null;
	}

	const exceptionMessage = trace.context?.exception?.message;
	if (Type.isStringFilled(exceptionMessage))
	{
		return exceptionMessage;
	}

	return Type.isStringFilled(trace.message) ? trace.message : null;
}
