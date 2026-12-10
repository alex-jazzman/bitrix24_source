// The constants module, not the entities/blocks barrel: the barrel also re-exports UI that
// imports back into shared, so going through it closes an import cycle.
import { TEMPLATE_PUBLISH_STATUSES } from '../../entities/blocks/constants';

import {
	SHARED_TOAST_TYPES,
	TEMPLATE_DATA_TEMPLATE_SOURCE_TYPE,
} from '../constants';

export type BlockId = string;

export type BlockPosition = {
	x: number;
	y: number;
};

// A dimension an activity declares no value for stays empty all the way from the catalog: the widget
// sizes such a node itself (block-complex falls back to its own width, block-simple is fixed), and only
// a frame overlay is guaranteed both values. Consumers must not read an empty one as zero.
export type BlockDimensions = {
	width: ?number;
	height: ?number;
};

export type PortId = string;

export type PortTypes = 'input' | 'output' | 'aux' | 'topAux' | 'inputRelation' | 'outputRelation';

export type Port = {
	id: PortId;
	position: number;
	type: PortTypes;
	title?: string;
	isActive?: boolean;
	isDraft?: boolean;
}

export type OutputKey = {
	outputPortId: string | null,
	kind: 'activity' | 'filter' | 'relation',
	ownerId: string | null,
	publicationOwnerId: string | null,
	propertyCode: string,
};

export type OutputVisibility = {
	version: 1,
	excluded: OutputKey[],
};

export type OutputEntry = {
	sourceNodeId: BlockId,
	key: OutputKey,
	property: ActivityProperty,
	expression: string,
	relatedPortsIds: PortId[],
	selected: boolean,
};

export type OutputGroup = {
	kind: 'action' | 'output',
	sourceNodeId: BlockId,
	outputPortId: PortId | null,
	ownerId: string | null,
	keys: OutputKey[],
};

export type AncestorRecord = {
	block: Block,
	connections: { [PortId]: PortId[] },
	distance: number,
};

export type SourceContext = {
	ancestors: AncestorRecord[],
	localBlocks: Block[],
};

export type BlockNode = {
	title: string;
	type: string;
	icon: string;
	outputVisibility?: OutputVisibility;
	colorIndex: number;
	contentBlockColor?: ?number;
	shouldShowAuxPorts?: boolean;
	// Server verdict on the relations of the node - never undecided: the server states it for every
	// node it describes. A block whose data carries no key at all is answered by the panel descriptor
	// instead (BlockComplexContent.isRelationFeatureAvailable).
	relationsAvailable?: boolean;
	// server-owned marker of the settings panel serving the node; an absent value reads as false
	servedByUnifiedPanel?: boolean;
	// per-subaction (construction.id) list of auto-filled field codes. UI-only marker,
	// no runtime semantics; an absent key means all values are manual.
	autoFilledFields?: { [constructionId: string]: Array<string> };
};

export type BlockType = 'simple' | 'trigger' | 'complex' | 'frame' | 'tool' | 'services' | 'operators' | 'pool';

export type ConnectionType = 'aux';

export type Block = {
	id: BlockId;
	type: BlockType;
	position: BlockPosition;
	dimensions: BlockDimensions;
	ports: Array<Port>;
	node: BlockNode;
	activity: ActivityData;
};

export type ConnectionId = string;

export type Connection = {
	id: ConnectionId;
	sourceBlockId: BlockId;
	sourcePortId: PortId;
	targetBlockId: BlockId;
	targetPortId: PortId;
	type?: ConnectionType;
	createdAt: number,
};

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

// Read-model of the pilot version of the template. It comes with the diagram data, and the identity of
// the pilot goes back to the server with the one operation that promotes that very scheme to everyone:
// the publication of the common version over a live pilot. Everything else in it is read-only.
export type PilotState = {
	hasPilot: boolean,
	pilotId: ?number,
	// Fingerprint of the pilot scheme as the server calculated it. Told to the server back so a pilot
	// replaced in another tab is refused instead of being taken away by a stale one.
	revision: ?string,
	isCanvasPilot: boolean,
	publishedBy: ?number,
	publishedByName: ?string,
	publishedAt: ?string,
	audienceCount: ?number,
	hasCommonVersion: boolean,
	settingsFrozen: boolean,
};

// Read-model of the journaling of the template. It comes with the diagram data and with the answer of
// the template update that switched it; till is the unix time in seconds the journaling ends at, null
// while it is off.
export type TemplateTrackingState = {
	isRestricted: boolean,
	till: ?number,
};

// The scheme as it travels to the server - the draft save and both publications alike. It lists exactly
// what the diagramData getter puts together, so the state of the editor has no way into a request: the
// state of the pilot lives beside this type and not inside it.
export type DiagramData = {
	templateId: number,
	draftId: number,
	documentType: Array,
	documentTypeSigned: string,
	companyName: string,
	template: DiagramTemplate;
	blocks: Array<Block>,
	connections: Array<Connection>,
	// getter derived from saveStatus: it is part of the draft payload, not of the store state
	isOnline?: boolean,
	blockCurrentTimestamps: TimestampMap,
	blockSavedTimestamps: TimestampMap,
	connectionCurrentTimestamps: TimestampMap,
	connectionSavedTimestamps: TimestampMap,
};

// The state of the diagram store: the scheme plus what belongs to the editor alone - the save status,
// the right to publish, the mode of the publication and the read-model of the pilot. None of it is part
// of a request.
export type DiagramState = DiagramData & {
	canvasBlockOffsetY: number,
	canPublish?: boolean,
	// CFG-01: settings of the AI assistant as the screen hands them over; the shape belongs
	// to ai.copilot. null means the assistant is not offered.
	copilotOptions?: { [string]: mixed } | null,
	saveStatus: SaveStatus,
	// last successful save in milliseconds, the same base as Date.now(); null when nothing is saved yet
	lastSavedAt: ?number,
	// last write the change journal records, in the same base; null while nothing is written yet
	lastRecordedChangeAt: ?number,
	// last publication for everyone, in the same base; null while nothing is published in this session
	lastPublishedAt: ?number,
	templatePublishStatus: TEMPLATE_PUBLISH_STATUSES,
	isViewMode: boolean,
	pilot?: PilotState,
	isPilotFeatureAvailable?: boolean,
	// one warning per disappearance of the pilot, so a repeated refusal stays silent
	isPilotGoneReported?: boolean,
	templateTracking?: TemplateTrackingState,
	// the journal of the template, null when the person may not open it
	journalUrl?: ?string,
	// the time zone of PHP date() on the server from the load answer, null when it did not come
	serverTimeZone: ?string,
};

export type DiagramTemplate = {
	NAME: string,
	DESCRIPTION: string,
	MODULE_ID: string,
	ENTITY: string,
	DOCUMENT_TYPE: string,
	PARAMETERS?: any,
	VARIABLES?: any,
	CONSTANTS?: DiagramTemplateGeneralData,
};

export type DiagramTemplateGeneralData = {
	[String]: {
		Name: string,
		Default: any,
		Description: string,
		Multiple: number,
		Type: string,
		Required: number,
		Options: Array,
	},
};

export type UpdateTemplateData = {
	templateId: number,
	data: DiagramTemplate & {
		// sent only to switch the journaling of the template; without it the journaling stays as it is
		TRACK_ON?: 'Y' | 'N',
	},
};

export type ActivityData = {
	Name: string;
	Type: string;
	PresetId: ?string;
	Properties: Object<{Title: string, ...}>;
	Activated: 'Y' | 'N';
	ReturnProperties: Array<ActivityProperty>;
	Document: BizprocExpression;
	Children?: Array<ActivityData>;
	ContentBlock: ContentBlock;
}

export type ContentBlock = {
	text: string;
	// Absent when the activity has nothing labelled to show: the canvas keeps reading `text` alone.
	items?: Array<ContentBlockItem>;
}

export type ContentBlockItem = {
	label: string;
	value: string;
}

/**
 * An item of the server summary of the base settings: `label` is empty for an item that names itself
 * (the type of the document), `state` says whether `value` is shown as is, partly lost or known only at run.
 */
export type BaseSettingsSummaryItem = {
	label: string;
	value: string;
	state: 'value' | 'unresolved' | 'runtime';
}

export type BaseSettingsExpression = {
	title: string;
	value: string;
	// A snapshot of the last server answer; absent when the server has nothing to say.
	summary?: Array<BaseSettingsSummaryItem>;
}

export type BizprocExpression = string;

export type ActivityProperty = {
	Id: string;
	Name: string;
	Type: string;
	/** The bizproc base type behind `Type`; a property of a plain type declares none. */
	BaseType?: string;
	Multiple: boolean;
	Default: any;
}

export type GetNodeSettingsControlsData = {
	activity: string;
	template: Object;
	activityName: string;
	options?: {
		templateId?: number;
		draftId?: number;
		authoringDocumentType?: Array<string>;
	};
};

export type ItemType = 'delimiter' | 'title' | 'description' | 'constant';

export type ConstantItem = {
	itemType: ItemType;
	id: string;
	name: string;
	constantType: string;
	multiple: boolean;
	default: string;
	description: string;
	required: boolean;
	options: { [string]: string };
};

export type TimestampMap = { [string]: number };

export type DiagramGraphPublication = {
	blocks: Array<Block>,
	connections: Array<Connection>,
	blockCurrentTimestamps: TimestampMap,
	connectionCurrentTimestamps: TimestampMap,
};

export type ToastMessage = {
	message: string,
	type: ToastType;
	colorScheme?: string;
	tag?: string;
};

export type CustomToastType = string;

export type ToastType = $Values<SHARED_TOAST_TYPES> | CustomToastType;

export type DocumentField = {
	fieldKey: string,
	name: string,
	type: string,
	multiple: boolean,
	required: boolean,
	options: { [string]: string },
	property: { [string]: mixed },
};

export type EntitySelectorItem = {
	title?: string,
	customData?: {
		fieldKey?: string,
		field?: {
			type?: string,
			multiple?: boolean,
			required?: boolean,
			options?: { [string]: string },
		},
		property?: { [string]: mixed },
	},
};

export type SettingsControls = {
	brokenLinks: { [key: string]: string };
	controls: Array;
	useDocumentContext: boolean;
}

export type BlockFrameTextAlign = 'none' | 'top' | 'bottom' | 'left' | 'right';

export type DiagramStore = DiagramState & {
	template: DiagramTemplate;
	blocks: Array<Block>;
	connections: Array<Connection>;
	getInputConnections: (block: Block) => Array<Connection>;
};

export type TemplateDataItem = {
	id: string;
	name: string;
	computeValue: string;
	type: string;
};

export type TemplateDataGeneralGroup = {
	items: Array<TemplateDataItem>;
}

/** `name` is the node type title from the catalog, `userName` the title the user gave the node. */
export type TemplateDataNodeGroup = TemplateDataGeneralGroup & {
	nodeId: BlockId,
	icon: ?string,
	name: string,
	userName: ?string,
	/** Set on a group that names one output of a node: the node itself repeats `nodeId` next to it. */
	outputPortId?: ?PortId,
	/** Set on a group of one child activity of a complex node: several of them share `nodeId` and `name`. */
	activityName?: ?string,
};

export type TemplateDataTemplateGroup = TemplateDataGeneralGroup & {
	type: $Values<typeof TEMPLATE_DATA_TEMPLATE_SOURCE_TYPE>;
};

/** Which element of the process data a caller names — the key alone repeats between the sources. */
export type ProcessDataSelector = {
	sourceType: string;
	key: string;
};
