/* eslint-disable */
declare global {
	namespace BX.Intranet {
		type ImplementationSectionAppOptions = {
			initialPage?: PageModel;
			isReadOnly?: boolean;
			isLoading?: boolean;
			errorCode?: string | null;
		};

		class ImplementationSectionApp extends ImplementationSectionApplication {
			constructor(container: HTMLElement, options?: ImplementationSectionAppOptions);
			static mount(container: HTMLElement, options?: ImplementationSectionAppOptions): ImplementationSectionApp;
		}

		const tryApplyStepUpdate: (payload: unknown, store: StepUpdateStore) => boolean;
	}
}

type ActionRunner = {
	runAction: (action: string, options: {
		method?: 'GET' | 'POST';
		data?: Record<string, unknown>;
	}) => Promise<{
		data: unknown;
	}>;
};

type PageModel = {
	header: {
		setupPath: SetupPath | null;
		chatId: number | null;
		integrator: {
			id: number;
			name: string;
			logo: string | null;
		} | null;
		onboarding: boolean;
		progress: number;
	};
	sections: ImplementationSectionModel[];
	overallProgress: ProgressModel;
	permissions: {
		canManage: boolean;
	};
	currentUser: {
		id: number;
		name: string;
	};
};

type SetupPath = 'self' | 'integrator';

type ImplementationSectionModel = {
	code: string;
	moduleId: string;
	title: string;
	responsibleId: number | null;
	responsible: ResponsibleModel | null;
	progress: ProgressModel;
	subsections: SubsectionModel[];
};

type ResponsibleModel = {
	id: number;
	name: string;
	avatar: string | null;
	position: string;
	status: string;
};

type ProgressModel = {
	completed: number;
	total: number;
	percent: number;
};

type SubsectionModel = {
	code: string;
	title: string;
	disabled: boolean;
	steps: StepModel[];
};

type StepModel = {
	code: string;
	title: string;
	status: StepStatus;
	disabled: boolean;
	action: StepActionModel | null;
};

type StepStatus = 'not_started' | 'done' | 'disabled';

type StepActionModel = ({
	type: 'slider' | 'open';
	url: string;
	code?: never;
} | {
	type: 'helpdesk' | 'featurePromoter';
	code: string;
	url?: never;
} | {
	type: 'mobileAuth' | 'desktopDownload';
	url?: never;
	code?: never;
});

type ResponsibleAssignmentRequest = {
	moduleId: string;
	sectionCode: string;
	responsibleId: number;
};

type AssignmentState = {
	responsibleId: number | null;
	responsibleStatus?: string | null;
	chatId: number | null;
	steps: Record<string, StepStatus>;
};

type ResponsibleRemovalRequest = {
	moduleId: string;
	sectionCode: string;
};

type AppLifecycle = {
	subscribe: () => void;
	destroy: () => void;
};

type StepUpdateStore = {
	page?: PageModel | null;
	applyStepUpdate: (update: StepUpdatePayload, moduleId: string, sectionCode: string) => boolean;
};

type StepUpdatePayload = {
	stepCode: string;
	status: StepStatus;
	sectionProgress: ProgressModel;
	overallProgress: number;
};

declare class ImplementationSectionApplication {
	constructor(container: HTMLElement, client: ImplementationSectionClient, createPull: (execute: (payload: unknown) => Promise<void>) => AppLifecycle, options?: BX.Intranet.ImplementationSectionAppOptions);
	destroy(): void;
}

declare class ImplementationSectionClient {
	private readonly actionRunner;
	constructor(actionRunner?: ActionRunner);
	fetchPageData(): Promise<PageModel>;
	selectSetupPath(setupPath: SetupPath): Promise<void>;
	joinChat(): Promise<{
		chatId: number;
	}>;
	assignResponsible(request: ResponsibleAssignmentRequest): Promise<AssignmentState>;
	removeResponsible(request: ResponsibleRemovalRequest): Promise<AssignmentState>;
	private runResponsibleAction;
	private runMutation;
}

export {};
