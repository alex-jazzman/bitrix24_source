// Pure "error response -> what the interface does" classifier. Picks the branch a code maps to;
// it never shows anything itself, that is left to the `feature` layer components that call
// this. An unknown code (the dictionary may grow on the server before it grows here) always
// falls back to the generic branch.
import {
	ErrorCode,
	type ItemsLimitExceededCustomData,
	type RuleFieldUnknownCustomData,
	type RunAlreadyActiveCustomData,
	type StrictnessNotAllowedCustomData,
} from '../../const/error';

export const ErrorBranch = Object.freeze({
	Restricted: 'restricted',
	Message: 'message',
	RuleEmpty: 'ruleEmpty',
	RuleFieldUnknown: 'ruleFieldUnknown',
	StrictnessNotAllowed: 'strictnessNotAllowed',
	RunAlreadyActive: 'runAlreadyActive',
	QueueBusy: 'queueBusy',
	RunNotFound: 'runNotFound',
	RunAlreadyFinished: 'runAlreadyFinished',
	TemplateNotFound: 'templateNotFound',
	ItemsLimitExceeded: 'itemsLimitExceeded',
	RefreshLimitExceeded: 'refreshLimitExceeded',
	Unknown: 'unknown',
});

export type ErrorBranchValue = typeof ErrorBranch[keyof typeof ErrorBranch];

export type ErrorLike = {
	code: string,
	message: string,
	customData: Record<string, unknown> | null,
};

export type ErrorView =
	| { branch: 'restricted', message: string }
	| { branch: 'message', message: string }
	| { branch: 'ruleEmpty', message: string }
	| { branch: 'ruleFieldUnknown', message: string, missingFieldIds: string[] }
	| { branch: 'strictnessNotAllowed', message: string, fieldId: string, allowedStrictness: string[] }
	| { branch: 'runAlreadyActive', message: string, activeRun: RunAlreadyActiveCustomData['activeRun'] | null }
	| { branch: 'queueBusy', message: string }
	| { branch: 'runNotFound', message: string }
	| { branch: 'runAlreadyFinished', message: string }
	| { branch: 'templateNotFound', message: string }
	| { branch: 'itemsLimitExceeded', message: string, limit: number | null }
	| { branch: 'refreshLimitExceeded', message: string }
	| { branch: 'unknown', message: string }
;

export function resolveErrorView(error: ErrorLike): ErrorView
{
	const { code, message, customData } = error;

	switch (code)
	{
		case ErrorCode.Restricted:
			return { branch: ErrorBranch.Restricted, message };

		case ErrorCode.TypeUnknown:
		case ErrorCode.AccessDenied:
		case ErrorCode.RuleLimitExceeded:
			return { branch: ErrorBranch.Message, message };

		case ErrorCode.RuleEmpty:
			return { branch: ErrorBranch.RuleEmpty, message };

		case ErrorCode.RuleFieldUnknown:
		{
			const data = customData as RuleFieldUnknownCustomData | null;

			return { branch: ErrorBranch.RuleFieldUnknown, message, missingFieldIds: data?.missingFieldIds ?? [] };
		}

		case ErrorCode.StrictnessNotAllowed:
		{
			const data = customData as StrictnessNotAllowedCustomData | null;

			return {
				branch: ErrorBranch.StrictnessNotAllowed,
				message,
				fieldId: data?.fieldId ?? '',
				allowedStrictness: data?.allowedStrictness ?? [],
			};
		}

		case ErrorCode.RunAlreadyActive:
		{
			const data = customData as RunAlreadyActiveCustomData | null;

			return { branch: ErrorBranch.RunAlreadyActive, message, activeRun: data?.activeRun ?? null };
		}

		case ErrorCode.QueueBusy:
			return { branch: ErrorBranch.QueueBusy, message };

		case ErrorCode.RunNotFound:
			return { branch: ErrorBranch.RunNotFound, message };

		case ErrorCode.RunAlreadyFinished:
			return { branch: ErrorBranch.RunAlreadyFinished, message };

		case ErrorCode.TemplateNotFound:
			return { branch: ErrorBranch.TemplateNotFound, message };

		case ErrorCode.RefreshLimitExceeded:
			return { branch: ErrorBranch.RefreshLimitExceeded, message };

		case ErrorCode.ItemsLimitExceeded:
		{
			const data = customData as ItemsLimitExceededCustomData | null;

			return { branch: ErrorBranch.ItemsLimitExceeded, message, limit: data?.limit ?? null };
		}

		default:
			return { branch: ErrorBranch.Unknown, message };
	}
}
