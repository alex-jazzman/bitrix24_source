/* eslint-disable */
type VisibilityState = 'visible' | 'hidden' | 'unknown';

type VisibilityControllerOptions = {
	form: HTMLElement;
	activityFields: ActivityField[];
	getCurrentValue: (propertyKey: string, fieldName: string) => unknown;
	resolveElement: (settingKey: string) => HTMLElement | null;
	onKnownState?: (settingKey: string, state: 'visible' | 'hidden') => void;
};

type ActivityField = {
	property?: {
		Visibility?: unknown;
		Hidden?: boolean;
	};
	meta?: {
		settingKey?: string;
		visibilityValues?: Record<string, unknown>;
		visibilityActive?: boolean;
	};
};

declare namespace BX.Bizproc.Feature {
	function evaluateVisibility(visibility: unknown, values: Record<string, unknown>): VisibilityState;

	class VisibilityController {
		constructor(options: VisibilityControllerOptions);
		refresh(): void;
		destroy(): void;
	}
}
