export type RestError = {
	ex: {
		error: string,
		error_description: string,
	}
};

// A transport failure - a timeout, a cancelled request - answers with no `ex` at all, and the caller
// asking for the code is already inside its own error path: a throw here would replace the refusal it
// was about to show with a rejection nobody handles. An unnamed reason falls to the default text.
export const extractRestErrorCode = (error: ?RestError): ?string => {
	return error?.ex?.error;
};
