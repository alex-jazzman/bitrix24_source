export type LaunchContext = {
	activityId: number;
	ownerTypeId: number;
	ownerId: number;
	assessmentSettingsId?: number;
	mode?: 'launch' | 'reassess';
};

export type AvailabilityReason = {
	code: string;
	message: string;
};

export type MissingPermission = {
	id: string;
	name: string;
};

export type ScenarioAvailability = {
	allowed: boolean;
	reasons: AvailabilityReason[];
	missingPermissions: MissingPermission[];
};

export type AvailabilityResponse = {
	version: 1;
	scenarios: Record<string, ScenarioAvailability>;
};
