import { Extension, Type } from 'main.core';

import { type PageModel, type StepStatus } from '../../../model/implementation-section/types';
import { type PageDto } from './types';

const stepStatuses = new Set<StepStatus>(['not_started', 'done', 'disabled']);

const normalizeNumber = (value: unknown): number => {
	return Type.isNumber(value) ? value : 0;
};

const normalizeProgress = (progress: unknown): PageModel['overallProgress'] => {
	const value = Type.isPlainObject(progress) ? progress : {};

	return {
		completed: normalizeNumber(value.completed),
		total: normalizeNumber(value.total),
		percent: normalizeNumber(value.percent),
	};
};

export const mapPageDtoToModel = (page: PageDto): PageModel => {
	const settings = Extension.getSettings('intranet.implementation-section');
	const currentUser = settings.get('currentUser', {});

	return {
		header: {
			setupPath: page.header?.setupPath === 'self' || page.header?.setupPath === 'integrator'
				? page.header.setupPath
				: null,
			chatId: normalizeNumber(page.header?.chatId) || null,
			integrator: Type.isNumber(page.header?.integrator?.id) && page.header.integrator.id > 0
				? {
					id: page.header.integrator.id,
					name: Type.isString(page.header.integrator.name) ? page.header.integrator.name.trim() : '',
					logo: Type.isString(page.header.integrator?.logo) ? page.header.integrator.logo : null,
				}
				: null,
			onboarding: page.header?.onboarding === true,
			progress: normalizeNumber(page.header?.progress),
		},
		sections: Type.isArray(page.sections) ? page.sections.map((section) => ({
			code: Type.isString(section?.code) ? section.code : '',
			moduleId: Type.isString(section?.moduleId) ? section.moduleId : '',
			title: Type.isString(section?.title) ? section.title : '',
			responsibleId: normalizeNumber(section?.responsibleId) || null,
			responsible: section?.responsible && section.responsible.id === section.responsibleId ? {
				id: section.responsible.id,
				name: Type.isString(section.responsible.name) ? section.responsible.name : '',
				avatar: Type.isString(section.responsible.avatar) ? section.responsible.avatar : null,
				position: Type.isString(section.responsible.position) ? section.responsible.position : '',
				status: Type.isString(section.responsible.status) ? section.responsible.status : 'user',
			} : null,
			progress: normalizeProgress(section?.progress),
			subsections: Type.isArray(section?.subsections) ? section.subsections.map((subsection) => ({
				code: Type.isString(subsection?.code) ? subsection.code : '',
				title: Type.isString(subsection?.title) ? subsection.title : '',
				disabled: subsection?.disabled === true,
				steps: Type.isArray(subsection?.steps) ? subsection.steps.map((step) => ({
					code: Type.isString(step?.code) ? step.code : '',
					title: Type.isString(step?.title) ? step.title : '',
					status: stepStatuses.has(step?.status) ? step.status : 'not_started',
					disabled: step?.disabled === true,
					action: Type.isPlainObject(step?.action) ? step.action : null,
				})) : [],
			})) : [],
		})) : [],
		overallProgress: normalizeProgress(page.overallProgress),
		permissions: {
			canManage: settings.get('isCurrentUserAdmin', false) === true,
		},
		currentUser: {
			id: normalizeNumber(currentUser?.id),
			name: Type.isString(currentUser?.name) ? currentUser.name : '',
		},
	};
};
