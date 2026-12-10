/**
 * @module tasks/checklist/completion
 */
jn.define('tasks/checklist/completion', (require, exports, module) => {
	const { Type } = require('type');
	const MAX_VISIBLE_GROUPS = 4;
	const MAX_VISIBLE_ROOT_ITEMS_PER_GROUP = 4;
	const MAX_VISIBLE_IMMEDIATE_CHILDREN_PER_ITEM = 4;

	const isChecklistNode = (value) => {
		return Type.isPlainObject(value) && Type.isPlainObject(value.fields);
	};

	const toNodeArray = (value) => {
		if (Type.isArray(value))
		{
			return value.filter(isChecklistNode);
		}

		if (!Type.isPlainObject(value))
		{
			return [];
		}

		return Object.values(value).filter(isChecklistNode);
	};

	const getNodeChildren = (node) => {
		if (!isChecklistNode(node))
		{
			return [];
		}

		return toNodeArray(node.descendants);
	};

	const extractChecklistGroups = (tree) => {
		if (!isChecklistNode(tree))
		{
			return [];
		}

		return getNodeChildren(tree);
	};

	const getNodeTitle = (node) => {
		const title = node.fields.title;

		return Type.isNil(title) ? '' : String(title);
	};

	const getNodeKey = (node, fallbackKey) => {
		const key = node.fields.id;

		return Type.isNil(key) ? fallbackKey : String(key);
	};

	const isNodeComplete = (node) => {
		const value = node.fields.isComplete;

		if (Type.isBoolean(value))
		{
			return value;
		}

		return Type.isString(value) && value.toUpperCase() === 'Y';
	};

	const getNodeSortIndex = (node) => {
		const value = node.fields.sortIndex;
		const sortIndex = Number(value);

		return Type.isNil(value) || !Number.isFinite(sortIndex) ? null : sortIndex;
	};

	const sortChecklistNodes = (nodes) => {
		const decoratedNodes = nodes.map((node, index) => ({
			index,
			node,
			sortIndex: getNodeSortIndex(node),
		}));

		if (!decoratedNodes.some(({ sortIndex }) => sortIndex !== null))
		{
			return nodes.slice();
		}

		return decoratedNodes
			.sort((left, right) => {
				if (left.sortIndex === null && right.sortIndex === null)
				{
					return left.index - right.index;
				}

				if (left.sortIndex === null)
				{
					return 1;
				}

				if (right.sortIndex === null)
				{
					return -1;
				}

				return left.sortIndex - right.sortIndex || left.index - right.index;
			})
			.map(({ node }) => node)
		;
	};

	const analyzeChecklistNode = (node, fallbackKey) => {
		if (!isChecklistNode(node))
		{
			return null;
		}

		const children = sortChecklistNodes(getNodeChildren(node))
			.map((child, index) => analyzeChecklistNode(child, `${fallbackKey}-${index}`))
			.filter(Boolean)
		;
		const isComplete = isNodeComplete(node);
		const totalCount = 1 + children.reduce((sum, child) => sum + child.totalCount, 0);
		const completedCount = (isComplete ? 1 : 0)
			+ children.reduce((sum, child) => sum + child.completedCount, 0)
		;

		return {
			key: getNodeKey(node, fallbackKey),
			title: getNodeTitle(node),
			isComplete,
			children,
			totalCount,
			completedCount,
			incompleteCount: totalCount - completedCount,
		};
	};

	const countIncompleteNodes = (analyses) => {
		return analyses.reduce((sum, analysis) => sum + analysis.incompleteCount, 0);
	};

	const projectChecklistItem = (analysis) => {
		const incompleteChildren = analysis.children.filter(({ incompleteCount }) => incompleteCount > 0);
		const visibleChildren = incompleteChildren.slice(0, MAX_VISIBLE_IMMEDIATE_CHILDREN_PER_ITEM);
		const hiddenImmediateChildren = incompleteChildren.slice(MAX_VISIBLE_IMMEDIATE_CHILDREN_PER_ITEM);
		const children = [];

		visibleChildren.forEach((child) => {
			children.push(Object.freeze({
				kind: 'item',
				key: child.key,
				title: child.title,
				isComplete: child.isComplete,
			}));

			const hiddenDescendantCount = child.incompleteCount - (child.isComplete ? 0 : 1);
			if (hiddenDescendantCount > 0)
			{
				children.push(Object.freeze({
					kind: 'more',
					key: `${child.key}-more`,
					count: hiddenDescendantCount,
				}));
			}
		});

		return Object.freeze({
			key: analysis.key,
			title: analysis.title,
			isComplete: analysis.isComplete,
			children: Object.freeze(children),
			hiddenImmediateChildrenIncompleteCount: countIncompleteNodes(hiddenImmediateChildren),
		});
	};

	const projectChecklistGroup = (group, groupIndex) => {
		const itemAnalyses = sortChecklistNodes(getNodeChildren(group))
			.map((item, itemIndex) => analyzeChecklistNode(item, `${groupIndex}-${itemIndex}`))
			.filter(Boolean)
		;
		const incompleteItemAnalyses = itemAnalyses.filter(({ incompleteCount }) => incompleteCount > 0);
		const visibleItemAnalyses = incompleteItemAnalyses.slice(0, MAX_VISIBLE_ROOT_ITEMS_PER_GROUP);
		const hiddenItemAnalyses = incompleteItemAnalyses.slice(MAX_VISIBLE_ROOT_ITEMS_PER_GROUP);
		const items = visibleItemAnalyses
			.map(projectChecklistItem)
		;

		if (items.length === 0)
		{
			return null;
		}

		return Object.freeze({
			key: getNodeKey(group, String(groupIndex)),
			title: getNodeTitle(group),
			completedCount: itemAnalyses.reduce((sum, item) => sum + item.completedCount, 0),
			totalCount: itemAnalyses.reduce((sum, item) => sum + item.totalCount, 0),
			items: Object.freeze(items),
			hiddenRootItemsIncompleteCount: countIncompleteNodes(hiddenItemAnalyses),
		});
	};

	/**
	 * @param {ChecklistTreeInput} checklistTree
	 * @return {ChecklistProjection}
	 */
	const projectChecklistTree = (checklistTree) => {
		const projectedGroups = sortChecklistNodes(extractChecklistGroups(checklistTree))
			.map(projectChecklistGroup)
			.filter(Boolean)
		;
		const visibleGroups = projectedGroups.slice(0, MAX_VISIBLE_GROUPS);
		const hiddenGroups = projectedGroups.slice(MAX_VISIBLE_GROUPS);
		const hiddenGroupsIncompleteCount = hiddenGroups.reduce((sum, group) => {
			return sum + group.totalCount - group.completedCount;
		}, 0);

		return Object.freeze({
			groups: Object.freeze(visibleGroups),
			hiddenGroupsIncompleteCount,
		});
	};

	module.exports = {
		projectChecklistTree,
	};
});
