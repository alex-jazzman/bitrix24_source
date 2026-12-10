import { Loc } from 'main.core';
import { Feature, FeatureCode } from 'bizprocdesigner.feature';

import { BLOCK_TYPES, PROPERTY_TYPES, TEMPLATE_DATA_TEMPLATE_SOURCE_TYPE } from '../../../shared/constants';
import { documentFieldsCache } from '../../../shared/utils/document-fields-cache';
import { getBlockUserTitle } from '../../../shared/utils/block-title';
import {
	type TemplateDataGeneralGroup,
	type TemplateDataNodeGroup,
	type TemplateDataTemplateGroup,
	type PortId,
	type TemplateDataItem,
	type Port,
} from '../../../shared/types';

import { SchemeItemType, SchemeViewGroupConfig, SchemeViewGroupKey } from '../ui/node-data-inspector/const';
import {
	DataTypeLabelMap,
	type InspectorViewFoundItemsItem,
	type InspectorViewItemBase,
	type InspectorViewItemData,
	type InspectorViewItemType,
} from '../../../entities/node-data-inspector';
import { type LastRunValue } from '../../../shared/stores/node-data-inspector-store';
import { type NodeFilterFoundItems } from '../../../shared/api';

import { formatLastValue } from './format-last-value';

type LastValuesMap = { [expression: string]: LastRunValue };
type FoundItemsMap = { [expression: string]: NodeFilterFoundItems };
type CheckedFiltersMap = { [expression: string]: true };

type NodeItem = {
	id: string,
	type: InspectorViewItemType,
	text: string,
	userText?: ?string,
	outputPortId?: ?PortId,
	activityName?: ?string,
	icon: string,
	items: Array<InspectorViewItemData | InspectorViewFoundItemsItem>,
	relatedPortsIds: Array<PortId>,
};

type RelatedPortsIds = Array<PortId> | Set<PortId>;

type GroupedNode = {
	id: PortId,
	items: Array<NodeItem>,
	text: string,
};

const SchemeTemplateSectionTitle = Object.freeze({
	CONSTANTS: Loc.getMessage('BIZPROCDESIGNER_SELECTOR_ITEM_CONSTANTS'),
	VARIABLES: Loc.getMessage('BIZPROCDESIGNER_SELECTOR_ITEM_VARIABLES'),
});

// Suffix of the paired collection result of a filter, mirroring
// `\Bitrix\Bizproc\Public\Activity\Mixins\NodeFilterResultProperties::FILTER_RESULT_ALL_SUFFIX`.
const FILTER_RESULT_ALL_SUFFIX = '_all';

const GroupPortLabels = {
	INCOMING: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_BLOCK_RULES_INPUT_TITLE'),
	OUTGOING: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_BLOCK_RULES_OUTPUT_TITLE'),
};

export function mapTemplateGroupsToView(
	items: {
		templateItems: Array<TemplateDataTemplateGroup>,
		incomingItems: Array<TemplateDataNodeGroup>,
		filterItems: Array<TemplateDataNodeGroup>,
		outgoingItems: Array<TemplateDataNodeGroup>
	},
	ports: Array<Port>,
	lastValues: ?LastValuesMap = null,
	block: ?Object = null,
	foundItems: ?FoundItemsMap = null,
	checkedFilters: CheckedFiltersMap = {},
): Array
{
	const templateSections = (Array.isArray(items?.templateItems) ? items.templateItems : [])
		.map((group) => createTemplateSection(group, lastValues))
		.filter(Boolean)
	;
	const incomingNodes = (Array.isArray(items?.incomingItems) ? items.incomingItems : [])
		.map((group) => createNodeItem(group, lastValues))
		.filter(Boolean)
	;
	const areUntitledPorts = ports.every((port) => !port.title);
	const filteredIncomingNodes = filterNodesByPorts(incomingNodes, ports);
	const groupedIncomingNodes = areUntitledPorts
		? filteredIncomingNodes
		: groupNodesByPort(filteredIncomingNodes, ports, GroupPortLabels.INCOMING);
	const filterGroups = Array.isArray(items?.filterItems) ? items.filterItems : [];
	const filterNodes = addUnsavedCheckedFilters(filterGroups, block, checkedFilters)
		.map((group) => createFilterNodeItem(group, lastValues, foundItems, checkedFilters))
		.filter(Boolean)
	;
	const outgoingNodes = (Array.isArray(items?.outgoingItems) ? items.outgoingItems : [])
		.map((group) => createNodeItem(group, lastValues, true))
		.filter(Boolean)
	;
	const filteredOutgoingNodes = filterNodesByPorts(outgoingNodes, ports);
	const groupOutgoingByPort = block ? block.type === BLOCK_TYPES.COMPLEX : !areUntitledPorts;
	const groupedOutgoingNodes = groupOutgoingByPort
		? groupNodesByPort(filteredOutgoingNodes, ports, GroupPortLabels.OUTGOING, true)
		: filteredOutgoingNodes;
	const groups = [
		createGroup(SchemeViewGroupConfig[SchemeViewGroupKey.GLOBAL], templateSections, SchemeViewGroupKey.GLOBAL),
		createGroup(
			SchemeViewGroupConfig[SchemeViewGroupKey.INBOUND],
			[...groupedIncomingNodes.values()],
			SchemeViewGroupKey.INBOUND,
		),
		createGroup(SchemeViewGroupConfig[SchemeViewGroupKey.FILTER], filterNodes, SchemeViewGroupKey.FILTER),
		createGroup(
			SchemeViewGroupConfig[SchemeViewGroupKey.OUTBOUND],
			[...groupedOutgoingNodes.values()],
			SchemeViewGroupKey.OUTBOUND,
		),
	];

	return groups.filter(Boolean);
}

function filterNodesByPorts(nodes: Array<NodeItem>, ports: Array<Port>): Array<NodeItem>
{
	const portIds = getPortIds(ports);
	if (portIds.size === 0)
	{
		return nodes.filter((node) => node.relatedPortsIds.length === 0);
	}

	return nodes
		.map((node) => ({
			...node,
			relatedPortsIds: node.relatedPortsIds.filter((relatedPortId) => portIds.has(relatedPortId)),
		}))
		.filter((node) => node.relatedPortsIds.length > 0)
	;
}

function groupNodesByPort(
	nodes: Array<NodeItem>,
	ports: Array<Port>,
	label: string,
	selectable: boolean = false,
): Map<PortId, GroupedNode>
{
	const groupedNodes = new Map();
	const portIds = getPortIds(ports);
	nodes.forEach((node) => {
		node.relatedPortsIds.forEach((relatedPortId) => {
			if (!portIds.has(relatedPortId))
			{
				return;
			}

			if (!groupedNodes.has(relatedPortId))
			{
				groupedNodes.set(relatedPortId, {
					id: relatedPortId,
					items: [],
				});
			}

			const group = groupedNodes.get(relatedPortId);
			group.items.push(node);
		});
	});
	ports.forEach((port) => {
		const groupedNode = groupedNodes.get(port.id);
		if (groupedNode)
		{
			groupedNode.text = `${label} ${port.title ?? port.id}`;
			if (selectable)
			{
				const selections = groupedNode.items.map((item) => item.outputSelection).filter(Boolean);
				groupedNode.outputSelection = {
					keys: selections.flatMap((selection) => selection.keys),
					state: selections.every((selection) => selection.state === 'all')
						? 'all' : (selections.every((selection) => selection.state === 'none') ? 'none' : 'partial'),
				};
			}
		}
	});

	return groupedNodes;
}

function getPortIds(ports: Array<Port>): Set<PortId>
{
	return new Set(ports.map((port) => port.id));
}

function normalizeRelatedPortIds(relatedPortsIds: ?RelatedPortsIds): Array<PortId>
{
	return relatedPortsIds ? [...relatedPortsIds] : [];
}

function createTemplateSection(group: TemplateDataTemplateGroup, lastValues: ?LastValuesMap): ?Object
{
	const title = getTemplateGroupTitle(group?.type);
	const items = mapTemplateItems(group?.items ?? [], lastValues);

	return createSection(title, items, group?.type);
}

function getTemplateGroupTitle(type: ?string): string
{
	if (type === TEMPLATE_DATA_TEMPLATE_SOURCE_TYPE.CONSTANT)
	{
		return SchemeTemplateSectionTitle.CONSTANTS;
	}

	if (type === TEMPLATE_DATA_TEMPLATE_SOURCE_TYPE.VARIABLE)
	{
		return SchemeTemplateSectionTitle.VARIABLES;
	}

	return '';
}

function createNodeItem(
	nodeGroup: TemplateDataNodeGroup,
	lastValues: ?LastValuesMap,
	selectable: boolean = false,
): NodeItem | null
{
	const item = buildNodeItem(nodeGroup, mapTemplateItems(nodeGroup?.items ?? [], lastValues, selectable));
	if (item && selectable && nodeGroup.outputSelection)
	{
		item.outputSelection = nodeGroup.outputSelection;
	}

	return item;
}

function createFilterNodeItem(
	nodeGroup: TemplateDataNodeGroup,
	lastValues: ?LastValuesMap,
	foundItems: ?FoundItemsMap,
	checkedFilters: CheckedFiltersMap,
): NodeItem | null
{
	return buildNodeItem(
		nodeGroup,
		mapFilterResultItems(nodeGroup?.items ?? [], lastValues, foundItems, checkedFilters),
	);
}

function buildNodeItem(
	nodeGroup: TemplateDataNodeGroup,
	dataItems: Array<InspectorViewItemData | InspectorViewFoundItemsItem>,
): NodeItem | null
{
	const nodeTitle = nodeGroup?.name ?? '';

	if (!nodeTitle || dataItems.length === 0)
	{
		return null;
	}

	return {
		id: nodeGroup?.nodeId ?? '',
		type: SchemeItemType.NODE,
		text: nodeTitle,
		userText: nodeGroup?.userName ?? null,
		outputPortId: nodeGroup?.outputPortId ?? null,
		activityName: nodeGroup?.activityName ?? null,
		icon: nodeGroup?.icon ?? '',
		items: dataItems,
		relatedPortsIds: normalizeRelatedPortIds(nodeGroup?.relatedPortsIds),
	};
}

function addUnsavedCheckedFilters(
	groups: Array<TemplateDataNodeGroup>,
	block: ?Object,
	checkedFilters: CheckedFiltersMap,
): Array<TemplateDataNodeGroup>
{
	if (!block)
	{
		return groups;
	}

	const prefix = `{=${block.id}:`;
	const knownExpressions = new Set(
		groups.flatMap((group) => group.items ?? []).map((item) => makeFilterResultExpression(item)),
	);
	const items = Object.keys(checkedFilters)
		.filter((expression) => expression.startsWith(prefix) && !knownExpressions.has(expression))
		.flatMap((expression) => {
			const collectionId = expression.slice(prefix.length, -1);
			const firstItemId = collectionId.slice(0, -FILTER_RESULT_ALL_SUFFIX.length);

			return [
				{ id: firstItemId, name: '', type: PROPERTY_TYPES.DOCUMENT, blockId: block.id },
				{
					id: collectionId,
					name: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_FILTER_CHECK_FOUND_ITEMS') ?? '',
					type: PROPERTY_TYPES.DOCUMENT,
					blockId: block.id,
				},
			];
		})
	;
	if (items.length === 0)
	{
		return groups;
	}

	const ownGroup = groups.find((group) => group.nodeId === block.id);
	if (ownGroup)
	{
		return groups.map((group) => (group === ownGroup ? { ...group, items: [...group.items, ...items] } : group));
	}

	return [...groups, {
		nodeId: block.id,
		name: block.node?.title ?? block.activity?.Properties?.Title ?? block.id,
		userName: getBlockUserTitle(block),
		icon: block.node?.icon ?? '',
		items,
	}];
}

/**
 * The filter group is the only one built this way: the pair of filter result properties of a node - the
 * first found document and the whole collection - collapses into a single found items node.
 *
 * Only while the last run values are available or the filter is being checked. Otherwise the node has
 * no list to walk and no values to show, and the pair it replaces would be gone from the panel with nothing
 * in its place: the two expressions of the filter result would stop being draggable at all.
 */
function mapFilterResultItems(
	items: Array<Object>,
	lastValues: ?LastValuesMap,
	foundItems: ?FoundItemsMap,
	checkedFilters: CheckedFiltersMap,
): Array<InspectorViewItemData | InspectorViewFoundItemsItem>
{
	const isLastRunAvailable = Feature.instance().isAvailable(FeatureCode.lastRunValues);
	const collectionIds = new Set(
		items
			.filter((item) => isFilterResultCollection(item))
			.filter((item) => isLastRunAvailable || checkedFilters[makeFilterResultExpression(item)])
			.map((item) => item.id),
	);

	return items.flatMap((item) => {
		const propertyId = item?.id ?? '';

		// the first position is shown inside the found items node of its collection
		if (collectionIds.has(`${propertyId}${FILTER_RESULT_ALL_SUFFIX}`))
		{
			return [];
		}

		if (collectionIds.has(propertyId))
		{
			return [createFoundItemsItem(item, findFirstItemProperty(items, propertyId), foundItems)];
		}

		return mapTemplateItems([item], lastValues);
	});
}

function isFilterResultCollection(item: Object): boolean
{
	const propertyId = item?.id ?? '';

	return item?.type === PROPERTY_TYPES.DOCUMENT && propertyId.endsWith(FILTER_RESULT_ALL_SUFFIX);
}

function findFirstItemProperty(items: Array<Object>, collectionPropertyId: string): ?Object
{
	const firstItemPropertyId = collectionPropertyId.slice(0, -FILTER_RESULT_ALL_SUFFIX.length);

	return items.find((item) => item?.id === firstItemPropertyId) ?? null;
}

function createFoundItemsItem(
	collectionProperty: Object,
	firstItemProperty: ?Object,
	foundItems: ?FoundItemsMap,
): InspectorViewFoundItemsItem
{
	const collectionExpression = makeFilterResultExpression(collectionProperty);
	const checkedDocumentType = foundItems?.[collectionExpression]?.documentType;
	const documentType = checkedDocumentType
		?? collectionProperty?.documentType
		?? firstItemProperty?.documentType;
	const fields = documentFieldsCache.get(documentType) ?? [];
	const firstItemExpressionPrefix = makeFilterResultExpression(firstItemProperty);

	return {
		id: collectionProperty?.id ?? '',
		type: SchemeItemType.FOUND_ITEMS,
		// the caption of the selected item is not part of the text: it keys the render of the subtree
		text: collectionProperty?.name ?? firstItemProperty?.name ?? '',
		// collapsible before the list arrives, otherwise the chevron appears and goes as it loads
		hasChildren: true,
		collectionExpression,
		firstItemExpressionPrefix,
		// the schema cache is addressed by document type, so the node carries it: that is how the
		// panel tells a refused schema from a document without fields
		documentType,
		fields,
		// the leaves come from the schema cache, not from the provider snapshot: the snapshot is
		// rebuilt on a node switch only, so a schema that arrived later would leave the node empty
		items: mapTemplateItems(makeFieldItems(fields, firstItemExpressionPrefix), null),
	};
}

function makeFieldItems(fields: Array<Object>, expressionPrefix: string): Array<Object>
{
	if (expressionPrefix === '')
	{
		return [];
	}

	return fields.map((field) => ({
		id: field.fieldKey,
		name: field.name,
		computeValue: `${expressionPrefix.slice(0, -1)}.${field.fieldKey}}`,
		type: field.type,
	}));
}

function makeFilterResultExpression(property: ?Object): string
{
	const blockId = property?.blockId ?? '';
	const propertyId = property?.id ?? '';

	return blockId && propertyId ? `{=${blockId}:${propertyId}}` : '';
}

function createGroup(
	groupConfig: { title: string, color: string, icon: string },
	items: Array<InspectorViewItemBase>,
	id: string,
): InspectorViewItemBase | null
{
	if (!Array.isArray(items) || items.length === 0)
	{
		return null;
	}

	return {
		id,
		type: SchemeItemType.GROUP,
		icon: groupConfig.icon,
		color: groupConfig.color,
		text: groupConfig.title,
		items,
	};
}

function createSection(
	title: string,
	items: Array<InspectorViewItemBase>,
	id: string,
): ?InspectorViewItemBase
{
	if (!title || !Array.isArray(items) || items.length === 0)
	{
		return null;
	}

	return {
		id,
		type: SchemeItemType.SECTION,
		text: title,
		items,
	};
}

function mapTemplateItems(
	items: TemplateDataGeneralGroup | Array<TemplateDataItem>,
	lastValues: ?LastValuesMap,
	selectable: boolean = false,
): Array<InspectorViewItemData>
{
	return (Array.isArray(items) ? items : [])
		.map((item) => {
			if (item.items)
			{
				return {
					...item,
					text: item.name,
					items: mapTemplateItems(item.items, lastValues),
					...getItemOutputSelection(item, selectable),
				};
			}

			const dataItem = createDataItem(item, lastValues);

			return dataItem ? { ...dataItem, ...getItemOutputSelection(item, selectable) } : null;
		})
		.filter(Boolean)
	;
}

function getItemOutputSelection(item: TemplateDataItem, selectable: boolean): Object
{
	return selectable && item.outputKey
		? { outputSelection: { keys: [item.outputKey], state: item.selected === false ? 'none' : 'all' } }
		: {};
}

function createDataItem(item: TemplateDataItem, lastValues: ?LastValuesMap): ?InspectorViewItemData
{
	const title = item?.name ?? '';

	if (!title)
	{
		return null;
	}

	const expression = item?.computeValue ?? '';
	const lastValue = formatLastValue(lastValues?.[expression]);

	return {
		type: SchemeItemType.DATA,
		text: title,
		dataType: DataTypeLabelMap[item?.type] ?? item?.type ?? '',
		value: expression,
		exampleValue: lastValue.text,
		exampleValueItems: lastValue.items,
		exampleValueMoreCount: lastValue.moreCount,
	};
}
