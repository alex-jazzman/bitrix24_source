/** Public entry of the diagram accessibility feature. */

export {
	DIAGRAM_SUMMARY_DOM_ID,
	findNodeElement,
	getNodeDomId,
	getNodeRelationsDomId,
} from './lib/node-dom-id';
export {
	ANNOUNCE_MESSAGE_LIMIT,
	ANNOUNCE_TITLE_LIMIT,
	RELATIONS_LIST_LIMIT,
	SUMMARY_START_LIMIT,
	buildDiagramA11yGraph,
	describeConnection,
	describeConnectionMessages,
	describeDiagramSummary,
	describeDiagramSummaryMessages,
	describeNodeName,
	describeNodeNameMessages,
	describeNodeRelations,
	describeNodeRelationsMessages,
	describeScopePinDirection,
	describeScopePinName,
	describeScopePinNameMessages,
	getBlockDisplayTitle,
	processBranches,
	processOrder,
	sortedOutgoing,
	startBlockIds,
} from './lib/describe-diagram';
export type { DiagramA11yGraph, NodeState, NodeView } from './lib/describe-diagram';
export {
	DIAGRAM_A11Y_NODE_TYPES,
	DIAGRAM_NAVIGATION_NODE_TYPES,
	isDiagramA11yNode,
	isDiagramNavigationNode,
} from './lib/diagram-a11y-node';
export { useDiagramA11yStore } from './model/diagram-a11y-store';
export type { RelationEntry } from './model/diagram-a11y-store';
export { DiagramA11yTexts } from './ui/diagram-a11y-texts/diagram-a11y-texts';

export { useProcessNavigation } from './model/use-process-navigation';
export { useNavigationAnnouncements } from './model/use-navigation-announcements';
