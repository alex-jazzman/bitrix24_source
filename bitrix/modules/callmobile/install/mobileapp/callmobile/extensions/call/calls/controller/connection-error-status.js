/**
 * @module call/calls/controller/connection-error-status
 */
jn.define('call/calls/controller/connection-error-status', (require, exports, module) => {
	const CALL_ALREADY_FINISHED_STATUS = 'call_already_finished';

	/**
	 * Status of a connect / start_call analytics event that ended in a failure.
	 *
	 * Sent as an outcome (`call_already_finished`), not as an `error_*` code: a closed room is
	 * a normal result, alongside success/busy/decline/no_answer. An `error_` prefix would put it
	 * back on the connection-errors dashboard next to real transport failures.
	 * Agreed with analytics; do not "unify" it with the CamelCase error_* server codes.
	 *
	 * Whitespace of a server code collapses into an underscore: 'internal error' and 'internal_error'
	 * are one code, and the dashboard must show them as one status.
	 *
	 * @param {*} errorCode
	 * @param {boolean} isRoomClosed
	 * @returns {string}
	 */
	const getConnectionErrorStatus = (errorCode, isRoomClosed) => (
		isRoomClosed ? CALL_ALREADY_FINISHED_STATUS : `error_${errorCode}`.replaceAll(/\s+/g, '_')
	);

	// Names mirror the web join taxonomy; an existing code always wins.
	const FailureCode = Object.freeze({
		failedRequest: 'FailedRequest',
		unexpectedResponse: 'UnexpectedResponse',
		largeCallNotSupported: 'LARGE_CALL_NOT_SUPPORTED',
		clientUnclassified: 'CLIENT_UNCLASSIFIED',
	});

	/**
	 * A map of error types to patterns for matching.
	 * Supports: strings (checked via .includes()), regular expressions (via .test()), and arrays of patterns.
	 *
	 * A copy of the web set in call/install/js/call/core/src/utils/get-unknown-error-type.js: the same
	 * keys in the same order with the same patterns, so one client defect reaches the dashboard under
	 * one code from both clients. The two declarations are held in step by
	 * callmobile/tests/accio/static/unknown-error-type-matches-web.test.mjs.
	 */
	/* eslint-disable unicorn/better-regex -- a pattern spelled otherwise than in the web set
	   would break the parity the copy exists for; the web source carries the same finding. */
	const ERROR_PATTERNS = {
		NULL_PROPERTY_READING: ['Cannot read properties of null', /Cannot read property.*of null/i],
		UNDEFINED_PROPERTY_READING: 'Cannot read properties of undefined',
		EMPTY_CALL_TOKEN: 'Empty callToken',
		UNKNOWN_JS_FUNCTION: 'BX JS Extension: Unknown JS function!',
		NOT_FUNCTION: 'is not a function',
		NULL_NOT_OBJECT: 'null is not an object',
		UNDEFINED_NOT_OBJECT: 'undefined is not an object',
		NULL_PROPERTY_ACCESS: /can't access property.*is null/i,
		UNDEFINED_PROPERTY_ACCESS: /can't access property.*is undefined/i,
		CALL_NOT_FOUND: 'Call not found',
		IS_NULL: 'is null',
		IS_UNDEFINED: 'is undefined',
		NOT_CONSTRUCTOR: 'is not a constructor',
	};
	/* eslint-enable unicorn/better-regex */

	/**
	 * @param {*} message
	 * @param {string|RegExp|Array} pattern
	 * @returns {boolean}
	 */
	const matchesPattern = (message, pattern) => {
		if (typeof message !== 'string')
		{
			return false;
		}

		if (typeof pattern === 'string')
		{
			return message.includes(pattern);
		}

		if (pattern instanceof RegExp)
		{
			return pattern.test(message);
		}

		if (Array.isArray(pattern))
		{
			return pattern.some((item) => matchesPattern(message, item));
		}

		return false;
	};

	/**
	 * Code of a failure the error did not name itself, derived from the text of the exception.
	 * The first matching rule wins; a text no rule knows stays CLIENT_UNCLASSIFIED.
	 *
	 * @param {*} errorMessage
	 * @returns {string}
	 */
	const getUnknownErrorType = (errorMessage) => {
		for (const [errorType, pattern] of Object.entries(ERROR_PATTERNS))
		{
			if (matchesPattern(errorMessage, pattern))
			{
				return errorType;
			}
		}

		return FailureCode.clientUnclassified;
	};

	/**
	 * @param {*} errorCode
	 * @param {{
	 *   isTransportError?: boolean,
	 *   hasServerResponse?: boolean,
	 *   isLargeCallRefusal?: boolean,
	 *   rejectionText?: string,
	 *   errorMessage?: string,
	 * }} facts
	 * @returns {string}
	 */
	const resolveFailureCode = (
		errorCode,
		{
			isTransportError = false,
			hasServerResponse = false,
			isLargeCallRefusal = false,
			rejectionText = '',
			errorMessage = '',
		} = {},
	) => {
		if (errorCode !== undefined && errorCode !== null && errorCode !== '')
		{
			return errorCode;
		}

		// Above the string rule on purpose: the refusal arrives as the bare 'largeCallsRejection'
		// token, and the reverse order would report it under that token instead of the product code.
		if (isLargeCallRefusal)
		{
			return FailureCode.largeCallNotSupported;
		}

		// A rejection that is a bare string names the failure itself.
		if (rejectionText !== '')
		{
			return rejectionText;
		}

		if (isTransportError)
		{
			return FailureCode.failedRequest;
		}

		if (hasServerResponse)
		{
			return FailureCode.unexpectedResponse;
		}

		return getUnknownErrorType(errorMessage);
	};

	module.exports = { getConnectionErrorStatus, resolveFailureCode, getUnknownErrorType, FailureCode };
});
