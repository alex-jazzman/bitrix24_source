export type SetupPath = 'self' | 'integrator';

export type StepStatus = 'not_started' | 'done' | 'disabled';

export type AssignmentState = {
	responsibleId: number | null,
	responsibleStatus?: string | null,
	chatId: number | null,
	steps: Record<string, StepStatus>,
};

export type ResponsibleRemovalRequest = {
	moduleId: string,
	sectionCode: string,
};

export type ResponsibleAssignmentRequest = {
	moduleId: string,
	sectionCode: string,
	responsibleId: number,
};

export type ProgressModel = {
	completed: number,
	total: number,
	percent: number,
};

export type StepActionModel = (
	| { type: 'slider' | 'open', url: string, code?: never }
	| { type: 'helpdesk' | 'featurePromoter', code: string, url?: never }
	| { type: 'mobileAuth' | 'desktopDownload', url?: never, code?: never }
);

export type ResponsibleModel = {
	id: number,
	name: string,
	avatar: string | null,
	position: string,
	status: string,
};

export type StepModel = {
	code: string,
	title: string,
	status: StepStatus,
	disabled: boolean,
	action: StepActionModel | null,
};

export type SubsectionModel = {
	code: string,
	title: string,
	disabled: boolean,
	steps: StepModel[],
};

export type ImplementationSectionModel = {
	code: string,
	moduleId: string,
	title: string,
	responsibleId: number | null,
	responsible: ResponsibleModel | null,
	progress: ProgressModel,
	subsections: SubsectionModel[],
};

export type PageModel = {
	header: {
		setupPath: SetupPath | null,
		chatId: number | null,
		integrator: {
			id: number,
			name: string,
			logo: string | null,
		} | null,
		onboarding: boolean,
		progress: number,
	},
	sections: ImplementationSectionModel[],
	overallProgress: ProgressModel,
	permissions: {
		canManage: boolean,
	},
	currentUser: {
		id: number,
		name: string,
	},
};

export type StepUpdatePayload = {
	stepCode: string,
	status: StepStatus,
	sectionProgress: ProgressModel,
	overallProgress: number,
};

export type ImplementationSectionStoreState = {
	page: PageModel | null,
	isLoading: boolean,
	errorCode: string | null,
};
