import { Endpoint } from 'tasks.v2.const';

export const TemplateCopyTransport = Object.freeze({
	endpoint: Endpoint.TemplateCheckListCopy,
	targetParam: 'template',
	sourceParam: 'sourceTemplate',
	optionalFields: Object.freeze([]),
});
