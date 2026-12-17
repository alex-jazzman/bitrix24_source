import { defineStore } from 'ui.vue3.pinia';

import {
	type AssignmentState,
	type ImplementationSectionModel,
	type ImplementationSectionStoreState,
	type PageModel,
	type ResponsibleModel,
	type StepUpdatePayload,
} from './types';
import { calculateProgress, sumProgress } from './progress';

export const useImplementationSectionStore = defineStore('intranetImplementationSectionPage', {
	state: (): ImplementationSectionStoreState => ({
		page: null,
		isLoading: false,
		errorCode: null,
	}),
	getters: {
		sections: (state): ImplementationSectionModel[] => state.page?.sections ?? [],
		canManage: (state): boolean => state.page?.permissions.canManage ?? false,
		currentUserId: (state): number => state.page?.currentUser.id ?? 0,
	},
	actions: {
		setLoading(isLoading: boolean): void
		{
			this.isLoading = isLoading;
		},
		setError(errorCode: string | null): void
		{
			this.errorCode = errorCode;
		},
		replacePage(page: PageModel): void
		{
			this.page = page;
			this.errorCode = null;
		},
		applyStepUpdate(update: StepUpdatePayload, moduleId: string, sectionCode: string): boolean
		{
			const section = this.page?.sections.find((currentSection) => (
				currentSection.moduleId === moduleId && currentSection.code === sectionCode
			));
			if (!section || !this.page)
			{
				return false;
			}
			const stepExists = section.subsections.some((subsection) => (
				subsection.steps.some((step) => step.code === update.stepCode)
			));
			if (!stepExists)
			{
				return false;
			}

			section.subsections = section.subsections.map((subsection) => ({
				...subsection,
				steps: subsection.steps.map((step) => (
					step.code === update.stepCode ? { ...step, status: update.status } : step
				)),
			}));
			section.progress = update.sectionProgress;
			this.page.header.progress = update.overallProgress;
			this.page.overallProgress = update.sectionProgress;

			return true;
		},
		applyAssignment(
			assignment: AssignmentState,
			moduleId: string,
			sectionCode: string,
			responsible: ResponsibleModel | null = null,
		): boolean
		{
			const section = this.page?.sections.find((currentSection) => (
				currentSection.moduleId === moduleId && currentSection.code === sectionCode
			));
			if (!section || !this.page)
			{
				return false;
			}

			section.responsibleId = assignment.responsibleId;
			section.responsible = responsible;
			for (const subsection of section.subsections)
			{
				for (const step of subsection.steps)
				{
					if (Object.prototype.hasOwnProperty.call(assignment.steps, step.code))
					{
						const status = assignment.steps[step.code];
						if (step.status !== 'done' || status !== 'not_started')
						{
							step.status = status;
						}
					}
				}
			}
			section.progress = calculateProgress(section.subsections);
			const overallProgress = sumProgress(this.page.sections.map((currentSection) => currentSection.progress));
			this.page.header.chatId = assignment.chatId;
			this.page.header.progress = overallProgress.percent;
			this.page.overallProgress = overallProgress;

			return true;
		},
		clear(): void
		{
			this.page = null;
			this.errorCode = null;
			this.isLoading = false;
		},
	},
});
