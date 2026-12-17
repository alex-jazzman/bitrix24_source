import { useImplementationSectionStore } from '../../model/implementation-section/implementation-section-store';
import { type AssignmentState, type ResponsibleModel } from '../../model/implementation-section/types';
import { LoadPage } from '../load-page/load-page';

type ResponsibleMutation = () => Promise<AssignmentState>;

async function updateResponsible(
	moduleId: string,
	sectionCode: string,
	responsibleId: number | null,
	responsible: ResponsibleModel | null,
	lifecycle: LoadPage,
	mutation: ResponsibleMutation,
): Promise<void>
{
	await lifecycle.runMutation(mutation, (assignment) => {
		const expectedId = responsibleId;
		if (assignment.responsibleId !== expectedId || (expectedId !== null && responsible?.id !== expectedId))
		{
			return false;
		}

		const updatedResponsible = responsible && assignment.responsibleStatus
			? { ...responsible, status: assignment.responsibleStatus }
			: responsible
		;

		return lifecycle.store.applyAssignment(assignment, moduleId, sectionCode, updatedResponsible);
	}, (assignment) => {
		const section = lifecycle.store.sections.find((item) => item.moduleId === moduleId && item.code === sectionCode);

		return section !== undefined && section.subsections.every((subsection) => subsection.steps.every((step) => (
			step.status === 'not_started' || assignment.steps[step.code] === step.status
		)));
	});
}

export class AssignResponsible
{
	static async execute(
		moduleId: string,
		sectionCode: string,
		responsibleId: number,
		responsible: ResponsibleModel | null = null,
		lifecycle: LoadPage = new LoadPage(useImplementationSectionStore()),
	): Promise<void>
	{
		await updateResponsible(moduleId, sectionCode, responsibleId, responsible, lifecycle, () => (
			lifecycle.client.assignResponsible({
				moduleId,
				sectionCode,
				responsibleId,
			})
		));
	}
}

export class RemoveResponsible
{
	static async execute(
		moduleId: string,
		sectionCode: string,
		lifecycle: LoadPage = new LoadPage(useImplementationSectionStore()),
	): Promise<void>
	{
		await updateResponsible(moduleId, sectionCode, null, null, lifecycle, () => (
			lifecycle.client.removeResponsible({ moduleId, sectionCode })
		));
	}
}
