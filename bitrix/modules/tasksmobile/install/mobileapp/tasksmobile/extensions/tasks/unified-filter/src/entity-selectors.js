/**
 * @module tasks/unified-filter/src/entity-selectors
 */
jn.define('tasks/unified-filter/src/entity-selectors', (require, exports, module) => {
	/**
	 * Pickers of the entities the task filter names (CONTRACT-DTO-01), paired with the server map
	 * (TasksMobile\Filter\FieldDescriptorNormalizer::getEntityMap). The drawer knows no task
	 * entities, so the vocabulary is declared here - once for every list of the module.
	 * @type {EntitySelectorMap}
	 */
	const ENTITY_SELECTORS = {
		user: 'user',
		project: 'project',
		'task-tag': 'task_tag',
		'task-flow': 'task_flow',
	};

	module.exports = { ENTITY_SELECTORS };
});
