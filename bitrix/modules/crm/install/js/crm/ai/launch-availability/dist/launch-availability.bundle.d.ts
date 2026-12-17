/* eslint-disable */
type LaunchContext = {
	activityId: number;
	ownerTypeId: number;
	ownerId: number;
	assessmentSettingsId?: number;
	mode?: 'launch' | 'reassess';
};

type AvailabilityResponse = {
	version: 1;
	scenarios: Record<string, ScenarioAvailability>;
};

type ScenarioAvailability = {
	allowed: boolean;
	reasons: AvailabilityReason[];
	missingPermissions: MissingPermission[];
};

type AvailabilityReason = {
	code: string;
	message: string;
};

type MissingPermission = {
	id: string;
	name: string;
};

declare namespace BX.Crm.AI {
	class LaunchAvailability {
		static isEnabled(): boolean;
		load(context: LaunchContext): Promise<AvailabilityResponse>;
		fromErrors(errors: unknown): ScenarioAvailability | null;
		dispose(): void;
	}

	class LaunchControl {
		apply(element: HTMLElement, availability?: ScenarioAvailability | null): HTMLElement;
		describe(availability?: ScenarioAvailability | null): string;
		dispose(): void;
	}
}
