import { Type } from 'main.core';
import { EventEmitter } from 'main.core.events';

import { diagramStore } from '../../entities/blocks/stores/diagram.js';
import { getActivitySourceTitle } from '../../entities/node-settings/utils/activity-source-title';
import {
	COMPUTE_VALUE_PREFIXES,
	PROPERTY_TYPES,
	TEMPLATE_DATA_TEMPLATE_SOURCE_TYPE,
	TEMPLATE_DEFAULT_DATA_TYPE,
	BLOCK_TYPES,
} from '../constants';
import { getBlockUserTitle } from './block-title';
import { flattenActivityChildren } from './activity-tree';
import { documentFieldsCache, getDocumentTypeKey } from './document-fields-cache';
import { buildOutgoingCatalog, getCanonicalOutputs, getSuggestedOutputs, groupOutputEntries } from './output-catalog.ts';
import { createOutputSelectionPredicate, getOutputGroupState } from './output-visibility.ts';

import {
	type ActivityData,
	type OutputEntry,
	type Block,
	type DiagramStore,
	type DiagramTemplateGeneralData,
	type PortId,
	type TemplateDataNodeGroup,
	type TemplateDataTemplateGroup,
} from '../types';

export type TemplateDataSnapshot = {
	templateItems: Array<TemplateDataTemplateGroup>,
	incomingItems: Array<TemplateDataNodeGroup>,
	filterItems: Array<TemplateDataNodeGroup>,
	outgoingItems: Array<TemplateDataNodeGroup> | null,
};

// The property a node saves its filter results under, mirroring
// `\Bitrix\Bizproc\Public\Activity\Mixins\NodeFilterResultProperties::FILTER_RETURN_PROPERTIES_MAP`.
export const FILTER_RETURN_PROPERTIES_MAP = 'FilterReturnPropertiesMap';

type DocumentTypeItem = {
	type: string,
	documentType?: string | Array<string>,
	items?: Array<DocumentTypeItem>,
};

export class TemplateDataProvider extends EventEmitter
{
	static instance: TemplateDataProvider;

	#store: DiagramStore;

	constructor(store: DiagramStore)
	{
		super();
		this.#store = store;

		this.setEventNamespace('BizprocDesigner.Editor.Chart.TemplateDataProvider');
	}

	async prepare(
		block: Block,
		activityData: ?ActivityData = null,
		isCurrent: () => boolean = () => true,
	): Promise<?TemplateDataSnapshot>
	{
		const draft = this.#buildSnapshot(block, activityData);
		const documentTypes = this.#collectUniqueDocumentTypes(draft);
		const missingDocumentTypes = [...documentTypes.values()].filter(
			(documentType) => !documentFieldsCache.has(documentType),
		);
		if (missingDocumentTypes.length === 0)
		{
			return draft;
		}

		await Promise.all(
			missingDocumentTypes.map(
				(documentType) => documentFieldsCache.fetchFields(documentType),
			),
		);
		if (!isCurrent())
		{
			return null;
		}

		return this.#buildSnapshot(block, activityData);
	}

	getTemplateItems(): Array<TemplateDataTemplateGroup>
	{
		const rawTemplateItems = [
			{
				type: TEMPLATE_DATA_TEMPLATE_SOURCE_TYPE.CONSTANT,
				object: this.#store.template.CONSTANTS ?? {},
			},
			{
				type: TEMPLATE_DATA_TEMPLATE_SOURCE_TYPE.VARIABLE,
				object: this.#store.template.VARIABLES ?? {},
			},
		].filter((o) => Object.keys(o.object).length > 0);

		return rawTemplateItems.map(
			(item) => this.#makeTemplateItemGroup(item.type, item.object),
		);
	}

	getSuggestedOutputs(context): Array<OutputEntry>
	{
		return getSuggestedOutputs(context);
	}

	getIncomingProperties(block: Block, targetPortId?: PortId): Array<TemplateDataNodeGroup>
	{
		return this.#store.getAllBlockAncestors(block, targetPortId).flatMap((ancestor) => {
			const entries = ancestor.block.ports === undefined
				? this.#getLegacyIncomingOutputs(ancestor)
				: this.getSuggestedOutputs({ ancestors: [ancestor], localBlocks: [] });

			return this.#createCatalogGroups(ancestor.block, entries, false).map((group) => {
				if (ancestor.block.type !== BLOCK_TYPES.COMPLEX || !group.activityName)
				{
					return group;
				}

				return {
					nodeId: ancestor.block.id,
					name: ancestor.block.node.title,
					userName: getBlockUserTitle(ancestor.block),
					icon: ancestor.block.node.icon,
					outputPortId: group.outputPortId,
					activityName: group.activityName,
					relatedPortsIds: group.relatedPortsIds,
					items: [group],
				};
			});
		});
	}

	#getLegacyIncomingOutputs({ block, connections }): Array<OutputEntry>
	{
		if (block.type !== BLOCK_TYPES.COMPLEX)
		{
			return this.getSuggestedOutputs({ ancestors: [{ block, connections }], localBlocks: [] });
		}

		const entries = getCanonicalOutputs(buildOutgoingCatalog(block));
		const hasOutputConnections = entries.some((entry) => entry.relatedPortsIds.some((id) => connections[id]));

		return entries.filter((entry) => entry.selected).flatMap((entry) => {
			const relatedPortsIds = [...new Set(
				entry.key.kind === 'activity' && entry.key.ownerId === null && !hasOutputConnections
					? Object.values(connections).flat()
					: entry.relatedPortsIds.flatMap((id) => connections[id] ?? []),
			)];

			return hasOutputConnections && relatedPortsIds.length === 0 ? [] : [{ ...entry, relatedPortsIds }];
		});
	}

	getOutgoingProperties(block: Block, options = {}): Array<TemplateDataNodeGroup> | null
	{
		const source = { ...block, activity: options.activityData ?? block.activity };
		const entries = getCanonicalOutputs(buildOutgoingCatalog(source)).filter((entry) => (
			source.ports !== undefined || source.type !== BLOCK_TYPES.COMPLEX
			|| entry.key.kind !== 'activity' || entry.key.ownerId !== null
		));
		const groups = this.#createCatalogGroups(source, entries, true);

		return groups.length > 0 ? groups : null;
	}

	#createCatalogGroups(block: Block, entries: Array<OutputEntry>, selectable: boolean): Array<TemplateDataNodeGroup>
	{
		// The input of an opened template block is a pseudo-block without a node of the canvas.
		const blockTitle = block.node?.title ?? block.activity?.Properties?.Title ?? block.id;
		const outputVisibility = block.node?.outputVisibility;
		const isSelected = selectable ? createOutputSelectionPredicate(outputVisibility) : null;

		const catalogGroups = groupOutputEntries(block, entries);
		if (block.type === BLOCK_TYPES.COMPLEX)
		{
			const children = block.activity?.Children ?? [];
			const firstLevel = new Set(children.map((child) => child.Name));
			const childOrder = [...new Set([
				...Object.keys(block.activity?.Properties?.OutputNames ?? {}).map((name) => name.split(':')[0]),
				...firstLevel,
				...flattenActivityChildren(block.activity).filter((child) => !firstLevel.has(child.Name))
					.map((child) => child.Name),
			])];
			const orderById = new Map(childOrder.map((id, index) => [id, index]));
			const isChildGroup = (group) => orderById.has(group.block.id)
				&& group.entries.every((entry) => entry.key.kind === 'activity');
			const childGroups = catalogGroups.filter((group) => isChildGroup(group)).sort((left, right) => (
				orderById.get(left.block.id) - orderById.get(right.block.id)
			));
			let childIndex = 0;
			catalogGroups.forEach((group, index) => {
				if (isChildGroup(group))
				{
					catalogGroups[index] = childGroups[childIndex];
					childIndex += 1;
				}
			});
		}

		return catalogGroups.flatMap((catalogGroup) => {
			const { block: source, entries: groupEntries, outputPortId } = catalogGroup;
			const group = this.#createTemplateDataNodeGroup(block, source.activity, source.id);
			if (!group)
			{
				return [];
			}

			const keys = selectable ? groupEntries.map((entry) => entry.key) : [];
			const entriesByPropertyId = new Map();
			if (selectable)
			{
				groupEntries.forEach((entry) => {
					if (!entriesByPropertyId.has(entry.property.Id))
					{
						entriesByPropertyId.set(entry.property.Id, entry);
					}
				});
			}

			return [{
				...group,
				name: source.id === block.id ? blockTitle : (getActivitySourceTitle(source.activity) || blockTitle),
				userName: source.id === block.id ? getBlockUserTitle(block) : null,
				activityName: source.id === block.id ? null : source.id,
				outputPortId,
				icon: selectable ? '' : (block.node?.icon ?? ''),
				relatedPortsIds: [...new Set(groupEntries.flatMap((entry) => entry.relatedPortsIds))],
				...(selectable ? {
					outputSelection: { keys, state: getOutputGroupState(outputVisibility, keys, isSelected) },
				} : {}),
				items: selectable ? group.items.map((item) => {
					const entry = entriesByPropertyId.get(item.id);

					return entry ? { ...item, outputKey: entry.key, selected: entry.selected } : item;
				}) : group.items,
			}];
		});
	}

	/**
	 * Fields produced by the filter construction of the node. Keyed neither by the block type nor by the
	 * panel marker, but by the filter results the node really carries: `FilterReturnPropertiesMap` is the
	 * property the server expands into `ReturnProperties` ({@see \CBPRuntime::getActivityReturnProperties()}),
	 * so its keys - `<filterId>` and `<filterId>_all` - name exactly the entries the filter block produced.
	 * A node whose filter is not set up has no such property at all: the save removes it. Everything else in
	 * the package is the own output of the node and belongs to the outgoing group, not here.
	 */
	getNodeFilterProperties(block: Block): Array<TemplateDataNodeGroup>
	{
		const filterPropertyIds = this.#getFilterResultPropertyIds(block.activity);
		if (filterPropertyIds.size === 0)
		{
			return [];
		}

		const returnProperties = block.activity?.ReturnProperties;
		if (!Array.isArray(returnProperties))
		{
			return [];
		}

		const templateDataNodeGroup = this.#createTemplateDataNodeGroup(block, {
			...block.activity,
			ReturnProperties: returnProperties.filter((property) => filterPropertyIds.has(property?.Id)),
		});
		if (!templateDataNodeGroup)
		{
			return [];
		}

		return [templateDataNodeGroup];
	}

	#getFilterResultPropertyIds(activity: ?ActivityData): Set<string>
	{
		const propertiesMap = activity?.Properties?.[FILTER_RETURN_PROPERTIES_MAP];

		return Type.isPlainObject(propertiesMap) ? new Set(Object.keys(propertiesMap)) : new Set();
	}

	#createTemplateDataNodeGroup(
		block: Block,
		activity,
		expressionSourceId: string = block.id,
	): TemplateDataNodeGroup | null
	{
		const properties = activity?.ReturnProperties ?? [];

		if (!Array.isArray(properties) || properties.length === 0)
		{
			return null;
		}

		const orderedProperties = [
			...properties.filter((property) => property?.Type !== PROPERTY_TYPES.DOCUMENT),
			...properties.filter((property) => property?.Type === PROPERTY_TYPES.DOCUMENT),
		];
		const items = orderedProperties
			.map((property) => {
				const propertyId = property?.Id ?? '';
				const propertyName = property?.Name ?? propertyId;

				if (!propertyName)
				{
					return null;
				}

				const resolvedPropertyId = propertyId || propertyName;

				if (property?.Type === PROPERTY_TYPES.DOCUMENT)
				{
					return this.#processDocumentProperty(
						block,
						expressionSourceId,
						property,
						resolvedPropertyId,
						propertyName,
					);
				}

				return {
					id: resolvedPropertyId,
					name: propertyName,
					computeValue: this.#makeComputeValue(expressionSourceId, resolvedPropertyId),
					type: property?.Type ?? TEMPLATE_DEFAULT_DATA_TYPE,
				};
			})
			.filter(Boolean);
		if (items.length === 0)
		{
			return null;
		}

		return {
			nodeId: block.id,
			name: block.node?.title ?? activity.Properties?.Title ?? block.id,
			userName: getBlockUserTitle(block),
			icon: block.node?.icon ?? '',
			items,
		};
	}

	#processDocumentProperty(
		block: Block,
		expressionSourceId: string,
		property: Object,
		resolvedPropertyId: string,
		propertyName: string,
	): Object
	{
		const cachedFields = documentFieldsCache.get(property.Default);

		return {
			id: resolvedPropertyId,
			name: propertyName,
			type: PROPERTY_TYPES.DOCUMENT,
			documentType: property.Default,
			blockId: block.id,
			items: cachedFields
				? cachedFields.map((field) => ({
					id: field.fieldKey,
					name: field.name,
					computeValue: this.#makeComputeValue(
						expressionSourceId,
						`${resolvedPropertyId}.${field.fieldKey}`,
					),
					type: field.type,
				}))
				: [],
		};
	}

	#buildSnapshot(block: Block, activityData: ?ActivityData): TemplateDataSnapshot
	{
		return {
			templateItems: this.getTemplateItems(),
			incomingItems: this.getIncomingProperties(block),
			filterItems: this.getNodeFilterProperties(block),
			outgoingItems: this.getOutgoingProperties(block, { activityData }),
		};
	}

	#collectUniqueDocumentTypes(snapshot: TemplateDataSnapshot): Map<string, string | Array<string>>
	{
		const documentTypes = new Map();
		const nodeGroups = [
			...(snapshot.incomingItems ?? []),
			...(snapshot.filterItems ?? []),
			...(snapshot.outgoingItems ?? []),
		];

		const collectDocumentTypes = (items: Array<DocumentTypeItem>): void => {
			items.forEach((item) => {
				if (item.type === PROPERTY_TYPES.DOCUMENT)
				{
					const documentType = item.documentType;
					const key = getDocumentTypeKey(documentType);
					if (!documentTypes.has(key))
					{
						documentTypes.set(key, documentType);
					}
				}

				if (Array.isArray(item.items))
				{
					collectDocumentTypes(item.items);
				}
			});
		};

		nodeGroups.forEach((group) => {
			collectDocumentTypes(group.items);
		});

		return documentTypes;
	}

	#makeTemplateItemGroup(
		type: $Values<TEMPLATE_DATA_TEMPLATE_SOURCE_TYPE>,
		dataObject: DiagramTemplateGeneralData,
	): TemplateDataTemplateGroup
	{
		const items = Object.entries(dataObject).map(([propertyId, propertyData]) => ({
			id: propertyId,
			name: propertyData.Name,
			computeValue: this.#makeComputeValue(type, propertyId),
			type: propertyData.Type ?? '',
		}));

		return {
			type,
			items,
		};
	}

	#makeComputeValue(source: $Values<TEMPLATE_DATA_TEMPLATE_SOURCE_TYPE> | string, propertyId: string): string
	{
		const buildComputeValueWithPrefix = (prefix: string) => `{=${prefix}:${propertyId}}`;
		if (source === TEMPLATE_DATA_TEMPLATE_SOURCE_TYPE.CONSTANT)
		{
			return buildComputeValueWithPrefix(COMPUTE_VALUE_PREFIXES.CONSTANT);
		}

		if (source === TEMPLATE_DATA_TEMPLATE_SOURCE_TYPE.VARIABLE)
		{
			return buildComputeValueWithPrefix(COMPUTE_VALUE_PREFIXES.VARIABLE);
		}

		return buildComputeValueWithPrefix(source);
	}
}

export function getTemplateDataProvider(): TemplateDataProvider
{
	if (!TemplateDataProvider.instance)
	{
		TemplateDataProvider.instance = new TemplateDataProvider(
			diagramStore(),
		);
	}

	return TemplateDataProvider.instance;
}
