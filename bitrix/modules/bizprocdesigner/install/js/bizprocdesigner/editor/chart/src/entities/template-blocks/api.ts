import { post } from '../../shared/api';

export const templateBlocksApi = {
	prepareCollapse: (data, options = {}) => post('TemplateBlock.prepareCollapse', data, options),
	prepareExpand: (data, options = {}) => post('TemplateBlock.prepareExpand', data, options),
	extractInputDefault: (data, options = {}) => post('TemplateBlock.extractInputDefault', data, options),
};
