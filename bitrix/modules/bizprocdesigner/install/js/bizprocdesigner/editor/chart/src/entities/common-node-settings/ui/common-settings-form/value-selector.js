import { Type, Loc, Runtime } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Dialog, type Item, type ItemOptions, type TabOptions, type EntityOptions } from 'ui.entity-selector';

import { DOCUMENT_FIELDS_ENTITY_ID, EVALUATION_STAGE } from '../../../../shared/constants';
import { type SourceContext, type ActivityProperty, type Block, type PortId } from '../../../../shared/types';
import { getSuggestedOutputs, groupOutputEntries } from '../../../../shared/utils/output-catalog.ts';
import { diagramStore } from '../../../blocks/stores/diagram';
import { EVENT_NAMES } from '../../../node-settings/constants';
import { getActivitySourceTitle } from '../../../node-settings/utils/activity-source-title';
import {
	buildProcessDataGroups,
	loadProcessDataCatalog,
	processDataMechanics,
	type ProcessDataSelectorEntry,
	type ProcessDataSelectorGroup,
} from '../../../process-data/groups';

/**
 * How results of connected nodes are offered.
 *
 * `selectableDocuments` also narrows the offer to the documents the field can actually be pointed at:
 * see the rule in `#isDocumentOffered`.
 */
type DocumentSourceOptions = {
	/**
	 * The value being picked is a document itself, not a field of one, so a document is offered as a
	 * value instead of a node to drill into: an item with children is expanded by a click of the
	 * dialog, never selected.
	 *
	 * A result of a connected node that is not a document is left out of the offer entirely: it names
	 * no document, and a projection of many values would reach the runtime as an array that the
	 * document id is then read out of element by element.
	 */
	selectableDocuments?: boolean,
	/** The document type the node of the field is fixed to, when it has one. */
	fixedDocumentType?: Array<string> | null,
};

type ShowOptions = DocumentSourceOptions & {
	showOnlyRealProperties?: boolean,
	/**
	 * Answer the caller with `null` when the dialog is closed without a pick, instead of leaving the
	 * promise of `show()` unsettled for good.
	 *
	 * Opt-in: a caller of the old contract writes whatever it is answered straight into its field,
	 * so an answer where there used to be none would put `null` into it.
	 */
	resolveOnClose?: boolean,
};

export class ValueSelector
{
	store: diagramStore;
	currentBlock: ?Block = null;
	currentPortId: PortId | null = null;
	connectedBlocks: Array<Block> | null = null;
	sourceContext: SourceContext | null = null;
	selectedItem: Item | null = null;
	evaluationStage: string = EVALUATION_STAGE.BEFORE_WORKFLOW_START;
	// The dialog standing on the screen right now, for close() to take it off from the outside.
	dialog: Dialog | null = null;
	isClosed: boolean = false;

	/**
	 * `evaluationStage` is the construction the field belongs to: a caller opening the selector for a
	 * field of an action or of a filter says so, everyone else keeps the default — see the rule in
	 * shared/constants.
	 */
	constructor(
		store: diagramStore,
		currentBlock: ?Block = null,
		currentPortId: PortId | null = null,
		connectedBlocks: Array<Block> | null = null,
		evaluationStage: string = EVALUATION_STAGE.BEFORE_WORKFLOW_START,
		sourceContext: SourceContext | null = null,
	)
	{
		this.store = store;
		this.currentBlock = currentBlock;
		this.currentPortId = currentPortId;
		this.connectedBlocks = connectedBlocks;
		this.sourceContext = sourceContext;
		this.evaluationStage = evaluationStage;
	}

	async show(targetElement: Element, options: ShowOptions = {}): Promise
	{
		const documentOptions: DocumentSourceOptions = {
			selectableDocuments: options.selectableDocuments === true,
			fixedDocumentType: options.fixedDocumentType ?? null,
		};

		// The catalog decides how the values are grouped, so the dialog is built only after it is read.
		await loadProcessDataCatalog(this.store)?.catch(() => {});

		// Closed while the catalog was being read: a dialog built now would stand on the screen after
		// whoever asked for it is gone.
		if (this.isClosed)
		{
			return null;
		}

		return new Promise((resolve) => {
			let dialog: ?Dialog = null;
			const handleScroll = () => {
				EventEmitter.unsubscribe(EVENT_NAMES.SCROLL_EVENT, handleScroll);
				dialog?.hide();
			};

			const unsubscribeFromScroll = () => {
				EventEmitter.unsubscribe(EVENT_NAMES.SCROLL_EVENT, handleScroll);
			};

			// A dialog gone from the screen is the end of the pick, whether something was picked or not:
			// the answer of a pick that never happened is nothing, see `resolveOnClose`. A pick that did
			// happen has answered already, and resolving a settled promise changes nothing.
			const finishPick = () => {
				unsubscribeFromScroll();
				this.dialog = null;

				if (options.resolveOnClose === true)
				{
					resolve(null);
				}
			};

			dialog = new Dialog({
				targetNode: targetElement,
				width: 500,
				height: 300,
				multiple: false,
				dropdownMode: true,
				enableSearch: true,
				items: this.#getItems(documentOptions),
				tabs: this.#getTabs(),
				entities: this.#getEntities(options.showOnlyRealProperties),
				cacheable: false,
				showAvatars: false,
				events: {
					onLoad: () => {
						this.#syncDocumentsTabStub(dialog);
					},
					onHide: finishPick,
					onDestroy: finishPick,
					'Item:onSelect': (event) => {
						this.selectedItem = event.getData().item;
						resolve(this.#getValue(event.getData().item));
					},
				},
				compactView: true,
			});

			this.dialog = dialog;
			EventEmitter.subscribe(EVENT_NAMES.SCROLL_EVENT, handleScroll);
			dialog.show();
		});
	}

	/**
	 * Take the dialog off the screen from the outside: the list lives in `document.body` and is bound
	 * to an element of a form, so whoever throws that form away has to close the list as well. The
	 * pick ends with it, see `resolveOnClose`.
	 */
	close(): void
	{
		this.isClosed = true;
		this.dialog?.hide();
	}

	#syncDocumentsTabStub(dialog: ?Dialog): void
	{
		const documentsTab = dialog?.getTab('documents');
		const documentsStub = documentsTab?.getStub();
		if (!documentsTab || !documentsStub)
		{
			return;
		}

		if (documentsTab.getRootNode().hasChildren())
		{
			documentsStub.hide();
		}
		else
		{
			documentsStub.show();
		}
	}

	#getEntities(showOnlyRealProperties: boolean = false): EntityOptions[]
	{
		if (showOnlyRealProperties)
		{
			return [
				{
					id: DOCUMENT_FIELDS_ENTITY_ID,
					dynamicLoad: true,
					options: { templateId: this.store.templateId ?? 0 },
				},
			];
		}

		return [
			{
				id: DOCUMENT_FIELDS_ENTITY_ID,
				dynamicLoad: true,
				options: { templateId: this.store.templateId ?? 0 },
			},
			{
				id: 'bizproc-system',
			},
			{
				id: 'structure-node',
				options: {
					selectMode: 'usersAndDepartments',
					allowFlatDepartments: true,
					allowSelectRootDepartment: true,
				},
			},
		];
	}

	#getTabs(): TabOptions[]
	{
		const documentsTab: TabOptions = {
			id: 'documents',
			title: Loc.getMessage('BIZPROCDESIGNER_SELECTOR_TAB_DOCUMENTS'),
			icon: 'elements',
			stub: true,
		};
		const documentsStubTitle = Loc.getMessage('BIZPROCDESIGNER_SELECTOR_TAB_DOCUMENTS_STUB');
		if (Type.isStringFilled(documentsStubTitle))
		{
			documentsTab.stubOptions = {
				title: documentsStubTitle,
			};
		}

		return [
			documentsTab,
			{
				id: 'returns',
				title: Loc.getMessage('BIZPROCDESIGNER_SELECTOR_TAB_RETURNS'),
				icon: 'flag-1',
			},
			{
				id: 'template',
				title: Loc.getMessage('BIZPROCDESIGNER_SELECTOR_TAB_TEMPLATE'),
				icon: 'disk',
			},
		];
	}

	#getValue(item: Item): string
	{
		if (item.getEntityId() === 'user')
		{
			return `${item.getTitle()} [${item.getId()}]`;
		}

		if (item.getEntityId() === 'structure-node')
		{
			const id = String(item.getId());
			if (id.indexOf(':') > 0)
			{
				return `${item.getTitle()} [HR${id.split(':')[0]}]`;
			}

			return `${item.getTitle()} [HRR${id}]`;
		}

		return item.getId();
	}

	#getItems(options: DocumentSourceOptions = {}): ItemOptions[]
	{
		const items = this.getReturnItems(options);

		this.addTemplateItems(items);

		return items;
	}

	addTemplateItems(items: ItemOptions[]): void
	{
		loadProcessDataCatalog(this.store);

		const groups = buildProcessDataGroups(
			this.store.template,
			this.currentBlock?.type,
			this.evaluationStage,
			processDataMechanics(this.store),
		);

		groups.forEach((group: ProcessDataSelectorGroup) => {
			items.push({
				id: group.id,
				entityId: 'template',
				title: group.title,
				tabs: 'template',
				children: group.entries.map((entry: ProcessDataSelectorEntry) => ({
					id: `{=${entry.idKey}:${entry.key}}`,
					entityId: entry.entityId,
					title: entry.property.Name,
					customData: {
						property: entry.property,
					},
				})),
			});
		});
	}

	/**
	 * The whole package of every connected block. The options change nothing but which documents of it
	 * are offered and what they are offered as — see {@see DocumentSourceOptions}.
	 */
	getReturnItems(options: DocumentSourceOptions = {}): ItemOptions[]
	{
		const context = this.sourceContext ?? {
			ancestors: this.currentBlock ? this.store.getAllBlockAncestors(this.currentBlock, this.currentPortId) : [],
			localBlocks: this.currentBlock ? [] : (this.connectedBlocks ?? []),
		};
		const blocks = new Map([
			...context.localBlocks.map((block) => [block.id, block]),
			...context.ancestors.map(({ block }) => [block.id, block]),
		]);
		const entries = getSuggestedOutputs(context);

		return [...blocks.values()].flatMap((block) => (
			groupOutputEntries(block, entries.filter((entry) => entry.sourceNodeId === block.id))
				.flatMap((group) => this.#processReturnProperties(group.block, options))
		));
	}

	/**
	 * Whether a document of a connected node can be the value of this field.
	 *
	 * A field picking a document names one document, so a projection holding many (`Multiple`) names
	 * none of them, and a node fixed to a document type of its own is served by that module alone - the
	 * rule the selector of documents applied before the field took free values. Everything else is left
	 * in: a projection that says nothing about its type may still turn out to be the right document, and
	 * one that does not is answered at run time.
	 */
	#isDocumentOffered(property: ActivityProperty, options: DocumentSourceOptions): boolean
	{
		if (options.selectableDocuments !== true)
		{
			return true;
		}

		if (property.Multiple === true)
		{
			return false;
		}

		if (!Type.isArrayFilled(property.Default) || !Type.isArrayFilled(options.fixedDocumentType))
		{
			return true;
		}

		return property.Default[0] === options.fixedDocumentType[0];
	}

	/**
	 * The results of one connected node, split between the tab of the documents and the tab of the
	 * results.
	 *
	 * A field picking a document takes documents alone (`selectableDocuments`), so the results that are
	 * not documents are left out instead of being offered by the tab of the results: none of them names
	 * a document, and a projection of many values reaches the runtime as an array, which the resolver of
	 * the document id then reads element by element as if it were a document itself. The parameters, the
	 * variables and the constants of the template stay on the tab of the template - what they hold is
	 * written by the author, not by the shape of a result.
	 */
	#processReturnProperties(block: Block, options: DocumentSourceOptions = {}): ItemOptions[]
	{
		const fullTitle = getActivitySourceTitle(block.activity);

		const { documents, properties } = block.activity.ReturnProperties.reduce(
			(res, property) => {
				const id = `{=${block.id}:${property.Id}}`;
				if (property.Type === 'document')
				{
					if (!this.#isDocumentOffered(property, options))
					{
						return res;
					}

					// A document offered as a value is a leaf: an item with children is expanded by a
					// click of the dialog instead of being selected.
					const allowsFields = options.selectableDocuments !== true && !property.Multiple;
					const documentItem = {
						id,
						entityId: DOCUMENT_FIELDS_ENTITY_ID,
						entityType: 'document',
						title: Loc.getMessage(
							'BIZPROCDESIGNER_SELECTOR_DOCUMENT_PROPERTY_TITLE',
							{
								'#PROPERTY_NAME#': property.Name,
								'#BLOCK_TITLE#': fullTitle,
							},
						),
						customData: {
							document: property.Default,
						},
						nodeOptions: {
							open: false,
							dynamic: allowsFields,
						},
						tabs: 'documents',
						searchable: false,
					};

					if (allowsFields)
					{
						documentItem.customData.idTemplate = `{=${block.id}:${property.Id}.#FIELD#}`;
					}

					res.documents.push(documentItem);
				}
				else if (options.selectableDocuments !== true)
				{
					const customProperty = Runtime.clone(property);
					if (customProperty.Type === 'json')
					{
						customProperty.Type = customProperty.BaseType ?? 'string';
					}

					res.properties.push({
						id,
						entityId: 'block-node-property',
						title: property.Name,
						property,
						block,
						customData: {
							property: customProperty,
						},
					});
				}

				return res;
			},
			{ documents: [], properties: [] },
		);

		const result = [];

		if (Type.isArrayFilled(documents))
		{
			result.push(...documents);
		}

		if (Type.isArrayFilled(properties))
		{
			result.push({
				id: block.id,
				entityId: 'block-node',
				tabs: 'returns',
				title: fullTitle,
				children: properties,
				searchable: false,
			});
		}

		return result;
	}
}
