import { Type, Loc, Text, Event, Runtime, Reflection } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { LiveAnnouncer } from 'ui.a11y';
import { markRaw } from 'ui.vue3';
import { defineStore } from 'ui.vue3.pinia';
import { MessageBox } from 'ui.dialogs.messagebox';
import { UI } from 'ui.notification';

import { editorAPI, type ApiError } from '../../../shared/api';
import { isTemplateEditLockAvailable } from '../../../shared/composables/feature';
import { useToastStore } from '../../../shared/stores';
import { useNodeDataInspectorStore } from '../../../shared/stores/node-data-inspector-store';
import { useCatalogStore } from '../../catalog/stores';
import { useTemplateBlocksStore } from '../../template-blocks/stores/template-blocks.ts';
import { findProcessDataPublicationError } from '../../../shared/utils/process-data-publication-errors';
import { PORT_TYPES, PROCESS_DATA_EVENTS } from '../../../shared/constants';
import {
	getBlockMap,
	isBlockPropertiesDifferent,
	isTimestampMapChanged,
	parseItemsFromBlocksJson,
	buildContentBlockScope,
} from '../utils';
import { handleResponseError, getErrorCode, getErrorCustomData } from '../../../shared/utils/response';
import { isPortalAdmin } from '../../../shared/utils/portal-admin';
import { getOutputKeyId, setOutputsSelected } from '../../../shared/utils/output-visibility.ts';
import {
	prepareDraftOutputSnapshot,
	applyDraftOutputPatches,
} from '../../../shared/utils/draft-output-snapshot.ts';
// Aliased: the local BLOCK_TYPES below names an activity type, not a node type.
import {
	BLOCK_TOAST_TYPES,
	BLOCK_TYPES as NODE_TYPES,
	DIAGRAM_EVENTS,
	TEMPLATE_PUBLISH_STATUSES,
} from '../constants';
import { modelBlockOf } from '../lib/canvas-view.ts';
import { renameLaneActivityInPlace, withoutLaneActivities } from '../lib/pool-lane-lists.ts';
import { withLegacyPoolHeaderAdopted } from '../lib/pool-legacy-header.ts';
import { getDiagramHistoryIdentity } from '../../../shared/utils/diagram-history-identity.js';
import { resolveVersionHistoryErrorMessage, useVersionHistoryStore } from './version-history';

import {
	type ActivityData,
	type Block,
	type BlockId,
	type Connection,
	type DiagramData,
	type DiagramGraphPublication,
	type DiagramState,
	type DiagramTemplate,
	type PilotState,
	type Port,
	type PortId,
	type TemplateTrackingState,
	type TimestampMap,
} from '../../../shared/types';

import {
	captureNodeIdentity,
	resolveOriginalNode,
	advanceNodeIdentity,
} from '../../../shared/utils/node-save-context.ts';

export type PortType = 'input' | 'output' | 'aux' | 'top_aux' | 'inputRelation' | 'outputRelation';

const BLOCK_TYPES = {
	SetupTemplateActivity: 'SetupTemplateActivity',
};

// Keys a field of the process is never added under: an assignment by them reaches the prototype.
const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const getPortKey = (blockId: BlockId, portId: PortId): string => `${blockId}:${portId}`;

function withConnectionBirth(connection, timestamps, existingConnections)
{
	if (Object.hasOwn(connection, 'createdAt'))
	{
		return connection;
	}
	const existing = existingConnections.get(connection.id);
	if (existing)
	{
		return Object.hasOwn(existing, 'createdAt') ? { ...connection, createdAt: existing.createdAt } : connection;
	}

	return { ...connection, createdAt: timestamps[connection.id] };
}

const getDraftPortKeys = (blocks: Array<Block>): Set<string> => {
	const draftPortKeys: Set<string> = new Set();

	blocks.forEach((block: Block) => {
		block.ports.forEach((port: Port) => {
			if (port.isDraft === true)
			{
				draftPortKeys.add(getPortKey(block.id, port.id));
			}
		});
	});

	return draftPortKeys;
};

const serializePort = (port: Port): Port => {
	const serializedPort = { ...port };
	delete serializedPort.isDraft;

	return serializedPort;
};

const stripDraftPortsFromBlocks = (blocks: Array<Block>): Array<Block> => {
	return blocks.map((block: Block) => ({
		...block,
		ports: block.ports
			.filter((port: Port) => port.isDraft !== true)
			.map((port: Port) => serializePort(port)),
	}));
};

const isConnectionBoundToDraftPort = (connection: Connection, draftPortKeys: Set<string>): boolean => {
	return draftPortKeys.has(getPortKey(connection.sourceBlockId, connection.sourcePortId))
		|| draftPortKeys.has(getPortKey(connection.targetBlockId, connection.targetPortId))
	;
};

const CANVAS_BLOCK_TOP = 162;

function getCanvasBlockOffset(blocks: Array<Block>): number
{
	if (blocks.length === 0)
	{
		return 0;
	}

	const top = Math.min(...blocks.map((block) => block.position?.y ?? 0));

	return Math.max(0, CANVAS_BLOCK_TOP - top);
}

const TEMPLATE_NOT_FOUND_ERROR_CODE = 'TEMPLATE_NOT_FOUND';
const TEMPLATE_DRAFT_CONFLICT_ERROR_CODE = 'TEMPLATE_DRAFT_CONFLICT';
const RESTORE_UNDO_UNAVAILABLE_ERROR_CODE = 'TEMPLATE_RESTORE_UNDO_UNAVAILABLE';
const ACCESS_DENIED_ERROR_CODE = 'ACCESS_DENIED';
// Somebody else is editing the template right now. Reversible, unlike the two codes above.
const TEMPLATE_LOCKED_ERROR_CODE = 'TEMPLATE_LOCKED';
// The draft this tab writes to has moved on without it, or is gone entirely.
const DRAFT_REVISION_CONFLICT_ERROR_CODE = 'DRAFT_REVISION_CONFLICT';
const DRAFT_NOT_FOUND_ERROR_CODE = 'DRAFT_NOT_FOUND';
// A template block in the draft carries an identity the server never gave out or has already retired.
// The same graph is refused every time, so it is a verdict about the block, not about the connection.
const TEMPLATE_BLOCK_ID_RESERVATION_ERROR_CODE = 'TemplateBlockIdReservation';

// The writes that reach the server outside the queue of the draft saves: the publication and the
// rename. The server takes the lease for them too, so a release that does not wait for them is
// undone by the very write it overtook — and the template stays held by a session that gave it back.
const writesOutsideDraftQueue: Set<Promise<void>> = new Set();
// The change of the person still waiting out the debounce of the autosave. It stands in no queue yet,
// so the release of the lease has to start it rather than wait for something that never comes.
let pendingSaveFlush: ?() => void = null;
let pendingSaveSchedule: ?() => void = null;
// The reload started by an outdated draft, while it is running. A promise is not data, so it stays out
// of the reactive state next to the queue of the saves.
let outdatedDraftReload: ?Promise<boolean | void> = null;
// The return to work over a template that has come free, while its reload is running. Nothing on the
// screen depends on it either: the way back is announced by the schema that arrives.
let returnToWorkReload: ?Promise<boolean> = null;
let diagramReloadGeneration = 0;

// One editor lives on the page, so the lease it holds is kept alive by one timer and one set of
// listeners. They stay out of the reactive state: nothing on the screen depends on them.
const LEASE_RENEW_TICK_MS = 60 * 1000;
// What counts as the person acting in the editor. A visible tab alone is not enough: a tab left open on
// a visible monitor would hold the template forever, which is the very risk the lease removes.
const USER_ACTIVITY_EVENTS = ['pointerdown', 'keydown'];
let leaseRenewTimerId = null;
let leaseListeners = null;
let hasSeenUserActivity = false;

// Marks a write going around the queue of the draft saves for as long as it is on its way to the
// server. Returns the way to unmark it, which the caller runs in a finally.
function beginWriteOutsideDraftQueue(): () => void
{
	let finish = null;
	const write = new Promise((resolve) => {
		finish = resolve;
	});
	writesOutsideDraftQueue.add(write);

	return (): void => {
		writesOutsideDraftQueue.delete(write);
		finish();
	};
}

// The one answer to a takeover that did not happen, for both entries into it alike: on the screen and
// in the speech, in the same words. A terminal verdict is the single way out that says nothing here: it
// has closed the editor with a message of its own, and the template it speaks of outlives any attempt.
// When the word is due — at once, or only after the way back to work has failed too — is decided by
// the move itself.
function reportTakeoverRefusal(store: Object): void
{
	if (store.terminalLockReason !== null)
	{
		return;
	}

	const message = Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BUSY_BAR_TAKEOVER_FAILED') ?? '';
	useToastStore().addWarning(message);
	// The toast renders a plain div, so the refusal reaches the screen reader from here.
	LiveAnnouncer.announce(message, 'assertive');
}

// A version that has not opened leaves the one being viewed on the canvas, so the bar and the marks of the
// differences go on naming that one: a version the server no longer has takes the selection away with it.
function keepViewedVersion(
	versionHistoryStore: Object,
	templateId: number,
	viewedVersion: ?{ id: number, version: ?Object },
): void
{
	if (viewedVersion === null || versionHistoryStore.selectedVersionId === viewedVersion.id)
	{
		return;
	}

	versionHistoryStore.selectVersion(viewedVersion.id, viewedVersion.version);
	void versionHistoryStore.loadDifferences(templateId, viewedVersion.id);
}

// What became of the move, settled on the way out of it: the holding of the name of somebody else ends
// here, and so does the press — with an outcome the person can see.
async function settleTakeoverOutcome(
	store: Object,
	isOutcomeShown: boolean,
	interruptedReturnToWork: ?Promise<boolean>,
): Promise<void>
{
	// A verdict that named a new holder never reaches this: enterBusy() has dropped the confirmed
	// freedom itself.
	if (
		store.isBusyLockConfirmedFree
		|| (
			interruptedReturnToWork !== null
			&& store.terminalLockReason === null
			&& store.isBusy
			&& store.busyLock === null
		)
	)
	{
		if (store.hasLease)
		{
			// The lease is taken and the schema did not come: there is nothing left for the way back to
			// read a second time, and the name this very move removed must not outlive it over a template
			// this session now holds. The way on is the reload of the page the alert already offers.
			store.setBusyOwner(null);
		}
		else
		{
			// The release went through and the taking did not: the template is free, so the session goes
			// back to work over it instead of staying in reading behind that name.
			await interruptedReturnToWork?.catch(() => {});
			await store.returnToWorkOnFreeTemplate(true);
		}
	}

	// A press that left the session reading the graph of somebody else showed nothing of itself, so the
	// refusal is said in words (AC-003).
	if (!isOutcomeShown && store.isBusy)
	{
		reportTakeoverRefusal(store);
	}
}

// Waits for the writes of the template to stop coming: the queue and the set alike can grow while they
// are awaited, and a lease given up before the last change of the person would leave that change without
// a writer.
async function waitForTemplateWrites(store: Object): Promise<void>
{
	let awaited = null;
	while (awaited !== store.draftSaveQueue || writesOutsideDraftQueue.size > 0)
	{
		awaited = store.draftSaveQueue;
		// eslint-disable-next-line no-await-in-loop
		await Promise.all([awaited, ...writesOutsideDraftQueue]);
	}
}

// The pilot an operation was aimed at is not there any more: it was stopped or replaced while this tab
// was open. The template itself is untouched, so this refusal locks nothing.
const PILOT_NOT_FOUND_ERROR_CODE = 'PILOT_NOT_FOUND';
const PILOT_CHANGED_ERROR_CODE = 'PILOT_CHANGED';

export function createConnectionId(connection: Connection): string
{
	return [
		connection.sourceBlockId,
		connection.sourcePortId,
		connection.targetBlockId,
		connection.targetPortId,
	].join('_');
}

// Why the editor stopped accepting writes. The reason travels to the header so the hint names
// the real cause instead of the connection.
export const EDITOR_LOCK_REASONS = {
	TEMPLATE_DELETED: 'template-deleted',
	WRITE_ACCESS_LOST: 'write-access-lost',
	// Unlike the two above this one is reversible: the template comes back to this session once the
	// lease is free again and the schema is reloaded.
	TEMPLATE_BUSY: 'template-busy',
};

// What brought the editor into the reading mode. The owner does not tell it: a refused write names
// nobody once the lease is gone by the time the server reads the row, and the event of a released
// lease names whoever took the template over. So the caller says why, and the words follow the way.
export const BUSY_ENTRY_REASONS = {
	// The schema arrived with a lease of somebody else: nothing was taken from the person.
	SCHEMA_LOAD: 'schema-load',
	// The person gave the template back themselves through the menu of the editor.
	OWN_RELEASE: 'own-release',
	// The server refused the write of this session: somebody else is editing the template.
	WRITE_REFUSED: 'write-refused',
	// The lease of this session was released for it — by an administrator or by another tab.
	LEASE_TAKEN_AWAY: 'lease-taken-away',
};

// What the person is told about the mode they have just been put into. The two ways that happen in
// front of them are absent from the map and stay silent.
const BUSY_ENTRY_MESSAGES = {
	[BUSY_ENTRY_REASONS.WRITE_REFUSED]: 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BUSY_TOAST',
	[BUSY_ENTRY_REASONS.LEASE_TAKEN_AWAY]: 'BIZPROCDESIGNER_EDITOR_TEMPLATE_LEASE_RELEASED_TOAST',
};

const TEMPLATE_LOCKED_TOAST_TAG = 'bizprocdesigner-template-locked';

// The person holding the editing lease of the template, as the server names them. The name and the
// photo travel with the lease of the load of the schema alone, read there under the visibility rules
// of the portal; every other answer about a lease - the tick of the bar, the taking of a lease, a
// pull event, a refused write - names the holder by id, and the client looks the name up itself.
export type TemplateLockOwner = {
	userId: number,
	acquiredAt: ?number,
	expiresAt: ?number,
	name: ?string,
	avatarUrl: ?string,
};

// A refusal without a readable owner is still a refusal: the write did not happen, so the state
// remembers the lease with an unnamed holder instead of dropping it. The same shape arrives with the
// load answer, so both sources are normalized here.
export function toTemplateLockOwner(source: mixed): TemplateLockOwner
{
	return {
		userId: Type.isNumber(source?.userId) ? source.userId : 0,
		acquiredAt: Type.isNumber(source?.acquiredAt) ? source.acquiredAt : null,
		expiresAt: Type.isNumber(source?.expiresAt) ? source.expiresAt : null,
		// An empty name is the same as no name at all: the provider answers so for an employee the
		// person may not see, and that leaves the overlay impersonal rather than blank.
		name: Type.isStringFilled(source?.name) ? source.name : null,
		avatarUrl: Type.isStringFilled(source?.avatarUrl) ? source.avatarUrl : null,
	};
}

export const SAVE_STATUSES = {
	IDLE: 'idle',
	SAVING: 'saving',
	SAVED: 'saved',
	ERROR: 'error',
};

const AUTOSAVE_MAX_ATTEMPTS = 3;

// The mode of a publication to an audience. An ordinary publication names no mode at all: the
// server reads its absence as a publication for everyone, and that is the behaviour that was here
// before the pilot existed.
const PILOT_PUBLISH_MODE = 'user';

// The mode of a publication that also stops the processes started before it. Which of them are
// stopped and how is decided by the server; the editor only names the mode it publishes in.
const FULL_PUBLISH_MODE = 'full';

// No pilot version and nothing to tell about its audience. The store starts here and comes back
// here for every answer that carries no pilot section - a portal with the feature switched off.
const NEUTRAL_PILOT_STATE = Object.freeze({
	hasPilot: false,
	pilotId: null,
	revision: null,
	isCanvasPilot: false,
	publishedBy: null,
	publishedByName: null,
	publishedAt: null,
	audienceCount: null,
	hasCommonVersion: false,
	settingsFrozen: false,
});

// Copy frame appearance using a fixed field allowlist to prevent prototype pollution.
const FRAME_STYLE_KEYS = [
	'frameContent',
	'frameContentFiles',
	'frameColorName',
	'frameTextAlign',
	'frameSeparatorPosition',
	'frameCollapsed',
	'frameZOrder',
	'frameExpandedSize',
	'frameCollapsedMembers',
];

// Array-valued frame keys are copied by value so the store never shares a mutable
// reference with the incoming agent payload.
const FRAME_ARRAY_KEYS = new Set(['frameContentFiles', 'frameCollapsedMembers']);
// Object-valued frame keys are copied by value for the same reason; null stays null.
const FRAME_OBJECT_KEYS = new Set(['frameExpandedSize']);

function copyFrameStyleValue(key: string, value: any): any
{
	if (FRAME_ARRAY_KEYS.has(key))
	{
		return [...value];
	}

	if (FRAME_OBJECT_KEYS.has(key) && Type.isPlainObject(value))
	{
		return { ...value };
	}

	return value;
}

// The server sends the draft save time as a unix timestamp in seconds, which is the same point in
// time as Date.now() reports. Storing it in milliseconds keeps lastSavedAt in one base with
// publicDraft(), so the relative label is correct in any time zone.
function toSavedAtMs(draftSavedAt: ?number): ?number
{
	if (!Type.isNumber(draftSavedAt) || draftSavedAt <= 0)
	{
		return null;
	}

	return draftSavedAt * 1000;
}

function toServerTimeZone(serverTimeZone: mixed): ?string
{
	return Type.isStringFilled(serverTimeZone) ? serverTimeZone : null;
}

// The pilot section of the answer, field by field: a missing or malformed field falls back to its
// neutral value instead of travelling into the store as it came.
function readPilotState(pilot: ?PilotState): PilotState
{
	if (!Type.isPlainObject(pilot))
	{
		return { ...NEUTRAL_PILOT_STATE };
	}

	return {
		hasPilot: pilot.hasPilot === true,
		pilotId: Type.isNumber(pilot.pilotId) ? pilot.pilotId : null,
		// Sent back only by the publication of the common version over a live pilot, and the server
		// answers it to the publisher alone: without the right to publish there is nothing to send.
		revision: Type.isStringFilled(pilot.revision) ? pilot.revision : null,
		isCanvasPilot: pilot.isCanvasPilot === true,
		publishedBy: Type.isNumber(pilot.publishedBy) ? pilot.publishedBy : null,
		publishedByName: Type.isStringFilled(pilot.publishedByName) ? pilot.publishedByName : null,
		publishedAt: Type.isStringFilled(pilot.publishedAt) ? pilot.publishedAt : null,
		audienceCount: Type.isNumber(pilot.audienceCount) ? pilot.audienceCount : null,
		hasCommonVersion: pilot.hasCommonVersion === true,
		settingsFrozen: pilot.settingsFrozen === true,
	};
}

// The journaling section of the answer read the same way: anything malformed reads as a journal that
// is not restricted, so no toggle is offered over a state the editor does not understand.
function readTemplateTrackingState(tracking: ?TemplateTrackingState): TemplateTrackingState
{
	if (!Type.isPlainObject(tracking))
	{
		return { isRestricted: false, till: null };
	}

	return {
		isRestricted: tracking.isRestricted === true,
		till: Type.isNumber(tracking.till) ? tracking.till : null,
	};
}

/**
 * What the canvas would run, as text: the layout of the blocks and the draft ports are left out, as the save
 * leaves them, since a moved block or a measured size runs the same scheme.
 */
function testRunGraphSignature(graph: Object): Array<any>
{
	const draftPortKeys: Set<string> = new Set();
	const blocks = (graph.blocks ?? []).map((block: Block) => {
		const ports = (block.ports ?? []).filter((port: Port) => {
			if (port.isDraft === true)
			{
				draftPortKeys.add(getPortKey(block.id, port.id));

				return false;
			}

			return true;
		});

		return [block.id, block.type, ports, block.node, block.activity];
	});
	const connections = (graph.connections ?? []).filter((connection: Connection) => {
		return !isConnectionBoundToDraftPort(connection, draftPortKeys);
	});

	return [blocks, connections];
}

function testRunCanvasSignature(store: Object): string
{
	const definitions = useTemplateBlocksStore().definitions;
	const templateBlocks = Object.keys(definitions).sort().map((id) => {
		const definition = definitions[id];

		return [id, definition.id, definition.contract, ...testRunGraphSignature(definition)];
	});

	return JSON.stringify([store.template, ...testRunGraphSignature(store), templateBlocks]);
}

// The hint under a node already names the node, so it takes the text without the prefix of the action;
// an answer of the former format, or one without that text, keeps the prefixed message.
function getBlockErrorHintText(error: { message?: string, messageWithoutPrefix?: string }): string
{
	const withoutPrefix = Type.isStringFilled(error.messageWithoutPrefix) ? error.messageWithoutPrefix.trim() : '';
	if (withoutPrefix !== '')
	{
		return withoutPrefix;
	}

	return Type.isString(error.message) ? error.message.trim() : '';
}

// A usage of a template block stands for several inner nodes, so the hint under it keeps the message that
// names the inner node.
function getUsageErrorHintText(
	error: { message?: string, messageWithoutPrefix?: string, innerActivityName?: string },
): string
{
	if (Type.isStringFilled(error.innerActivityName) && Type.isString(error.message))
	{
		return error.message.trim();
	}

	return getBlockErrorHintText(error);
}

function uniqueHintTexts(texts: Array<string>): Array<string>
{
	return [...new Set(texts.filter((text) => text !== ''))];
}

function withoutPortConnections(
	connections: Array<Connection>,
	blockId: BlockId,
	portId: PortId,
): Array<Connection>
{
	return connections.filter((connection) => {
		const isSource = connection.sourceBlockId === blockId && connection.sourcePortId === portId;
		const isTarget = connection.targetBlockId === blockId && connection.targetPortId === portId;

		return !isSource && !isTarget;
	});
}

function isUsageOf(block: Block, definitionId: string): boolean
{
	return block.activity?.Type === 'NodeSubWorkflowActivity'
		&& block.activity.Properties?.DefinitionId === definitionId
	;
}

// The save of a settings form answered after the template block its node lived in was gone: the answer
// has nowhere to go, and the form voices it the way it voices a refused save.
function createLostFormNodeError(): Error
{
	const error = new Error('The template block of the node of the settings form is gone');
	error.errors = [{
		message: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_SAVE_ERROR') ?? '',
		customData: null,
	}];

	return error;
}

export const diagramStore = defineStore('bizprocdesigner-editor-diagram', {
	state: (): DiagramState => ({
		templateId: 0,
		draftId: 0,
		// Revision of the draft as the server last confirmed it. It travels back with the next draft
		// write so the server can refuse a write made over a draft somebody else has already changed.
		// Zero means "unknown" and is never sent. Unrelated to graphRevision below: that one counts
		// graph swaps on the client and never leaves it.
		draftRevision: 0,
		// The graph of the agent arrived while the writing was closed and was left unapplied, so the
		// canvas is older than the draft the revision above describes. The next write reads the schema
		// once instead of passing the check of the server with a graph that erases the work of the agent.
		hasSkippedAgentGraph: false,
		documentType: [],
		documentTypeSigned: '',
		companyName: '',
		// Name of the time zone the PHP date() of the server works in, taken from the load answer. It is not a
		// part of the scheme and never travels back in a request.
		serverTimeZone: null,
		template: {},
		blocks: [],
		// View-only offset for the initial canvas position. It is deliberately not part of `blocks`, so
		// opening a template does not turn into a draft change.
		canvasBlockOffsetY: 0,
		connections: [],
		templateBlockScope: null,
		confirmedEditSnapshot: null,
		templateBlockEditIssues: [],
		saveStatus: SAVE_STATUSES.IDLE,
		lastSavedAt: null,
		// Every write the change journal records, so the open history feed knows it went stale.
		lastRecordedChangeAt: null,
		// Only a publication for everyone: it alone adds a version, and the version list follows it
		// instead of every autosave.
		lastPublishedAt: null,
		// Identifies the newest autosave chain: only it may write the terminal status.
		autosaveRunId: 0,
		// Tail of the draft save chain, see publicDraft(). markRaw: a promise is a handle, not data.
		draftSaveQueue: markRaw(Promise.resolve()),
		draftSavesInFlight: 0,
		blockCurrentTimestamps: {},
		blockSavedTimestamps: {},
		blockCurrentPublishErrors: {},
		// Unique non-empty texts of the publish errors per node, in the order of the answer.
		blockCurrentPublishErrorMessages: {},
		// Nodes of the last inserted fragment whose settings still point outside it. Its own map and
		// not the one of the publish errors: the two are filled by different events and cleared at
		// different moments, and one map would make either of them wipe the other.
		fragmentReviewNodeIds: [],
		// The fragment being inserted right now, by its id, and `null` while nothing is: one field
		// answers both whether an insertion is in flight and which row of the library waits for it.
		insertingFragmentId: null,
		connectionCurrentTimestamps: {},
		connectionSavedTimestamps: {},
		templatePublishStatus: TEMPLATE_PUBLISH_STATUSES.MAIN,
		canPublish: false,
		copilotOptions: null,
		pilot: readPilotState(null),
		isPilotFeatureAvailable: false,
		// One warning per disappearance of the pilot: every next refusal of the same event describes
		// a pilot the editor already knows nothing about.
		isPilotGoneReported: false,
		templateTracking: readTemplateTrackingState(null),
		journalUrl: null,
		isTemplateNotFound: false,
		isEditorReadonly: false,
		// Only the two terminal verdicts live here; the reversible one is added by the
		// editorLockReason getter, so writing it down could never lock the editor for good.
		terminalLockReason: null,
		// This session holds the editing lease of the template.
		hasLease: false,
		// The window of the lease this session holds, as the server dated it: the term of the lease is
		// expiresAt - acquiredAt, so the client keeps no term of its own to drift away from the server.
		lease: null,
		// When that window reached this tab, by the clock of this tab. The renewal is decided by the time
		// passed since then and never by comparing a server date with a browser one: a clock running
		// minutes behind would otherwise leave a working person without a renewal until the lease ran out
		// under them.
		leaseReceivedAt: null,
		// Who is holding the template right now, or null while nobody else does.
		busyLock: null,
		isBusyLockConfirmedFree: false,
		// This session held the lease and gave it away. Independent of busyLock: after a release of
		// its own nobody else holds the template, yet this session may no longer write to it.
		hasReleasedLease: false,
		// The schema has been on the screen at least once. Every load after the first one happens under
		// the eyes of the person, and the reading mode that comes with it interrupts their work.
		hasLoadedDiagram: false,
		// The reading mode arrived while the person was working — a lease taken away, a refused write —
		// and not together with the schema being opened. Only then is there a focus to take over.
		hasEnteredBusyDuringWork: false,
		isVersionViewMode: false,
		isVersionViewTransitionInProgress: false,
		isRestoreInProgress: false,
		// Read-only view of a system AI-agent template, set once on page load.
		isViewMode: false,
		// The date the reference version of the viewed template carries, or null when it has none.
		viewVersionLabel: null,
		// The template is being taken over right now: released, taken and reloaded as one move. Public,
		// because every entry into that move — the centre of the overlay and the item of the menu —
		// reads it instead of keeping a waiting flag of its own.
		isTemplateTakeoverInProgress: false,
		isPublishing: false,
		// Whether the server managed to schedule the stop of the processes of the previous scheme on the
		// last publication in the format that stops them. True by default and whenever the answer says
		// nothing: there was nothing to stop then.
		isTerminationScheduled: true,
		canUndoRestore: false,
		graphRevision: 0,
		// The draft and the scheme the canvas was last loaded or saved with: a test run may mark the blocks only
		// while the canvas still shows that very version. Its generation grows with every load and save, so a
		// version confirmed by the server for one of them is not taken for the next.
		testRunCanvasBaseline: null,
	}),
	getters: {
		// Reading a published version is not writing, so the reversible "busy" is deliberately not
		// part of this: a session that may not write is exactly the one that keeps reading. The states
		// below are the ones that put something other than the live draft on the canvas, or a
		// server-side write already in flight. A version already on the canvas is not one of them: the
		// next version is opened right from it, and the lock of the writing names that view itself.
		canViewVersions: (state): boolean => {
			return !state.isEditorReadonly
				&& !state.isViewMode
				&& !state.isVersionViewTransitionInProgress
				&& !state.isRestoreInProgress
				&& !state.isTemplateTakeoverInProgress
			;
		},
		// The template is held by somebody else, or this session has given its own lease away. Both
		// close the writing while the state stays reversible: a reload of the schema brings the
		// editor back to work.
		isBusy: (state): boolean => (
			state.busyLock !== null
			|| state.hasReleasedLease
			|| state.isBusyLockConfirmedFree
		),
		// Every write path shares one lock: a version snapshot on the canvas and a restore in
		// flight must never reach the draft - the first would overwrite it with a foreign graph,
		// the second would overwrite the backup copy the server has just made - and neither may a
		// session that no longer holds the template.
		getBlockPublishError(): (block: Block) => ?Object
		{
			return (block) => {
				if (this.templateBlockScope)
				{
					const error = this.blockCurrentPublishErrors[this.templateBlockScope.usageId];

					return (error?.errors ?? (error ? [error] : []))
						.find((entry) => entry.innerActivityName === block.activity?.Name) ?? null;
				}

				return this.blockCurrentPublishErrors[block.id] ?? null;
			};
		},
		getBlockPublishErrorMessages(): (block: Block) => Array<string>
		{
			return (block) => {
				if (this.templateBlockScope)
				{
					const error = this.blockCurrentPublishErrors[this.templateBlockScope.usageId];

					return uniqueHintTexts((error?.errors ?? [])
						.filter((entry) => entry.innerActivityName === block.activity?.Name)
						.map((entry) => getBlockErrorHintText(entry)));
				}

				return this.blockCurrentPublishErrorMessages[block.id] ?? [];
			};
		},
		isWriteLocked(): boolean
		{
			return this.isViewMode || this.isVersionViewMode || !this.canViewVersions || this.isBusy;
		},
		isReadOnlySurface: (state): boolean => state.isViewMode || state.isVersionViewMode,
		// What the settings forms of the nodes are built against in the view; null outside of it.
		viewTemplateId(state): ?number
		{
			return state.isViewMode ? state.templateId : null;
		},
		// The restore of a version writes the template, so a session that may not write must not reach it.
		// isWriteLocked itself does not fit: the version view is where a restore is started from, and it is
		// part of that lock. The same getter gates the button of the bar and the item of the history
		// dialog, so nothing the store is going to refuse is offered to be pressed.
		canRestoreVersion(state): boolean
		{
			return !state.isEditorReadonly
				&& !state.isViewMode
				&& !this.isBusy
				&& !state.isRestoreInProgress
				&& !state.isVersionViewTransitionInProgress
			;
		},
		// Derived, never written: a terminal verdict outranks the reversible one, so a template
		// deleted while somebody else was editing it still tells the person what really happened.
		editorLockReason(state): ?string
		{
			if (state.terminalLockReason !== null)
			{
				return state.terminalLockReason;
			}

			return this.isBusy ? EDITOR_LOCK_REASONS.TEMPLATE_BUSY : null;
		},
		// The offer of the takeover, read by both entries into it: the centre of the busy overlay and the
		// item of the menu of the header. An administrator of the portal over a living lease of somebody
		// else, and never over a terminal verdict the move could only run into. A gate of the display and
		// not of the rights: whose lease may be taken away is answered by the server.
		canOfferTemplateTakeover(state): boolean
		{
			return state.busyLock !== null
				&& state.terminalLockReason === null
				&& !state.isVersionViewMode
				&& !state.isVersionViewTransitionInProgress
				&& isPortalAdmin()
			;
		},
		scopeBlocks(state): Array<Block>
		{
			return state.templateBlockScope
				? useTemplateBlocksStore().getDefinition(state.templateBlockScope.definitionId)?.blocks ?? []
				: state.blocks;
		},
		scopeConnections(state): Array<Connection>
		{
			return state.templateBlockScope
				? useTemplateBlocksStore().getDefinition(state.templateBlockScope.definitionId)?.connections ?? []
				: state.connections;
		},
		ancestorBlocks(state): Array<Block>
		{
			if (!state.templateBlockScope)
			{
				return state.blocks;
			}

			const pseudo = useTemplateBlocksStore().buildInputPseudoBlock(state.templateBlockScope.definitionId);

			return pseudo ? [...this.scopeBlocks, pseudo] : this.scopeBlocks;
		},
		// The revision may be unknown: without the edit lock the draft is written in place under the same one.
		hasUnchangedTestRunCanvas(state): boolean
		{
			const baseline = state.testRunCanvasBaseline;

			return baseline !== null
				&& state.draftId > 0
				&& !state.hasSkippedAgentGraph
				&& baseline.draftId === state.draftId
				&& baseline.draftRevision === state.draftRevision
				&& baseline.signature === testRunCanvasSignature(state)
			;
		},
		testRunCanvasGeneration(state): number | null
		{
			return state.testRunCanvasBaseline?.generation ?? null;
		},
		diagramData(state): DiagramData
		{
			return {
				templateId: state.templateId,
				draftId: state.draftId,
				documentType: state.documentType,
				documentTypeSigned: state.documentTypeSigned,
				companyName: state.companyName,
				template: state.template,
				blocks: state.blocks,
				connections: state.connections,
				templateBlocks: useTemplateBlocksStore().definitions,
				isOnline: this.isOnline,
				blockCurrentTimestamps: state.blockCurrentTimestamps,
				blockSavedTimestamps: state.blockSavedTimestamps,
				connectionCurrentTimestamps: state.connectionCurrentTimestamps,
				connectionSavedTimestamps: state.connectionSavedTimestamps,
			};
		},
		// Boolean facade over saveStatus for the existing header component and for the
		// draft payload field of the same name.
		isOnline(state): boolean
		{
			return state.saveStatus !== SAVE_STATUSES.ERROR;
		},
		contentBlockScope(state): { [string]: { [string]: string } }
		{
			return buildContentBlockScope(state.blocks, useCatalogStore().contentBlockProducers);
		},
		// The canvas carries something the published version does not, so a reload of the diagram data
		// would replace it.
		hasUnpublishedChanges(state): boolean
		{
			return isTimestampMapChanged(state.blockCurrentTimestamps, state.blockSavedTimestamps)
				|| isTimestampMapChanged(state.connectionCurrentTimestamps, state.connectionSavedTimestamps)
			;
		},
		// A pilot version is stored beside the row of the template, so a template that was never saved
		// has nothing to store it beside: the server refuses such a publication as a template that does
		// not exist, and the editor would read that refusal as a deleted template and lock itself.
		canPublishToPilotAudience(state): boolean
		{
			return state.isPilotFeatureAvailable && state.templateId > 0;
		},
		// A template that was never saved has started nothing, so the mode has nothing to stop: the server
		// schedules no job for such a publication and asks for the confirmation of the stop all the same.
		// Offering the mode there would take the consent of the author to an irreversible operation that
		// provably will not happen.
		canPublishStoppingRunningProcesses(state): boolean
		{
			return state.templateId > 0;
		},
		// The journaling is stored by the id of the template, so a template that was never saved has
		// nothing to switch it for. The right is the one of the publication, as in the settings of the
		// old editor.
		canToggleTemplateTracking(state): boolean
		{
			return state.templateTracking.isRestricted
				&& state.canPublish
				&& !this.isWriteLocked
				&& state.templateId > 0
			;
		},
		// The nodes to review as the scheme holds them now: one deleted by the user right after the
		// insertion drops out here instead of being cleaned out of the map at every place a node can
		// be removed from. The ids of the scheme are gathered once per recalculation, because a scan
		// per node of the fragment reads every block of the scheme through the reactive proxy again,
		// and the getter is recalculated on every node added or removed while the warning is open.
		fragmentReviewBlockIds(): Array<BlockId>
		{
			const blockIdsOnScheme = new Set(this.blocks.map((block) => block.id));

			return this.fragmentReviewNodeIds.filter((nodeId) => blockIdsOnScheme.has(nodeId));
		},
	},
	actions:
	{
		initEventListeners(): void
		{
			EventEmitter.subscribe(
				'Bizproc:onConstantsUpdated',
				this.updateTemplateConstants.bind(this),
			);
		},
		enterTemplateBlockScope(definitionId: string, usageId: string): void
		{
			this.templateBlockScope = { definitionId, usageId };
		},
		exitTemplateBlockScope(): void
		{
			this.templateBlockScope = null;
		},
		// The definition of the open scope when it holds the node, null otherwise: a node of the outer
		// graph whose settings answer after the scope was entered still goes to the outer graph.
		findScopeDefinitionOf(blockId: BlockId): ?Object
		{
			if (!this.templateBlockScope)
			{
				return null;
			}

			const definition = useTemplateBlocksStore().getDefinition(this.templateBlockScope.definitionId);

			return definition?.blocks.some((block) => block.id === blockId) ? definition : null;
		},
		isScopeBlock(blockId: BlockId): boolean
		{
			return this.findScopeDefinitionOf(blockId) !== null;
		},
		// Where a settings form finds its node when it opens: the definition of the open scope, or null for
		// the root graph. The writes and the rollback of the form go there even after the scope is left.
		// A block from the canvas may be its view copy shifted by the offset: the node kept is the one of the
		// model behind it, the one resolveOriginalNode compares with.
		captureNodeIdentity(definitionId, blockId, node = null)
		{
			const definition = definitionId === null
				? null : useTemplateBlocksStore().getDefinition(definitionId);

			return captureNodeIdentity(
				definitionId,
				blockId,
				node ? modelBlockOf(node) : this.graphBlocksOf(definitionId).find((block) => block.id === blockId),
				definition,
			);
		},
		resolveOriginalNode(identity)
		{
			return resolveOriginalNode(identity, (definitionId) => ({
				definition: definitionId === null ? null : useTemplateBlocksStore().getDefinition(definitionId),
				blocks: this.graphBlocksOf(definitionId),
			}));
		},
		requireOriginalNode(identity)
		{
			const block = this.resolveOriginalNode(identity);
			if (!block)
			{
				throw createLostFormNodeError();
			}

			return block;
		},
		updateOriginalNodeId(identity, newId)
		{
			const block = this.requireOriginalNode(identity);
			this.updateBlockId(block.id, newId, identity.definitionId, identity);
		},
		nodeDefinitionIdOf(blockId: BlockId): ?string
		{
			return this.findScopeDefinitionOf(blockId)?.id ?? null;
		},
		// The definition holding the node a write is about. A form passes the one it remembered (null for
		// the root graph); without it (undefined) the open scope decides.
		resolveNodeDefinition(blockId: BlockId, definitionId: ?string = undefined): ?Object
		{
			if (definitionId === undefined)
			{
				return this.findScopeDefinitionOf(blockId);
			}

			const definition = Type.isStringFilled(definitionId)
				? useTemplateBlocksStore().getDefinition(definitionId)
				: null
			;

			return definition?.blocks.some((block) => block.id === blockId) ? definition : null;
		},
		graphBlocksOf(definitionId: ?string = undefined): Array<Block>
		{
			if (definitionId === undefined)
			{
				return this.scopeBlocks;
			}

			return Type.isStringFilled(definitionId)
				? useTemplateBlocksStore().getDefinition(definitionId)?.blocks ?? []
				: this.blocks
			;
		},
		graphConnectionsOf(definitionId: ?string = undefined): Array<Connection>
		{
			if (definitionId === undefined)
			{
				return this.scopeConnections;
			}

			return Type.isStringFilled(definitionId)
				? useTemplateBlocksStore().getDefinition(definitionId)?.connections ?? []
				: this.connections
			;
		},
		touchTemplateBlockUsages(definitionId: string, guard = null): void
		{
			for (const usage of this.blocks)
			{
				if (isUsageOf(usage, definitionId))
				{
					guard?.();
					this.setBlockCurrentTimestamp(usage);
				}
			}
		},
		setScopeConnections(connections: Array<Connection>, definitionId: ?string = undefined): void
		{
			const graphDefinitionId = definitionId === undefined
				? this.templateBlockScope?.definitionId
				: definitionId
			;
			if (Type.isStringFilled(graphDefinitionId))
			{
				this.applyTemplateBlockEdit(this.prepareTemplateBlockEdit(graphDefinitionId, (after) => {
					Object.assign(after, { connections: Runtime.clone(connections) });
				}));

				return;
			}

			this.setConnections(connections);
		},
		prepareTemplateBlockEdit(definitionId: string, change): ?Object
		{
			return useTemplateBlocksStore().prepareEdit(
				definitionId,
				change,
				this.diagramData,
				this.confirmedEditSnapshot,
			);
		},
		// A group move reports every moved node with the whole list, so a guarded edit per report would
		// process the definition once per node. True when the geometry changed, false when nothing did,
		// null when the report changes more than the geometry and needs the guarded edit.
		applyTemplateBlockGeometry(definitionId: string, blocks: Array<Block>): ?boolean
		{
			const changed = this.isWriteLocked ? null : useTemplateBlocksStore().applyGeometry(definitionId, blocks);
			if (changed !== null)
			{
				this.reportTemplateBlockEditIssues([]);
			}

			if (changed)
			{
				this.touchTemplateBlockUsages(definitionId);
			}

			return changed;
		},
		applyTemplateBlockEdit(candidate): boolean
		{
			if (!candidate)
			{
				return false;
			}

			if (JSON.stringify(useTemplateBlocksStore().getDefinition(candidate.definitionId))
				!== JSON.stringify(candidate.before))
			{
				this.reportTemplateBlockEditIssues([{
					code: 'TEMPLATE_BLOCK_STALE',
					message: Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_STALE'),
				}]);

				return false;
			}

			const guarded = this.prepareTemplateBlockEdit(candidate.definitionId, (after) => {
				Object.assign(after, Runtime.clone(candidate.after));
			});
			this.reportTemplateBlockEditIssues(guarded?.issues ?? []);
			if (this.isWriteLocked || !guarded || guarded.issues.length > 0)
			{
				return false;
			}

			if (JSON.stringify(guarded.before) === JSON.stringify(guarded.after))
			{
				return true;
			}

			if (!useTemplateBlocksStore().applyEdit(guarded, this.blocks))
			{
				return false;
			}

			this.touchTemplateBlockUsages(guarded.definitionId);

			return true;
		},
		formatTemplateBlockEditIssue(issue, definitionId = null): string
		{
			const definition = useTemplateBlocksStore().getDefinition(
				issue.definitionId ?? issue.templateBlockId ?? definitionId ?? this.templateBlockScope?.definitionId,
			);
			const [kind, fieldId] = (issue.parameter ?? '').split('.');
			const elementId = issue.fieldId ?? issue.portId ?? fieldId;
			const collection = definition?.contract[kind || issue.kind];
			const element = Array.isArray(collection)
				? collection.find(({ Id }) => Id === elementId)
				: collection?.[elementId];
			const elementName = element?.Name ?? element?.Title ?? elementId;
			const activities = [];
			const collect = (items) => {
				for (const activity of items ?? [])
				{
					activities.push(activity);
					collect(activity.Children);
				}
			};
			collect(this.blocks.map(({ activity }) => activity).filter(Boolean));
			collect(definition?.blocks.map(({ activity }) => activity).filter(Boolean));
			const ownerLabels = { usageId: new Map(), activityName: new Map() };
			const ownerTitle = (id) => id && (activities.find(({ Name }) => Name === id)?.Properties?.Title || id);
			for (const dependency of issue.dependencies ?? [])
			{
				for (const [key, labels] of Object.entries(ownerLabels))
				{
					const id = dependency[key];
					if (id)
					{
						const title = ownerTitle(id);
						const ids = labels.get(title) ?? new Set();
						ids.add(id);
						labels.set(title, ids);
					}
				}
			}

			const ownerName = (key, id) => {
				const title = ownerTitle(id);

				return ownerLabels[key].get(title)?.size > 1 ? `${title} (${id})` : title;
			};
			const addresses = (issue.dependencies ?? []).map((dependency) => {
				const values = {
					NAME: elementName,
					USAGE: ownerName('usageId', dependency.usageId),
					ACTIVITY: ownerName('activityName', dependency.activityName),
					FIELD: dependency.parameter || dependency.fieldId,
				};
				const template = Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_DEPENDENCY_ADDRESS') ?? '';

				return template.split(' · ').filter((part) => {
					const token = /#(NAME|USAGE|ACTIVITY|FIELD)#/.exec(part)?.[1];

					return token && values[token];
				}).map((part) => part.replaceAll(
					/#(NAME|USAGE|ACTIVITY|FIELD)#/g,
					(match, token) => values[token],
				)).join(' · ');
			});
			const address = [...new Set(addresses.filter(Boolean))].join('; ')
				|| [issue.activityName, issue.parameter].filter(Boolean).join(' · ');

			return [issue.message, address].filter(Boolean).join(' · ');
		},
		reportTemplateBlockEditIssues(issues): void
		{
			this.templateBlockEditIssues = issues;
			if (issues.length > 0)
			{
				const messages = [...new Set(issues.map((issue) => {
					const address = this.formatTemplateBlockEditIssue(issue);
					if (['TEMPLATE_BLOCK_DEPENDENCY', 'TemplateBlockDependency'].includes(issue.code))
					{
						const message = Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_DEPENDENCIES');

						return [message, address].filter(Boolean).join('. ');
					}

					return address;
				}))].join(', ');
				UI.Notification.Center.notify({ content: Text.encode(messages) });
			}
		},
		normalizeTemplateBlockEndpoints(definition, blockId, releasedPortIds = []): void
		{
			for (const [key, endsKey, types] of [
				['ControlInputs', 'Targets', [PORT_TYPES.input, PORT_TYPES.inputRelation]],
				['ControlOutputs', 'Sources', [PORT_TYPES.output, PORT_TYPES.outputRelation]],
			])
			{
				for (const port of definition.contract[key] ?? [])
				{
					port[endsKey] = port[endsKey].filter((endpoint) => {
						return definition.blocks.some((block) => (block.ports ?? []).some((innerPort) => {
							return endpoint === `${block.activity?.Name ?? block.id}:${innerPort.id}`
								&& types.includes(innerPort.type);
						})) && !releasedPortIds.some((id) => endpoint === `${blockId}:${id}`);
					});
				}
			}
		},
		applyTemplateBlockSettings(
			blockId,
			activity,
			ports,
			definitionId,
			releasedPortIds = [],
			connectionDeletions = [],
		): boolean
		{
			const definition = this.resolveNodeDefinition(blockId, definitionId);
			if (!definition)
			{
				return false;
			}

			// A deactivated AUX port stays on the node but is not released, so its connection is dropped by id.
			const detachedPortIds = [...releasedPortIds, ...connectionDeletions];
			const candidate = this.prepareTemplateBlockEdit(definition.id, (after) => {
				const block = after.blocks.find(({ id }) => id === blockId);
				block.activity = Runtime.clone(activity);
				block.ports = Runtime.clone(ports);
				Object.assign(after, {
					connections: after.connections.filter((connection) => {
						return !detachedPortIds.some((id) => (connection.sourceBlockId === blockId
						&& connection.sourcePortId === id) || (connection.targetBlockId === blockId
						&& connection.targetPortId === id));
					}),
				});
				this.normalizeTemplateBlockEndpoints(after, blockId, releasedPortIds);
			});

			if (!this.applyTemplateBlockEdit(candidate))
			{
				return false;
			}
			const usageIds = this.blocks.filter((usage) => isUsageOf(usage, definition.id)).map(({ id }) => id);
			this.removePublishErrorEntries(usageIds, (entry) => entry.innerActivityName === blockId);

			return true;
		},
		syncTemplateBlockContract(
			blockId: BlockId,
			definitionId: ?string = undefined,
			releasedPortIds: Array<PortId> = [],
			identity = null,
		): boolean
		{
			const definition = this.resolveNodeDefinition(blockId, definitionId);
			if (!definition)
			{
				return false;
			}

			if (identity)
			{
				this.requireOriginalNode(identity);
			}

			return this.applyTemplateBlockEdit(this.prepareTemplateBlockEdit(definition.id, (after) => {
				this.normalizeTemplateBlockEndpoints(after, blockId, releasedPortIds);
			}));
		},
		// The control outputs of the open scope that lead out of the block from the port of an inner node.
		controlOutputIdsOfInnerPort(blockId: BlockId, portId: PortId): Array<string>
		{
			const source = `${blockId}:${portId}`;

			return (this.findScopeDefinitionOf(blockId)?.contract.ControlOutputs ?? [])
				.filter((port) => (port.Sources ?? []).includes(source))
				.map((port) => port.Id)
			;
		},
		// The usages a branch continues in from the port of an inner node: it leaves the block through a
		// control output, so the inner graph of the scope does not hold it.
		usagesBranchingFromInnerPort(blockId: BlockId, portId: PortId): Array<BlockId>
		{
			const outputIds = this.controlOutputIdsOfInnerPort(blockId, portId);
			if (outputIds.length === 0)
			{
				return [];
			}

			const definitionId = this.templateBlockScope.definitionId;

			return this.blocks
				.filter((usage) => isUsageOf(usage, definitionId) && this.connections.some((connection) => {
					return connection.sourceBlockId === usage.id && outputIds.includes(connection.sourcePortId);
				}))
				.map((usage) => usage.id)
			;
		},
		getBlockAncestors(block: Block): Array<Block>
		{
			const inputs = this.getInputConnections(block);

			return inputs.map(
				(connection) => this.ancestorBlocks.find((b) => b.id === connection.sourceBlockId),
			);
		},
		getBlockAncestorsByInputPortId(block: Block, portId: PortId): Array<Block>
		{
			return this.getInputConnections(block)
				.filter((connection) => connection.targetPortId === portId)
				.map((connection) => this.ancestorBlocks.find((b) => b.id === connection.sourceBlockId))
			;
		},
		getInputConnections(block: Block): Array<Connection>
		{
			const connections = this.scopeConnections.filter((connection) => connection.targetBlockId === block.id);
			if (!this.templateBlockScope)
			{
				return connections;
			}

			const definition = useTemplateBlocksStore().getDefinition(this.templateBlockScope.definitionId);
			for (const input of definition?.contract.ControlInputs ?? [])
			{
				for (const target of input.Targets)
				{
					const [targetBlockId, targetPortId] = target.split(':');
					if (targetBlockId === block.id)
					{
						connections.push({
							id: `TemplateBlockInput_${input.Id}_${target}`,
							sourceBlockId: 'TemplateBlockInput',
							sourcePortId: 'o0',
							targetBlockId,
							targetPortId,
						});
					}
				}
			}

			return connections;
		},
		getAllBlockAncestors(
			block: Block,
			targetPortId: ?PortId,
		): Array<{ block: Block, connections: { [PortId]: PortId[] }, distance: number }>
		{
			const ancestors = new Map();
			const blocksById = new Map(this.ancestorBlocks.map((ancestor) => [ancestor.id, ancestor]));
			const inputs = this.getInputConnections(block)
				.filter((connection) => !targetPortId || connection.targetPortId === targetPortId);
			const queue = inputs.map((connection) => ({
				connection, targetInputs: [connection.targetPortId], distance: 1,
			}));
			let position = 0;
			while (position < queue.length)
			{
				const { connection, targetInputs, distance } = queue[position++];
				const source = blocksById.get(connection.sourceBlockId);
				if (!source || source.id === block.id)
				{
					continue;
				}

				// Breadth-first discovery retains the shortest distance; only new inputs travel upstream.
				if (!ancestors.has(source.id))
				{
					ancestors.set(source.id, { block: source, connections: {}, distance });
				}

				const ancestor = ancestors.get(source.id);
				const knownInputs = new Set(ancestor.connections[connection.sourcePortId] ?? []);
				const newInputs = [...new Set(targetInputs)].filter((id) => !knownInputs.has(id));
				if (newInputs.length === 0)
				{
					continue;
				}

				ancestor.connections[connection.sourcePortId] = [...knownInputs, ...newInputs];
				this.getInputConnections(source).forEach((input) => {
					queue.push({ connection: input, targetInputs: newInputs, distance: distance + 1 });
				});
			}

			return [...ancestors.values()];
		},
		async refreshDiagramData(
			params: {
				templateId: Number,
				documentType: ?Array,
				startTrigger: ?string,
			},
			isCurrent: () => boolean = () => true,
		): Promise<boolean>
		{
			if (this.isViewMode)
			{
				return this.refreshViewDiagramData(params.templateId, isCurrent);
			}

			let diagramData = null;
			try
			{
				diagramData = await editorAPI.getDiagramData(params);
			}
			catch (error)
			{
				if (!isCurrent())
				{
					return false;
				}

				// Only a confirmed TEMPLATE_NOT_FOUND code surfaces the "template
				// deleted" state; any other failure (network, unknown code) stays a
				// generic error handled by the caller.
				if (getErrorCode(error) === TEMPLATE_NOT_FOUND_ERROR_CODE)
				{
					this.isTemplateNotFound = true;
					// Nothing can be saved into a template that is not there, so the header
					// must not open the session with "Saved".
					this.saveStatus = SAVE_STATUSES.ERROR;

					return true;
				}

				throw error;
			}

			if (!isCurrent())
			{
				return false;
			}

			this.isTemplateNotFound = false;
			this.setTemplateId(diagramData?.templateId ?? 0);
			this.canPublish = diagramData?.canPublish ?? false;
			this.setTemplateTracking(diagramData?.templateTracking);
			this.journalUrl = Type.isStringFilled(diagramData?.journalUrl) ? diagramData.journalUrl : null;
			// copilotOptions is not re-read here on purpose: the AI settings come with the screen
			// props at bootstrap and are not part of the diagram payload, so there is nothing to
			// pick up from this response.
			this.canUndoRestore = diagramData?.canUndoRestore === true;
			// The pilot may have been published, changed or stopped in another tab, so every load
			// rewrites the state instead of filling it once.
			this.setPilotState(diagramData?.pilot);
			// The mode of publication follows the pilot in force. Without the feature the menu has no
			// item to leave that mode with, so it is never entered.
			this.followPublishedMode(this.isPilotFeatureAvailable && this.pilot.hasPilot);
			this.draftId = diagramData?.draftId ?? 0;
			// The load answer is the main source of the revision: a tab that has just loaded the
			// diagram — on opening or after a reload that follows a refused write — would otherwise
			// keep writing without one.
			this.draftRevision = diagramData?.draftRevision ?? 0;
			// A known save time is not a save made in this session, so saveStatus stays as it is.
			this.lastSavedAt = toSavedAtMs(diagramData?.draftSavedAt);
			this.companyName = diagramData?.companyName ?? '';
			this.serverTimeZone = toServerTimeZone(diagramData?.serverTimeZone);
			this.documentType = diagramData?.documentType ?? [];
			this.documentTypeSigned = diagramData?.documentTypeSigned ?? '';
			this.template = diagramData?.template ?? {};
			this.blocks = withLegacyPoolHeaderAdopted(diagramData?.blocks ?? []);
			this.canvasBlockOffsetY = getCanvasBlockOffset(this.blocks);
			this.connections = diagramData?.connections ?? [];
			this.setTemplateBlockDefinitions(diagramData?.templateBlocks);
			this.confirmedEditSnapshot = Runtime.clone(this.diagramData);

			// The maps are replaced and never added to: a reload brings another graph, and the keys of the
			// previous one would stay behind. Their layers are compared as a whole, so a leftover key reads
			// as a change the canvas holds and the editor would report changes that were never made. The
			// data is loaded anew by handlePilotGone() among others - the first reload the editor does.
			const now = Date.now();
			const blockCurrentTimestamps = {};
			const blockSavedTimestamps = {};
			const connectionCurrentTimestamps = {};
			const connectionSavedTimestamps = {};

			for (const block of this.blocks)
			{
				blockCurrentTimestamps[block.id] = block.node.updated ?? now;
			}

			for (const block of diagramData?.publishedBlocks ?? [])
			{
				blockSavedTimestamps[block.id] = block.node.published ?? now;
			}

			for (const connection of this.connections)
			{
				connectionCurrentTimestamps[connection.id] = connection.createdAt ?? now;
			}

			for (const connection of diagramData?.publishedConnection ?? [])
			{
				connectionSavedTimestamps[connection.id] = connection.createdAt ?? now;
			}

			this.blockCurrentTimestamps = blockCurrentTimestamps;
			this.blockSavedTimestamps = blockSavedTimestamps;
			this.connectionCurrentTimestamps = connectionCurrentTimestamps;
			this.connectionSavedTimestamps = connectionSavedTimestamps;

			this.applyTemplateLock(diagramData?.lock ?? null);
			this.hasLoadedDiagram = true;
			this.rememberTestRunCanvas();
			// The graph on the screen has just been replaced, so the fragment the last warning points
			// at is not on it any more.
			this.clearFragmentInsertOutcome();
			// Every read of the graph from the server lands here — the first load, a reload, the pilot
			// that went away, the pilot that was stopped — so what was built on the previous graph is
			// dropped in one place instead of at each of the callers.
			this.graphRevision++;
			// The last run values were read against the graph that has just gone.
			useNodeDataInspectorStore().resetLastValues();
			EventEmitter.emit(DIAGRAM_EVENTS.GRAPH_REPLACED);

			return true;
		},
		// The reference scheme of a system template, read the way it is stored: there is no draft, pilot,
		// lease or restore backup of it to pick up, and what is on the canvas is the published version.
		async refreshViewDiagramData(templateId: number, isCurrent: () => boolean): Promise<boolean>
		{
			const viewData = await editorAPI.getViewDiagramData({ templateId });
			if (!isCurrent())
			{
				return false;
			}

			this.isTemplateNotFound = false;
			this.templateId = viewData?.templateId ?? 0;
			this.canPublish = false;
			this.canUndoRestore = false;
			this.setTemplateTracking(null);
			this.journalUrl = null;
			this.setPilotState(null);
			this.templatePublishStatus = TEMPLATE_PUBLISH_STATUSES.MAIN;
			this.draftId = 0;
			this.draftRevision = 0;
			this.lastSavedAt = null;
			this.companyName = '';
			this.serverTimeZone = toServerTimeZone(viewData?.serverTimeZone);
			this.documentType = viewData?.documentType ?? [];
			this.documentTypeSigned = viewData?.documentTypeSigned ?? '';
			this.template = viewData?.template ?? {};
			this.blocks = withLegacyPoolHeaderAdopted(viewData?.blocks ?? []);
			this.canvasBlockOffsetY = getCanvasBlockOffset(this.blocks);
			this.connections = viewData?.connections ?? [];
			this.setTemplateBlockDefinitions(viewData?.templateBlocks);
			this.viewVersionLabel = Type.isStringFilled(viewData?.versionLabel) ? viewData.versionLabel : null;

			const now = Date.now();
			const blockTimestamps = Object.fromEntries(
				this.blocks.map((block) => [block.id, block.node?.updated ?? now]),
			);
			const connectionTimestamps = Object.fromEntries(
				this.connections.map((connection) => [connection.id, connection.createdAt ?? now]),
			);
			this.blockCurrentTimestamps = blockTimestamps;
			this.blockSavedTimestamps = { ...blockTimestamps };
			this.connectionCurrentTimestamps = connectionTimestamps;
			this.connectionSavedTimestamps = { ...connectionTimestamps };

			this.hasLoadedDiagram = true;
			this.clearFragmentInsertOutcome();
			this.graphRevision++;
			// The last run values were read against the graph that has just gone.
			useNodeDataInspectorStore().resetLastValues();
			EventEmitter.emit(DIAGRAM_EVENTS.GRAPH_REPLACED);

			return true;
		},
		// The owner of the lease travels with the schema, so opening a template somebody else is editing
		// goes straight into reading - without it the person would learn of the lease only from a change
		// of their own that got lost. An expired lease never reaches the client, so no deadline is judged
		// here by the clock of the browser — and the renewal judges none either: it counts the time passed
		// since the answer arrived. The same branch runs on every reload of the schema, and it is the only
		// way out of the reading mode.
		applyTemplateLock(lock: mixed): void
		{
			// The lock arrives together with the schema, so by now the canvas carries the graph of the
			// server: whatever the event of the agent brought earlier has been read again with it.
			this.hasSkippedAgentGraph = false;

			if (lock !== null && lock.isMine !== true)
			{
				// Nothing is reported here: opening a schema somebody else holds takes no change away,
				// and the bar that appears with it already says what may be done with the template.
				this.enterBusy(toTemplateLockOwner(lock), BUSY_ENTRY_REASONS.SCHEMA_LOAD);

				return;
			}

			if (lock !== null)
			{
				// A lease of this session that outlived a reload of the page is picked up here: left
				// unclaimed it would be renewed by nobody, released by nobody and invisible to the person
				// holding it.
				this.applyOwnLease(lock);
			}
			else if (this.hasLease)
			{
				// Nobody holds the template, so the lease this session remembers is gone: it ran out, or an
				// administrator released it. Kept, it would let the writes go without taking a lease first
				// and would offer the release of a lease that no longer exists.
				this.hasLease = false;
				this.forgetLease();
			}

			if (this.isBusy)
			{
				this.leaveBusy();
			}
		},
		getDeleteHandlerForBlockType(blockType: string): ?Function
		{
			if (blockType === BLOCK_TYPES.SetupTemplateActivity)
			{
				return this.handleDeletingConstants;
			}

			return null;
		},
		getSetupConstantIdsFromBlock(block: Block): string[]
		{
			const rawConstants = block.activity?.Properties?.blocks;

			return parseItemsFromBlocksJson(rawConstants)
				.filter((item) => item?.itemType === 'constant')
				.map((item) => item.id)
				.filter((constantId) => Type.isStringFilled(constantId))
			;
		},
		isConstantUsedBySetupBlocks(constantId: string, blocks: Block[]): boolean
		{
			return blocks.some((block: Block): boolean => {
				if (block.activity?.Type !== BLOCK_TYPES.SetupTemplateActivity)
				{
					return false;
				}

				return this.getSetupConstantIdsFromBlock(block).includes(constantId);
			});
		},
		handleDeletingConstants(block: Block, activeBlocks: Block[]): void
		{
			const constants = this.template?.CONSTANTS;

			if (!constants)
			{
				return;
			}

			this.getSetupConstantIdsFromBlock(block)
				.filter((constantId: string): boolean => constantId in constants)
				.forEach((constantId: string): void => {
					if (!this.isConstantUsedBySetupBlocks(constantId, activeBlocks))
					{
						delete constants[constantId];
					}
				});
		},
		handleDeletingBlocks(blocks: Block[], activeBlocks: Block[]): void
		{
			blocks.forEach((block: Block): void => {
				const handler = this.getDeleteHandlerForBlockType(block.activity?.Type);
				if (handler)
				{
					handler.call(this, block, activeBlocks);
				}
			});
		},
		deleteConnectionByBlockIdAndPortId(blockId, portId, definitionId: ?string = undefined): void
		{
			const definition = this.resolveNodeDefinition(blockId, definitionId);
			if (definition)
			{
				this.applyTemplateBlockEdit(this.prepareTemplateBlockEdit(definition.id, (after) => {
					Object.assign(after, {
						connections: withoutPortConnections(after.connections, blockId, portId),
					});
				}));

				return;
			}

			if (Type.isStringFilled(definitionId))
			{
				return;
			}

			this.connections = withoutPortConnections(this.connections, blockId, portId);
		},
		deleteBlockById(blockId): ?boolean
		{
			const definition = this.findScopeDefinitionOf(blockId);
			if (definition)
			{
				return this.applyTemplateBlockEdit(this.prepareTemplateBlockEdit(definition.id, (after) => {
					Object.assign(after, { blocks: after.blocks.filter(({ id }) => id !== blockId) });
					Object.assign(after, {
						connections: after.connections.filter((connection) => {
							return connection.sourceBlockId !== blockId && connection.targetBlockId !== blockId;
						}),
					});
					this.normalizeTemplateBlockEndpoints(after, blockId);
				}));
			}

			const blockIndex = this.blocks.findIndex((block) => block.id === blockId);

			if (blockIndex === -1)
			{
				return false;
			}

			const blockToDelete = this.blocks[blockIndex];
			const blockType = blockToDelete.activity?.Type;

			const handler = this.getDeleteHandlerForBlockType(blockType);
			const activeBlocks = this.blocks.filter((block: Block): boolean => block.id !== blockId);

			if (handler)
			{
				handler.call(this, blockToDelete, activeBlocks);
			}
			const ports: Array<Port> = Type.isArray(blockToDelete.ports) ? blockToDelete.ports : [];
			ports.forEach((port: Port): void => {
				this.deleteConnectionByBlockIdAndPortId(blockId, port.id);
			});

			this.blocks = withoutLaneActivities(activeBlocks, new Set([blockId]));
			delete this.blockCurrentTimestamps[blockId];

			return true;
		},
		setBlockCurrentTimestamp(block: Block): void
		{
			this.blockCurrentTimestamps[block.id] = Date.now();
		},
		setConnectionCurrentTimestamp(connectionId: string): void
		{
			this.connectionCurrentTimestamps[connectionId] = Date.now();
		},
		updateBlockActivityField(
			id: string,
			activity: ActivityData,
			definitionId: ?string = undefined,
			identity = null,
		): void
		{
			const guard = identity ? () => this.requireOriginalNode(identity) : null;
			const definition = this.resolveNodeDefinition(id, definitionId);
			if (definition)
			{
				guard?.();
				if (!this.applyTemplateBlockEdit(this.prepareTemplateBlockEdit(definition.id, (after) => {
					Object.assign(after.blocks.find((block) => block.id === id), { activity: Runtime.clone(activity) });
				})))
				{
					return;
				}
				guard?.();

				this.touchTemplateBlockUsages(definition.id, guard);
				const usageIds = this.blocks
					.filter((usage) => isUsageOf(usage, definition.id))
					.map((usage) => usage.id)
				;
				guard?.();

				this.removePublishErrorEntries(usageIds, (entry) => entry.innerActivityName === id);

				return;
			}

			if (Type.isStringFilled(definitionId))
			{
				throw createLostFormNodeError();
			}

			const block = this.blocks.find((b) => b.id === id);
			if (block)
			{
				guard?.();
				block.activity = activity;
				guard?.();

				this.updateBlockTimestamp(block);
			}

			guard?.();

			this.clearBlockErrorStatus(id);
		},
		setBlockOutputVisibility(blockId: BlockId, next): boolean
		{
			if (this.isWriteLocked)
			{
				return false;
			}

			const definition = this.resolveNodeDefinition(blockId);
			const graphBlocks = definition ? definition.blocks : this.blocks;
			const index = graphBlocks.findIndex((block) => block.id === blockId);
			if (index === -1)
			{
				return false;
			}

			const block = graphBlocks[index];
			const normalized = setOutputsSelected(next, [], true);
			const ids = (state) => setOutputsSelected(state, [], true).excluded.map((key) => getOutputKeyId(key)).sort();
			if (JSON.stringify(ids(block.node?.outputVisibility)) === JSON.stringify(ids(normalized)))
			{
				return false;
			}

			if (definition)
			{
				useTemplateBlocksStore().setInnerOutputVisibility(definition.id, blockId, normalized);
				this.touchTemplateBlockUsages(definition.id);

				return true;
			}

			block.node = { ...block.node, outputVisibility: normalized };
			this.updateBlockTimestamp(block);

			return true;
		},
		updateBlockId(oldId: string, newId: string, definitionId: ?string = undefined, identity = null): void
		{
			const guard = identity ? () => this.requireOriginalNode(identity) : null;
			// The names of inner nodes are derived from them for every usage, so a node of a definition
			// keeps its id.
			if (oldId === newId || this.resolveNodeDefinition(oldId, definitionId) || Type.isString(definitionId))
			{
				return;
			}

			const historyIdentity = getDiagramHistoryIdentity(this);
			historyIdentity.reconcile(this.blocks, this.connections);
			const block = this.blocks.find((b) => b.id === oldId);

			if (block)
			{
				guard?.();
				this.blockCurrentTimestamps[newId] = this.blockCurrentTimestamps[block.id];
				guard?.();
				this.blockSavedTimestamps[newId] = this.blockSavedTimestamps[block.id];

				guard?.();
				delete this.blockCurrentTimestamps[block.id];
				guard?.();
				delete this.blockSavedTimestamps[block.id];

				guard?.();

				block.id = newId;
				advanceNodeIdentity(identity, block, newId);
			}

			guard?.();

			renameLaneActivityInPlace(this.blocks, oldId, newId, guard);

			this.connections.forEach((connection, index) => {
				let updated = false;

				if (connection.sourceBlockId === oldId)
				{
					guard?.();

					this.connections[index].sourceBlockId = newId;
					updated = true;
				}

				if (connection.targetBlockId === oldId)
				{
					guard?.();

					this.connections[index].targetBlockId = newId;
					updated = true;
				}

				if (updated)
				{
					guard?.();

					this.connections[index].id = createConnectionId(this.connections[index]);
				}
			});
			historyIdentity.reconcile(this.blocks, this.connections);
		},
		setBlocks(blocks: Block[]): void
		{
			const nextBlockIds = new Set(blocks.map((block: Block): BlockId => block.id));
			const deletedBlocks = this.blocks.filter((block: Block): boolean => !nextBlockIds.has(block.id));

			this.handleDeletingBlocks(deletedBlocks, blocks);
			// The setter runs for every block of a group update: the lists are walked only when a block goes.
			this.blocks = deletedBlocks.length > 0
				? withoutLaneActivities(blocks, new Set(deletedBlocks.map((block: Block): BlockId => block.id)))
				: blocks
			;
		},
		setTemplateConstants(constants: { [string]: mixed }): void
		{
			this.template.CONSTANTS = JSON.parse(JSON.stringify(constants ?? {}));
		},
		/**
		 * The fields a stock fragment brings into the settings of the process. A field the process
		 * already has keeps its value and is not doubled, whoever created it: only the missing keys are
		 * added, so the insertion never changes what the process already holds.
		 */
		addMissingTemplateConstants(constants: { [key: string]: Object }): Array<string>
		{
			if (!Type.isPlainObject(constants))
			{
				return [];
			}

			const current = Type.isPlainObject(this.template.CONSTANTS) ? this.template.CONSTANTS : {};
			const additions = {};
			for (const [key, declaration] of Object.entries(constants))
			{
				if (!Object.hasOwn(current, key) && !UNSAFE_OBJECT_KEYS.has(key))
				{
					additions[key] = JSON.parse(JSON.stringify(declaration));
				}
			}

			const addedKeys = Object.keys(additions);
			if (addedKeys.length > 0)
			{
				this.template.CONSTANTS = { ...current, ...additions };
			}

			return addedKeys;
		},
		setConnections(connections: []): void
		{
			this.connections = connections;
		},
		applyGraphPublication(publication: DiagramGraphPublication): DiagramGraphPublication
		{
			this.$patch({
				blocks: publication.blocks,
				connections: publication.connections,
				blockCurrentTimestamps: publication.blockCurrentTimestamps,
				connectionCurrentTimestamps: publication.connectionCurrentTimestamps,
			});

			return publication;
		},
		setBlockUnpublished(needBlock: Block)
		{
			const blockIndex = this.blocks.findIndex((block) => block.id === needBlock.id);

			if (blockIndex === -1)
			{
				return;
			}

			this.blocks[blockIndex].node.publicationState = false;
		},
		/**
		 * records the per-subaction list of auto-filled field codes in Node.node.
		 * The key is the stable `construction.id`; an absent key / empty list means all values
		 * are manual. An empty list is never written for a key that does not exist yet, so
		 * plain-opening an old template stays a no-op. New codes are merged
		 * into the existing list; the key carries no runtime semantics.
		 */
		mergeAutoFilledFields(blockId: BlockId, constructionId: string, fields: Array<string>): void
		{
			if (!Type.isStringFilled(blockId) || !Type.isStringFilled(constructionId))
			{
				return;
			}

			const block = this.blocks.find((b) => b.id === blockId);
			if (!block?.node)
			{
				return;
			}

			const currentMap = Type.isPlainObject(block.node.autoFilledFields)
				? block.node.autoFilledFields
				: null;
			const existing = currentMap?.[constructionId] ?? null;

			if (!Type.isArrayFilled(fields) && !existing)
			{
				return;
			}

			if (!currentMap)
			{
				block.node.autoFilledFields = {};
			}

			block.node.autoFilledFields[constructionId] = [...new Set([...(existing ?? []), ...fields])];
		},
		/**
		 * replace-path used by relation-autofill recompute. Unlike
		 * mergeAutoFilledFields (union, apply path), recompute must be able to DROP fields whose
		 * auto-value vanished from the new map, so this overwrites the list outright and
		 * removes the key entirely when it becomes empty (absent key == all values manual).
		 */
		setAutoFilledFields(blockId: BlockId, constructionId: string, fields: Array<string>): void
		{
			if (!Type.isStringFilled(blockId) || !Type.isStringFilled(constructionId))
			{
				return;
			}

			const block = this.blocks.find((b) => b.id === blockId);
			if (!block?.node)
			{
				return;
			}

			const currentMap = Type.isPlainObject(block.node.autoFilledFields)
				? block.node.autoFilledFields
				: null;
			const unique = Type.isArrayFilled(fields) ? [...new Set(fields)] : [];

			if (unique.length === 0)
			{
				if (currentMap && constructionId in currentMap)
				{
					delete currentMap[constructionId];
				}

				return;
			}

			if (!currentMap)
			{
				block.node.autoFilledFields = {};
			}

			block.node.autoFilledFields[constructionId] = unique;
		},
		setPorts(blockId: BlockId, ports: Array<Port>, definitionId: ?string = undefined): void
		{
			const definition = this.resolveNodeDefinition(blockId, definitionId);
			if (definition)
			{
				this.applyTemplateBlockEdit(this.prepareTemplateBlockEdit(definition.id, (after) => {
					Object.assign(after.blocks.find((block) => block.id === blockId), { ports: Runtime.clone(ports) });
					this.normalizeTemplateBlockEndpoints(after, blockId);
				}));

				return;
			}

			if (Type.isStringFilled(definitionId))
			{
				return;
			}

			const block = this.blocks.find((b) => b.id === blockId);
			if (!block)
			{
				return;
			}

			block.ports = ports;
		},
		// Locks the editor after a mutating action came back with a terminal server verdict.
		// Idempotent: shows the toast and flips the flag only once, so repeated actions never
		// stack notifications. The client lock is a UX cue; the real guarantee is the server.
		lockEditor(reason: string, toastMessageId: string): void
		{
			if (this.isEditorReadonly)
			{
				return;
			}

			this.isEditorReadonly = true;
			this.terminalLockReason = reason;
			// The lock is terminal, so the status is terminal too: a save point that swallows
			// the refusal without an exception must not leave "Saved" on the screen. Retiring
			// the current run id keeps a chain that is still in flight from writing markSaved()
			// over this error once its late answer arrives.
			this.saveStatus = SAVE_STATUSES.ERROR;
			this.autosaveRunId++;
			useToastStore().addWarning(Loc.getMessage(toastMessageId) ?? '');
		},
		handleTemplateDeleted(): void
		{
			this.lockEditor(
				EDITOR_LOCK_REASONS.TEMPLATE_DELETED,
				'BIZPROCDESIGNER_EDITOR_TEMPLATE_DELETED_TOAST',
			);
		},
		// A refusal is as terminal as a deleted template: the server does not accept this writer,
		// so more attempts send the same doomed request and the connection is not at fault. The
		// server answers a non-admin with this code for a deleted template as well — it does not
		// reveal which of the two happened — so the wording names both instead of guessing one.
		handleWriteAccessLost(): void
		{
			this.lockEditor(
				EDITOR_LOCK_REASONS.WRITE_ACCESS_LOST,
				'BIZPROCDESIGNER_EDITOR_WRITE_ACCESS_LOST_TOAST',
			);
		},
		// The two refusals the template itself is behind: it is gone, or this session may no longer touch
		// it. No repetition of the request outlives them, unlike a broken connection, and which of the two
		// locks the editor is decided here alone — by the refused write and by the tick that asks who holds
		// the template alike. Returns whether the code was one of them.
		handleTerminalLockCode(code: ?string): boolean
		{
			switch (code)
			{
				case TEMPLATE_NOT_FOUND_ERROR_CODE:
					this.handleTemplateDeleted();

					return true;

				// A non-admin gets this code for a deleted template too — the server hides which one —
				// so both cases end up in the same lock.
				case ACCESS_DENIED_ERROR_CODE:
					this.handleWriteAccessLost();

					return true;

				default:
					return false;
			}
		},
		// The one place where a refused write is read, shared by every write path: the autosave, the
		// publication, the rename and the three version-history actions. Returns whether the server
		// gave a verdict: a false leaves the failure to the caller, so an unknown code and a broken
		// connection still go to the retries the way they did before.
		async handleWriteRejection(error: Error): Promise<boolean>
		{
			const code = getErrorCode(error);
			if (this.handleTerminalLockCode(code))
			{
				return true;
			}

			switch (code)
			{
				case TEMPLATE_LOCKED_ERROR_CODE:
					this.enterBusy(toTemplateLockOwner(getErrorCustomData(error)), BUSY_ENTRY_REASONS.WRITE_REFUSED);

					return true;

				// One behaviour and one message for both codes: which of them happened matters to the
				// server and to the agent, not to the person in the editor.
				case DRAFT_REVISION_CONFLICT_ERROR_CODE:
				case DRAFT_NOT_FOUND_ERROR_CODE:
					await this.handleOutdatedDraft();

					return true;

				// Nothing is locked: the person can still remove the element or reload the schema.
				case TEMPLATE_BLOCK_ID_RESERVATION_ERROR_CODE:
					UI.Notification.Center.notify({
						content: Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_ID_RESERVATION_REFUSED') ?? '',
						autoHideDelay: 4000,
					});

					return true;

				default:
					return false;
			}
		},
		// The single way into the reading mode, shared by the refused write, the load answer and the
		// lease events. Unlike lockEditor() this is not terminal, so nothing is retired: a reload of
		// the schema takes the editor back to work. The owner is absent when nobody holds the template
		// any more — this session released the lease itself, or an administrator released it for them:
		// there is nobody to name, and the writing is over all the same.
		// The notification belongs to the ways where the writing was taken from the person by somebody
		// else, and which of them it was decides the words: see BUSY_ENTRY_REASONS.
		enterBusy(owner: ?TemplateLockOwner, reason: string): void
		{
			const wasBusy = this.isBusy;
			// The write that carried the fragment was refused, so the fragment never reached the draft
			// and the warning about it has nothing left to point at.
			this.clearFragmentInsertOutcome();
			this.busyLock = owner ?? null;
			this.isBusyLockConfirmedFree = false;

			if (this.hasLease)
			{
				this.hasLease = false;
				this.hasReleasedLease = true;
				this.forgetLease();
			}

			if (!wasBusy && this.isBusy)
			{
				// The first load of the page brings the reading mode with the schema, and there is no
				// focus in the editor to take over yet. Every later entry interrupts the work.
				this.hasEnteredBusyDuringWork = this.hasLoadedDiagram;
			}

			const messageId = BUSY_ENTRY_MESSAGES[reason] ?? null;

			// Every message waits for the schema: before it the reading mode took no writing away. The
			// event of a lost lease that reaches a tab holding nothing leaves isBusy false and is left
			// silent by the same check.
			if (!wasBusy && this.isBusy && messageId !== null && this.hasLoadedDiagram)
			{
				const message = Loc.getMessage(messageId) ?? '';
				// Tagged so that the way back to work takes it off the screen: both wordings speak of a
				// template this session may not write, and neither of them outlives leaveBusy().
				useToastStore().addWarning(message, TEMPLATE_LOCKED_TOAST_TAG);
				// The toast renders a plain div, so the refused write reaches the screen reader from here.
				LiveAnnouncer.announce(message, 'assertive');
			}
		},
		// The only writer of the pair "the template is confirmed free" and "this is who holds it". Outside
		// a takeover the two always agree, and a takeover parts them for its own length only: everything
		// that puts them back together goes through here, so the rule lives in one place instead of being
		// repeated on every branch.
		setBusyOwner(owner: ?TemplateLockOwner): void
		{
			this.isBusyLockConfirmedFree = owner === null;
			this.busyLock = owner;
		},
		// The owner just read from the server: by the background refresh of the bar, and by the release
		// of a lease inside a takeover. Only the wording of the bar is at stake here, so nothing else of
		// the reading mode is touched. An answer naming nobody reaches this from the release alone — the
		// tick of the bar takes the session back to work instead (ALG-05) — and the release runs inside a
		// takeover only, so today the empty name is always the one held back below.
		refreshBusyOwner(owner: ?TemplateLockOwner): void
		{
			if (!this.isBusy || this.hasLease)
			{
				return;
			}

			if (owner === null && this.isTemplateTakeoverInProgress)
			{
				// The freedom is confirmed at once — the takeover learns from it that there was nothing to
				// release — while the name stays on the screen until the schema of the person is ready.
				this.isBusyLockConfirmedFree = true;

				return;
			}

			this.setBusyOwner(owner);
		},
		// ALG-05: the one way back to work over a template that has come free, shared by the tick of the
		// bar, the event of a released lease and the tail of a takeover that found nothing to take. The
		// mode of the session is not changed here: the schema is read again, and the answer to that read
		// is the only way out of the reading mode. No lease is asked for — the first change of the person
		// takes it — and nothing is shown: the bar going away over a living canvas says it all. The screen
		// reader hears that bar leave, and where there was no bar to leave, it is told from here. The
		// takeover runs its own tail through this and says so: its flag stays raised until everything the
		// press started is over, and the guard below would otherwise turn the move back on itself.
		async returnToWorkOnFreeTemplate(isStartedByTakeover: boolean = false): Promise<void>
		{
			if (!this.isBusy || this.hasLease || this.isVersionViewMode || this.isVersionViewTransitionInProgress)
			{
				return;
			}

			if (this.isTemplateTakeoverInProgress && !isStartedByTakeover)
			{
				// The takeover asked for the template itself and decides what to do with the freedom it
				// is told about here; the name stays on the screen until the schema of the person is ready.
				this.isBusyLockConfirmedFree = true;

				return;
			}

			if (returnToWorkReload !== null)
			{
				return;
			}

			returnToWorkReload = this.reloadDiagram();
			// Whether anybody was named on the screen when the read began — a name is what the bar of the
			// screen is drawn over, so this also tells whether there was a bar at all. The read that
			// succeeds erases the name itself, and both the word about the way back and the fate of a read
			// that failed depend on who is left on the screen.
			const hadOwnerOnScreen = this.busyLock !== null;
			try
			{
				if (await returnToWorkReload === false)
				{
					return;
				}

				// Nobody was named, so there was no bar either, and the phrase it says on its way out
				// stays unsaid: the eye reads the way back from the canvas that came alive, and the screen
				// reader would learn of it from nothing at all. A schema that arrived with a new holder is
				// not a way back and keeps its silence.
				if (!hadOwnerOnScreen && !this.isBusy)
				{
					LiveAnnouncer.announce(Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BUSY_BAR_EXIT') ?? '');
				}
			}
			catch (error)
			{
				// The bar is still on the screen with the name on it, and the tick that lives inside it
				// asks again a minute later: one read that failed is not worth a word of its own.
				if (hadOwnerOnScreen)
				{
					return;
				}

				// Nobody holds the template and nobody is left to ask again: the session that gave its own
				// lease away would stay over a graph it may not write, so the editor says so and offers
				// the reload of the page.
				handleResponseError(error);
				this.handleDiagramReloadFailure();
			}
			finally
			{
				returnToWorkReload = null;
			}
		},
		// The lease this session holds, as the server dated it. Nothing here leaves the reading mode: a
		// session that takes the template over is still looking at the graph of somebody else, and only a
		// reload of the schema brings it back to work.
		applyOwnLease(lock: mixed): void
		{
			this.lease = toTemplateLockOwner(lock);
			// Dated by the clock of this tab and used only to measure the time passed since: the term of
			// the lease comes from the server, so a browser clock set to anything at all changes nothing.
			this.leaseReceivedAt = Date.now();
			this.hasLease = true;
			// The renewal after this one waits for the person to act again: a tab nobody touches gives the
			// template back when the lease runs out.
			hasSeenUserActivity = false;
			this.armLeaseRenewal();
		},
		// Drops what is left of a lease this session no longer holds. The timer goes with it: a renewal of
		// a foreign lease is a request that can only be refused.
		forgetLease(): void
		{
			this.lease = null;
			this.leaseReceivedAt = null;
			this.stopLeaseRenewal();
		},
		// Takes the lease of the template for this session or extends the one it already holds: which of
		// the two is needed is decided by the server, so both go through one action. Returns whether this
		// session holds the lease afterwards. Nothing is reported from here: the renewal in the background
		// would report a broken connection every minute, on the way of a write the status of the save says
		// it already, and a press of the person is answered by the move that asked for the lease.
		async acquireTemplateLease(): Promise<boolean>
		{
			if (this.isViewMode || this.templateId <= 0 || !isTemplateEditLockAvailable())
			{
				return false;
			}

			try
			{
				const { lock } = await editorAPI.acquireTemplateLock({ templateId: this.templateId });
				this.applyOwnLease(lock);

				return true;
			}
			catch (error)
			{
				// A coded refusal is a verdict: TEMPLATE_LOCKED names the owner and turns the editor to
				// reading. Anything else — an unavailable lease storage answers with an unknown code —
				// means the template is not known to be busy, and nothing is closed on a guess.
				await this.handleWriteRejection(error);

				return false;
			}
		},
		// Whether the write about to go out still has to take the lease. Asked before the taking itself so
		// that a write with nothing to take starts in the same tick it always did: this is the hottest
		// path of the editor and an await of a promise that is already resolved still costs it a tick.
		needsTemplateLease(): boolean
		{
			return !this.isViewMode && !this.hasLease && this.templateId > 0 && isTemplateEditLockAvailable();
		},
		// The lease of the first write in the session: the load of the schema only reads its owner. Tells
		// whether the write may go on — it may not once the server has named the person holding the
		// template, and it may when the lease is simply unavailable.
		async ensureTemplateLease(): Promise<boolean>
		{
			if (!this.needsTemplateLease())
			{
				return true;
			}

			await this.acquireTemplateLease();

			return !this.isWriteLocked;
		},
		// Gives the lease up on the action of the person. An administrator releases the lease of somebody
		// else the same way: whose lease may be released is decided by the server.
		async releaseTemplateLease(): Promise<boolean>
		{
			if (this.isViewMode || this.templateId <= 0 || !isTemplateEditLockAvailable())
			{
				return false;
			}

			// A change still waiting out the debounce of the autosave goes out now: left to the timer it
			// would fire into a session that may no longer write, and the last edit of the person would
			// disappear without a word.
			pendingSaveFlush?.();

			// The queued and the running writes next — the saves, the publication and the rename alike:
			// released before them, the lease would be gone while the last change of the person is still
			// on its way to the server, and the server would take the lease anew on behalf of that write.
			await waitForTemplateWrites(this);

			// Reading starts before the answer arrives: a change made in the meantime would otherwise take
			// the lease back through the write path and leave the button deciding nothing. Nothing is
			// reported: the person pressed the item themselves, and the bar answers the press.
			if (this.hasLease)
			{
				this.enterBusy(null, BUSY_ENTRY_REASONS.OWN_RELEASE);
			}

			try
			{
				const { released } = await editorAPI.releaseTemplateLock({ templateId: this.templateId });
				if (released === true)
				{
					this.refreshBusyOwner(null);

					return true;
				}

				// A false answer does not say that the template is free: another person may still hold it.
				// Read the verdict instead of optimistically erasing the owner shown on the screen.
				const { lock } = await editorAPI.getTemplateLock({ templateId: this.templateId });
				this.refreshBusyOwner(lock === null ? null : toTemplateLockOwner(lock));

				// Inside a takeover the warning describes a step, not a result: the person asked for the
				// template, and what became of it they read on the screen — the schema that opened, or the
				// name that stayed.
				if (!this.isTemplateTakeoverInProgress)
				{
					const message = Loc.getMessage('BIZPROCDESIGNER_EDITOR_RELEASE_TEMPLATE_IDLE_TOAST') ?? '';
					useToastStore().addWarning(message);
				}

				return false;
			}
			catch (error)
			{
				// A refusal of the release is either a verdict, which speaks for itself, or a failure the
				// lease outlives on its own: it expires without anybody asking.
				if (!await this.handleWriteRejection(error))
				{
					handleResponseError(error);
				}

				return false;
			}
		},
		// ALG-01: the one way to take the template into this session, shared by the centre of the overlay
		// and the item of the menu. The move is one — release the lease of somebody else, take it, reload
		// the schema — so the person sees no screen in between, and the flag it raises is what every entry
		// reads instead of waiting on a flag of its own. The flag decides nothing about the rights: who may
		// take a living lease away is answered by the server. The outcome is answered from here too — a
		// press that changed nothing is worth a word, and both entries deserve the same one.
		async takeOverTemplate(): Promise<boolean>
		{
			if (
				this.isTemplateTakeoverInProgress
				|| this.isVersionViewMode
				|| this.isVersionViewTransitionInProgress
				|| this.templateId <= 0
				|| !isTemplateEditLockAvailable()
			)
			{
				return false;
			}

			// A deleted template and a lost access outlive any takeover: the requests it makes could only
			// be refused.
			if (this.terminalLockReason !== null)
			{
				return false;
			}

			const interruptedReturnToWork = returnToWorkReload;
			diagramReloadGeneration++;
			this.isTemplateTakeoverInProgress = true;
			// Whether the move showed the person what became of it by itself: the alert of a read that
			// failed says as much as the schema that opened, and a word on top of either would repeat it.
			let isOutcomeShown = false;
			try
			{
				if (this.busyLock !== null && !this.hasLease)
				{
					const isReleased = await this.releaseTemplateLease();
					// A released:false naming a living owner ends the takeover: the template belongs to
					// somebody the server has just named again. A released:false over a free template is no
					// refusal at all — there was simply nothing left to release — so the move goes on to the
					// taking instead of asking for a second press.
					if (!isReleased && !this.isBusyLockConfirmedFree)
					{
						return false;
					}
				}

				if (!await this.acquireTemplateLease())
				{
					return false;
				}

				// Taking the lease does not open the writing by itself: the canvas still carries the graph
				// of somebody else, and only the reload brings the editor back to work.
				return await this.reloadDiagram() !== false;
			}
			catch (error)
			{
				handleResponseError(error);
				this.handleDiagramReloadFailure();
				isOutcomeShown = true;

				return false;
			}
			finally
			{
				await settleTakeoverOutcome(this, isOutcomeShown, interruptedReturnToWork);
				// Last of all: everything the press started, the way back to work included, is one
				// takeover for the person, and a second press over it would start a move beside it
				// (AC-007).
				this.isTemplateTakeoverInProgress = false;
			}
		},
		// The lease is given up on the way out of the page by a request that survives the unload; the
		// delivery of such a request is not guaranteed by anybody. The stuck lease is bounded by its own
		// term, by the button and by the release an administrator can make — not by this.
		releaseTemplateLeaseOnUnload(): void
		{
			if (!this.hasLease || this.templateId <= 0 || !isTemplateEditLockAvailable())
			{
				return;
			}

			editorAPI.releaseTemplateLockOnUnload({ templateId: this.templateId });
		},
		// Keeps the lease alive while the person works without saving: every write extends it on the
		// server, and this tick covers the pauses between the writes. The tick itself costs nothing —
		// almost always it ends without a request.
		armLeaseRenewal(): void
		{
			if (leaseRenewTimerId !== null || !isTemplateEditLockAvailable())
			{
				return;
			}

			leaseListeners = {
				markActivity: (): void => {
					hasSeenUserActivity = true;
				},
				releaseOnUnload: (event: PageTransitionEvent): void => {
					// A page put into the back-forward cache is not gone: the person can come back to it
					// with the graph as they left it, and to that page the lease still belongs.
					if (event.persisted === true)
					{
						return;
					}

					this.releaseTemplateLeaseOnUnload();
				},
			};

			USER_ACTIVITY_EVENTS.forEach((eventName) => {
				Event.bind(document, eventName, leaseListeners.markActivity, { capture: true, passive: true });
			});
			Event.bind(window, 'pagehide', leaseListeners.releaseOnUnload);

			leaseRenewTimerId = setInterval(() => {
				void this.maybeRenewTemplateLease();
			}, LEASE_RENEW_TICK_MS);
		},
		// A timer nobody stops outlives the lease it renews and, in the editor, the whole session: it dies
		// only with the page.
		stopLeaseRenewal(): void
		{
			if (leaseRenewTimerId === null)
			{
				return;
			}

			clearInterval(leaseRenewTimerId);
			leaseRenewTimerId = null;

			USER_ACTIVITY_EVENTS.forEach((eventName) => {
				Event.unbind(document, eventName, leaseListeners.markActivity, { capture: true });
			});
			Event.unbind(window, 'pagehide', leaseListeners.releaseOnUnload);
			leaseListeners = null;
		},
		// ALG-04: the lease is extended on its second half and only by a tab the person is working in. A
		// background tab renews nothing, and neither does a tab left alone since the previous renewal.
		// Halfway is counted from the moment the answer arrived here, so the term of the lease is the only
		// thing taken from the server and the clock of the browser decides nothing.
		async maybeRenewTemplateLease(): Promise<void>
		{
			if (!this.hasLease || this.lease === null || document.hidden)
			{
				return;
			}

			if (!hasSeenUserActivity)
			{
				return;
			}

			const halfTermMs = this.getLeaseHalfTermMs();
			// A term that cannot be read is a broken answer of the server, not a lease with no time left in
			// it: renewing every tick costs one request a minute, while trusting such a term would switch
			// the renewal off for good and take the template away from a working person.
			if (halfTermMs !== null && Date.now() - this.leaseReceivedAt < halfTermMs)
			{
				return;
			}

			await this.acquireTemplateLease();
		},
		// Half of the term of the lease, in milliseconds, or null when the server dated the window in a way
		// that gives no term at all.
		getLeaseHalfTermMs(): ?number
		{
			const termSeconds = (this.lease?.expiresAt ?? 0) - (this.lease?.acquiredAt ?? 0);

			return termSeconds > 0 && this.leaseReceivedAt !== null ? (termSeconds * 1000) / 2 : null;
		},
		// Called only from the load answer, so the editor comes back to work over a schema that is
		// current: leaving the reading mode over the graph the refused write was made on would send
		// that same graph again.
		leaveBusy(): void
		{
			this.busyLock = null;
			this.isBusyLockConfirmedFree = false;
			this.hasReleasedLease = false;
			this.hasEnteredBusyDuringWork = false;
			useToastStore().clearByTag(TEMPLATE_LOCKED_TOAST_TAG);
			// The refused write left the status in error, and it describes a save this editor is no
			// longer waiting for: kept as is, the header reports a failure in a working session.
			this.saveStatus = SAVE_STATUSES.IDLE;
		},
		// The draft on the server has moved on without this tab, or is gone. Reloading the schema is
		// the most expensive read of the editor, so it stays an emergency path: a routine divergence
		// with the agent is settled by the pull event, which already brings both the graph and the
		// revision. Without the reload the tab has no revision the server would accept again.
		async handleOutdatedDraft(): Promise<void>
		{
			// Two write paths refused in one moment describe one and the same divergence: the second of
			// them joins the reload already under way instead of saying the same thing again and reading
			// the whole schema a second time over the graph the first one has just brought.
			if (outdatedDraftReload !== null)
			{
				await outdatedDraftReload;

				return;
			}

			const message = Loc.getMessage('BIZPROCDESIGNER_EDITOR_DRAFT_OUTDATED_TOAST') ?? '';
			useToastStore().addWarning(message);
			// The graph on the screen is about to be replaced by another one, and the toast that says so
			// renders a plain div: without this the change happens for the screen reader in silence.
			LiveAnnouncer.announce(message, 'assertive');

			// The failure is settled inside the shared promise: whoever joins it waits for the reload and
			// not for an exception belonging to the write path of somebody else.
			outdatedDraftReload = this.reloadDiagram().catch((error) => {
				handleResponseError(error);
				this.handleDiagramReloadFailure();
			});

			try
			{
				await outdatedDraftReload;
			}
			finally
			{
				outdatedDraftReload = null;
			}
		},
		// Tells whether the new template data reached the server. By default nothing is thrown out of
		// here: the rename is fired from a computed setter nobody awaits, so an exception would end as
		// an unhandled rejection and the person would learn of the refusal from nothing at all. A
		// caller that awaits the answer and can fix the refusal itself asks for it with
		// rethrowUnhandledRefusal and then reports it on its own.
		async updateTemplateData(
			data: DiagramTemplate,
			rethrowUnhandledRefusal: boolean = false,
		): Promise<boolean>
		{
			if (this.isWriteLocked)
			{
				return false;
			}

			// The rename stands in no queue of its own, and the server takes the lease for it as well:
			// from here on the release of the lease waits for it.
			const finishWrite = beginWriteOutsideDraftQueue();

			if (this.needsTemplateLease() && !await this.ensureTemplateLease())
			{
				finishWrite();

				return false;
			}

			try
			{
				if (this.isWriteLocked)
				{
					return false;
				}

				const response = await editorAPI.updateTemplateData({
					templateId: this.templateId,
					data,
				});
				this.setDraftRevision(response?.draftRevision);
				// The answer tells the state of the journaling only when the request switched it.
				if (response?.templateTracking !== undefined)
				{
					this.setTemplateTracking(response.templateTracking);
				}
			}
			catch (e)
			{
				const isRefusal = await this.handleWriteRejection(e);
				if (!isRefusal)
				{
					// A refusal the editor does not answer for itself belongs to the caller that asked
					// for it: the window that sent the values may be able to fix such a refusal on the
					// spot, and then it reports the refusal itself instead of the balloon here.
					if (rethrowUnhandledRefusal)
					{
						throw e;
					}

					handleResponseError(e);
				}

				return false;
			}
			finally
			{
				finishWrite();
			}

			this.lastRecordedChangeAt = Date.now();

			return true;
		},
		// The new name reaches the screen only once the server has accepted it: applied in advance it
		// stays on the screen after a refusal, while the template is called something else.
		async applyTemplateMetadata(data: DiagramTemplate): Promise<boolean>
		{
			const isSaved = await this.updateTemplateData(data);
			if (isSaved)
			{
				Object.assign(this.template, data);
			}

			return isSaved;
		},
		// The metadata an agent wrote into the draft, as its push event carries it. Only the fields the event
		// names are touched: it carries the ones that write stored and no others, and an absent field is not
		// an empty one - the rest of the template metadata stays as it is.
		applyAgentTemplateMetadata({ name, description }: { name?: string, description?: string }): void
		{
			if (Type.isString(name))
			{
				this.template.NAME = name;
			}

			if (Type.isString(description))
			{
				this.template.DESCRIPTION = description;
			}
		},
		// Tells whether the draft actually reached the server. A deleted template is
		// handled here without an exception, so callers that track the save status must
		// not read a swallowed failure as a successful save.
		async publicDraft(
			ignoreWriteLock: boolean = false,
			editSnapshot: ?Object = null,
			captureAtCall: boolean = false,
		): Promise<boolean>
		{
			// A forced write goes around the lock, and the view is the one state nothing goes around.
			if (this.isViewMode || (this.isWriteLocked && !ignoreWriteLock))
			{
				return false;
			}

			// A guarded edit and a save with a status write the graph of their call; the autosave writes the
			// graph the queue reaches it with.
			let callPrepared = editSnapshot !== null || captureAtCall
				? prepareDraftOutputSnapshot(editSnapshot ?? this.diagramData)
				: null;
			let callCanvasSignature = callPrepared === null ? null : testRunCanvasSignature(this);

			const saveDraft = async (): Promise<boolean> => {
				// The lease is taken right before the write and inside the queue, so the second save of the
				// session does not ask for it again and no save overtakes the request that takes it. A
				// forced write does not stop for it: the flush of a draft before a version snapshot goes
				// around the write lock, and a lease it never asked for cannot refuse it.
				if (!ignoreWriteLock && this.needsTemplateLease() && !await this.ensureTemplateLease())
				{
					return false;
				}

				// The graph of the agent was left unapplied while the writing was closed: the canvas is
				// older than the draft on the server while the revision is the newest one, so this write
				// would pass the check of the server and erase the work of the agent. Reading the schema
				// once is what the revision is there for.
				if (this.hasSkippedAgentGraph)
				{
					await this.reloadDiagram();
					if (editSnapshot !== null)
					{
						return false;
					}
					callPrepared = null;
					callCanvasSignature = null;
				}

				const existingConnections = new Map(
					(this.confirmedEditSnapshot?.connections ?? editSnapshot?.connections ?? [])
						.map((connection) => [connection.id, connection]),
				);
				const canvasSignature = callCanvasSignature ?? testRunCanvasSignature(this);
				const { requestData, guards } = callPrepared ?? prepareDraftOutputSnapshot(this.diagramData);
				const draftPortKeys = getDraftPortKeys(requestData.blocks);
				requestData.blocks = stripDraftPortsFromBlocks(requestData.blocks.map((block) => ({
					...block,
					node: {
						...block.node,
						...(requestData.blockCurrentTimestamps[block.id] === undefined
							? {} : { updated: requestData.blockCurrentTimestamps[block.id] }),
					},
				})));
				requestData.connections = requestData.connections
					.filter((connection) => !isConnectionBoundToDraftPort(connection, draftPortKeys))
					.map((connection) => {
						return withConnectionBirth(connection, requestData.connectionCurrentTimestamps, existingConnections);
					});

				// A request without the field is an old client for the server, and that is exactly the
				// behaviour the editor needs while the feature is off. An unknown revision is left out
				// for the same reason: sent as a zero it would read as a mismatch.
				if (this.draftRevision > 0 && isTemplateEditLockAvailable())
				{
					requestData.draftRevision = this.draftRevision;
				}

				try
				{
					const { templateDraftId, draftRevision } = await editorAPI.publicDiagramDataDraft(requestData);
					if (Type.isNumber(templateDraftId))
					{
						this.draftId = templateDraftId;
					}

					this.setDraftRevision(draftRevision);
					this.confirmedEditSnapshot = Runtime.clone(requestData);
					// Judged before the output patches below: they change the signature themselves.
					const canvasUnchangedAtSave = testRunCanvasSignature(this) === canvasSignature;
					const outputGraphs = new Map();
					applyDraftOutputPatches(requestData, guards, (definitionId, blockId) => {
						if (!outputGraphs.has(definitionId))
						{
							const definition = definitionId === null
								? null : useTemplateBlocksStore().getDefinition(definitionId);
							if (definitionId !== null && !definition)
							{
								return null;
							}

							const blocks = definitionId === null ? this.blocks : definition.blocks;
							const indexes = new Map();
							blocks.forEach((block, index) => {
								if (!indexes.has(block.id))
								{
									indexes.set(block.id, index);
								}
							});
							outputGraphs.set(definitionId, { definition, blocks, indexes });
						}

						const graph = outputGraphs.get(definitionId);
						const index = graph.indexes.get(blockId);

						return index === undefined ? null : { definition: graph.definition, blocks: graph.blocks, index };
					});
					this.rememberTestRunCanvas(canvasUnchangedAtSave ? testRunCanvasSignature(this) : canvasSignature);
				}
				catch (e)
				{
					// A coded refusal is a verdict, not a broken connection: without this branch the
					// caller retries a request the server will never accept and reports a network
					// failure the user cannot fix.
					if (await this.handleWriteRejection(e))
					{
						return false;
					}

					throw e;
				}

				// Every draft save goes through here, including the points that write the draft
				// silently, so the hint time follows the draft on the server, not the header status.
				this.lastSavedAt = Date.now();
				this.lastRecordedChangeAt = this.lastSavedAt;

				return true;
			};

			// Draft saves run strictly one after another: a save started earlier must not land
			// after the graph the version history has just written. With nothing in flight the
			// request goes out at once, so a caller reading the status right after the call sees
			// the save already started. The chain keeps moving only because the draft request is
			// bounded by a transport timeout: a request that never answers would freeze every
			// later save.
			const request = this.draftSavesInFlight === 0 ? saveDraft() : this.draftSaveQueue.then(saveDraft);
			this.draftSavesInFlight++;
			this.draftSaveQueue = markRaw(request.then(() => {}, () => {}).then(() => {
				this.draftSavesInFlight--;
			}));

			return request;
		},
		// Single entry point of the automatic draft save: keeps the header status and the
		// manual retry on one code path.
		async autosave(): Promise<void>
		{
			const runId = this.beginSaveRun();
			// A later chain already owns the status, so a late answer of this one stays silent.
			const isOutdatedRun = (): boolean => this.autosaveRunId !== runId;

			let attempt = 0;
			while (attempt < AUTOSAVE_MAX_ATTEMPTS)
			{
				try
				{
					// eslint-disable-next-line no-await-in-loop
					const isDraftSaved = await this.publicDraft();
					if (isDraftSaved)
					{
						if (!isOutdatedRun())
						{
							this.markSaved();
						}

						return;
					}

					// A deleted template or a locked editor: more attempts cannot help, and the
					// connection is fine, so the network notification would name a wrong reason.
					if (!isOutdatedRun())
					{
						this.saveStatus = SAVE_STATUSES.ERROR;
					}

					return;
				}
				catch (error)
				{
					if (getErrorCode(error) === TEMPLATE_DRAFT_CONFLICT_ERROR_CODE)
					{
						if (!isOutdatedRun())
						{
							this.saveStatus = SAVE_STATUSES.ERROR;
							handleResponseError(error);
						}

						return;
					}

					attempt++;

					// A newer chain already owns the status, and a retry here would rebuild the
					// request from the CURRENT graph: its success is then discarded by the
					// arbitration, so the server can hold the fresh draft while the newer chain
					// runs out of attempts and reports "not saved" over a connection that
					// worked. Stopping leaves the terminal status to the chain that owns it.
					if (isOutdatedRun())
					{
						return;
					}
				}
			}

			if (isOutdatedRun())
			{
				return;
			}

			this.saveStatus = SAVE_STATUSES.ERROR;
			UI.Notification.Center.notify({
				content: Loc.getMessage('BIZPROCDESIGNER_EDITOR_TOP_PANEL_AUTOSAVE_STATUS_NOT_SAVED_HINT') ?? '',
				autoHideDelay: 4000,
			});
		},
		// The save points outside the autosave — a deleted block, a changed frame, saved node settings
		// — write the draft through here: there is no retry loop on them, so the outcome has to become
		// visible on the spot. A refusal has already spoken for itself in handleWriteRejection(); a
		// broken connection is named here, otherwise the dialog closes and nothing is said at all.
		async saveDraftWithStatus(editSnapshot: ?Object = null): Promise<boolean>
		{
			// Reserved before the request: a save started after this one owns the status, so a late
			// answer here must not overwrite it.
			const runId = this.beginSaveRun();
			try
			{
				const isDraftSaved = await this.publicDraft(false, editSnapshot, true);
				this.updateStatus(isDraftSaved, runId);

				return isDraftSaved;
			}
			catch
			{
				this.updateStatus(false, runId);
				UI.Notification.Center.notify({
					content: Loc.getMessage('BIZPROCDESIGNER_EDITOR_TOP_PANEL_AUTOSAVE_STATUS_NOT_SAVED_HINT') ?? '',
					autoHideDelay: 4000,
				});

				return false;
			}
		},
		// The graph a publication sends. Every block carries one and the same publication moment, so
		// the timestamps of a published version never disagree between blocks.
		buildPublicationData(): DiagramData
		{
			const now = Date.now();
			const draftPortKeys = getDraftPortKeys(this.blocks);

			return {
				...this.diagramData,
				blocks: stripDraftPortsFromBlocks(this.blocks.map((block) => ({
					...block,
					node: {
						...block.node,
						updated: now,
						published: now,
					},
				}))),
				connections: this.connections
					.filter((connection) => !isConnectionBoundToDraftPort(connection, draftPortKeys))
					.map((connection) => ({
						...connection,
						createdAt: this.connectionCurrentTimestamps[connection.id],
					})),
			};
		},
		getPublicationActivityErrors(error: ApiError): Array<Object>
		{
			if (Type.isArrayFilled(error.data?.activityErrors))
			{
				return error.data.activityErrors;
			}

			return (Type.isArray(error.errors) ? error.errors : []).flatMap((entry) => {
				const address = entry.customData;
				if (!String(entry.code).startsWith('TemplateBlock') || !Type.isPlainObject(address))
				{
					return [];
				}

				const definition = useTemplateBlocksStore().getDefinition(address.definitionId);
				const activityName = address.usageId ?? address.activityName;
				const node = this.blocks.find((block) => block.id === activityName
					&& block.activity?.Type === 'NodeSubWorkflowActivity'
					&& block.activity.Properties.DefinitionId === address.definitionId)
					?? definition?.blocks.find((block) => block.id === activityName);
				const isContractAddress = !Type.isStringFilled(activityName)
					&& (Type.isStringFilled(address.portId) || Type.isStringFilled(address.fieldId));
				if (!definition || (!node && !isContractAddress))
				{
					return [];
				}

				return [{ ...address, ...entry, activityName }];
			});
		},
		// A refusal of a publication, read the same way by both publication paths. Returns whether
		// the refusal is terminal: a deleted template locks the editor and the answer ends here,
		// any other one marks the blocks the server named and travels on to the caller.
		handlePublicationFailure(error: ApiError): boolean
		{
			if (getErrorCode(error) === TEMPLATE_NOT_FOUND_ERROR_CODE)
			{
				this.handleTemplateDeleted();

				return true;
			}

			const activityErrors = this.getPublicationActivityErrors(error);
			if (activityErrors.length > 0)
			{
				this.setBlocksErrorStatus(activityErrors);
				this.notifyProcessDataPublicationError(activityErrors);
			}

			return false;
		},
		// A refusal caused by the data of the process names a key, and the key lives in the window of
		// the process data, not on the canvas: the way there travels with the message naming it.
		notifyProcessDataPublicationError(activityErrors: Array<Object>): void
		{
			const error = findProcessDataPublicationError(activityErrors);
			if (error === null)
			{
				return;
			}

			UI.Notification.Center.notify({
				content: Text.encode(error.message),
				autoHideDelay: 8000,
				actions: [{
					title: Loc.getMessage('BIZPROCDESIGNER_EDITOR_PROCESS_DATA_PUBLISH_ERROR_ACTION') ?? '',
					events: {
						click: (event, balloon) => {
							balloon.close();
							EventEmitter.emit(
								PROCESS_DATA_EVENTS.OPEN,
								error.select === null ? {} : { select: error.select },
							);
						},
					},
				}],
			});
		},
		// Returns whether the publication actually happened: a locked editor publishes nothing, and the
		// caller must not report a success that did not take place.
		async publicTemplate(
			{ confirmations = [], scheme = null }: {
				confirmations?: Array<string>,
				scheme?: ?DiagramData,
			} = {},
		): Promise<boolean>
		{
			// One publish at a time for every entry point (toolbar button, restore bar): a second
			// request on the same intent would add a second version to the history.
			if (this.isWriteLocked || this.isPublishing)
			{
				return false;
			}

			// The graph of the agent was left unapplied, so the canvas is older than the draft on the server,
			// and a publication sends the canvas and drops that draft: the work of the agent would be gone
			// without a word. Nothing goes out, and the schema is read the way an outdated draft is.
			if (this.hasSkippedAgentGraph)
			{
				await this.handleOutdatedDraft();

				return false;
			}

			// The publication stands in no queue of the draft saves, and the server takes the lease for it
			// as well: from here on the release of the lease waits for it.
			const finishWrite = beginWriteOutsideDraftQueue();

			if (this.needsTemplateLease() && !await this.ensureTemplateLease())
			{
				finishWrite();

				return false;
			}

			this.isPublishing = true;

			try
			{
				const requestData = {
					// Every round of confirmations publishes one and the same scheme, so a caller that
					// walks them passes the graph it collected once instead of paying for the whole one
					// per round.
					...(scheme ?? this.buildPublicationData()),
					confirmations,
					// Which publication for chosen employees the editor is looking at. The server does not
					// read these fields any more - this mode publishes the canvas, and the promotion of the
					// snapshot that did read them is left without a caller ({@see Diagram::publishPilotToEveryone}).
					// They keep travelling so that bringing that promotion back stays a decision of the
					// server alone. Without a live publication both are the empty values it reads as
					// "no pilot named".
					pilotId: this.pilot.pilotId ?? 0,
					revision: this.pilot.revision ?? '',
				};

				const { templateId, pilot } = await editorAPI.publicDiagramData(requestData);
				// The captured snapshot belongs to the previously published version.
				useNodeDataInspectorStore().resetLastValues();
				// A publication for everyone rewrites the live scheme and the server stops the pilot
				// over it, so the answer brings the state the editor has to show from now on.
				this.setPilotState(pilot);
				this.followPublishedMode(this.pilot.hasPilot);
				this.blockCurrentPublishErrors = {};
				this.blockCurrentPublishErrorMessages = {};
				if (Type.isNumber(templateId))
				{
					this.blockSavedTimestamps = { ...this.blockCurrentTimestamps };
					this.connectionSavedTimestamps = { ...this.connectionCurrentTimestamps };
					this.setTemplateId(templateId);
					this.draftId = 0;
					// Publication drops every draft of the template, the restore backup included.
					this.canUndoRestore = false;
				}

				this.lastRecordedChangeAt = Date.now();
				this.lastPublishedAt = this.lastRecordedChangeAt;

				return true;
			}
			catch (e)
			{
				// The right to publish is granted separately from the right to edit, so a refused
				// publication does not mean this user lost write access: ACCESS_DENIED is left to the
				// caller, which shows the message of the server instead of locking the editor.
				if (getErrorCode(e) !== ACCESS_DENIED_ERROR_CODE && await this.handleWriteRejection(e))
				{
					return false;
				}

				if (this.handlePublicationFailure(e))
				{
					return false;
				}

				throw e;
			}
			finally
			{
				this.isPublishing = false;
				finishWrite();
			}
		},
		// The publication to an audience. The pilot version is stored beside the live row, so this
		// path leaves the template, its draft and the layer of comparison alone - the canvas keeps
		// being compared with the common version - and renews only the state of the pilot.
		async publicPilotTemplate(
			{ audience, confirmations = [], scheme = null }: {
				audience: Array<string>,
				confirmations?: Array<string>,
				scheme?: ?DiagramData,
			},
		): Promise<void>
		{
			if (this.isEditorReadonly || this.isViewMode)
			{
				return;
			}

			const finishWrite = beginWriteOutsideDraftQueue();

			if (this.needsTemplateLease() && !await this.ensureTemplateLease())
			{
				finishWrite();

				return;
			}

			const requestData = {
				// Every round of confirmations publishes one and the same scheme, so a caller that walks
				// them passes the graph it collected once instead of paying for the whole one per round.
				...(scheme ?? this.buildPublicationData()),
				publishMode: PILOT_PUBLISH_MODE,
				audience,
				confirmations,
			};

			try
			{
				const { templateId, pilot } = await editorAPI.publicDiagramData(requestData);
				// The captured snapshot belongs to the previously published version, and from now on the
				// scheme in force is the pilot one.
				useNodeDataInspectorStore().resetLastValues();
				this.blockCurrentPublishErrors = {};
				this.blockCurrentPublishErrorMessages = {};
				this.setPilotState(pilot);
				this.followPublishedMode(this.pilot.hasPilot);
				// The pilot version is stored beside the row of the template and leaves its id alone, but
				// the answer names the row the version belongs to: the editor follows it, the same way as
				// an ordinary publication does.
				if (Type.isNumber(templateId))
				{
					this.setTemplateId(templateId);
				}

				// The server deletes the draft it published, so its id must not travel any further:
				// the next autosave would be refused over a draft that is not there and lock the editor.
				this.setDraftId(0);
			}
			catch (e)
			{
				if (this.handlePublicationFailure(e))
				{
					return;
				}

				throw e;
			}
			finally
			{
				finishWrite();
			}
		},
		// The publication that stops the processes started before it. The scheme reaches everyone the
		// way an ordinary publication sends it - the state after a success is that very one - and the
		// mode tells the server to stop what has already been running. Nothing of the publication to an
		// audience travels here: this mode publishes the canvas and promotes no stored snapshot.
		//
		// The waiting flag belongs to the caller and is not touched here: the rounds of confirmations
		// hold a dialog open between them, and a flag of this method would drop for the time of it.
		async publicFullTemplate(
			{ confirmations = [], scheme = null }: {
				confirmations?: Array<string>,
				scheme?: ?DiagramData,
			},
		): Promise<boolean>
		{
			// The lock every write path of the editor stands behind, and not the readonly state alone: a
			// version snapshot on the canvas and a restore in flight must not be published either.
			if (this.isWriteLocked)
			{
				return false;
			}

			// See publicTemplate(): a stale canvas must not replace the draft of the agent.
			if (this.hasSkippedAgentGraph)
			{
				await this.handleOutdatedDraft();

				return false;
			}

			const finishWrite = beginWriteOutsideDraftQueue();

			if (this.needsTemplateLease() && !await this.ensureTemplateLease())
			{
				finishWrite();

				return false;
			}

			const requestData = {
				// Every round of confirmations publishes one and the same scheme, so a caller that walks
				// them passes the graph it collected once instead of paying for the whole one per round.
				...(scheme ?? this.buildPublicationData()),
				publishMode: FULL_PUBLISH_MODE,
				confirmations,
			};

			try
			{
				const { templateId, pilot, terminationScheduled } = await editorAPI.publicDiagramData(requestData);
				this.isTerminationScheduled = terminationScheduled !== false;
				// The captured snapshot belongs to the previously published version.
				useNodeDataInspectorStore().resetLastValues();
				// This publication rewrites the live scheme and the server stops the pilot over it, so
				// the answer brings the state the editor has to show from now on.
				this.setPilotState(pilot);
				this.followPublishedMode(this.pilot.hasPilot);
				this.blockCurrentPublishErrors = {};
				this.blockCurrentPublishErrorMessages = {};
				if (Type.isNumber(templateId))
				{
					this.blockSavedTimestamps = { ...this.blockCurrentTimestamps };
					this.connectionSavedTimestamps = { ...this.connectionCurrentTimestamps };
					this.setTemplateId(templateId);
					this.draftId = 0;
					// Publication drops every draft of the template, the restore backup included.
					this.canUndoRestore = false;
				}

				this.lastRecordedChangeAt = Date.now();
				this.lastPublishedAt = this.lastRecordedChangeAt;

				return true;
			}
			catch (e)
			{
				if (getErrorCode(e) !== ACCESS_DENIED_ERROR_CODE && await this.handleWriteRejection(e))
				{
					return false;
				}

				if (this.handlePublicationFailure(e))
				{
					return false;
				}

				throw e;
			}
			finally
			{
				finishWrite();
			}
		},
		// The mode of publication is a view of the state of the template and never a choice made in the
		// menu: an accepted publication leaves the pilot either in force - and the mode is the publication
		// for chosen employees - or gone, and the mode is the common version. The publication that stops
		// the running processes is an operation and not a state, so the template never stays in a mode of
		// its own after it. Only a load of the scheme and an accepted publication tell this.
		followPublishedMode(isPilotInForce: boolean): void
		{
			this.templatePublishStatus = isPilotInForce
				? TEMPLATE_PUBLISH_STATUSES.USER
				: TEMPLATE_PUBLISH_STATUSES.MAIN
			;
		},
		setTemplateTracking(tracking: ?TemplateTrackingState): void
		{
			this.templateTracking = readTemplateTrackingState(tracking);
		},
		// The state of the pilot the whole editor reads: no component takes it from the answer of the
		// transport on its own. Nothing of it ever travels back - it is a read-model.
		setPilotState(pilot: ?PilotState): void
		{
			this.pilot = readPilotState(pilot);

			// A pilot is live again - either the same one that was read anew or a newly published one:
			// its own disappearance is a new event and has to be told about again.
			if (this.pilot.hasPilot)
			{
				this.isPilotGoneReported = false;
			}
		},
		// A refusal of an operation over the live pilot, read the same way by every surface that offers
		// one. Returns whether the refusal was handled here; anything else travels on to the caller and
		// is reported as usual.
		async handlePilotOperationFailure(error: ApiError): Promise<boolean>
		{
			const errorCode = getErrorCode(error);

			// The template a pilot belongs to may be gone as well, and that is terminal for the whole
			// editor and not only for the pilot: the operation ends the same way as every other request
			// that meets these codes, instead of a raw server message over the card. A non-admin gets
			// ACCESS_DENIED for a deleted template too - the server hides which one - so both codes lock
			// the editor rather than offering the operations again.
			if (errorCode === TEMPLATE_NOT_FOUND_ERROR_CODE)
			{
				this.handleTemplateDeleted();

				return true;
			}

			if (errorCode === ACCESS_DENIED_ERROR_CODE)
			{
				this.handleWriteAccessLost();

				return true;
			}

			if (![PILOT_NOT_FOUND_ERROR_CODE, PILOT_CHANGED_ERROR_CODE].includes(errorCode))
			{
				return false;
			}

			await this.handlePilotGone();

			return true;
		},
		/**
		 * The pilot was stopped or replaced elsewhere while this tab was open. Unlike a deleted template
		 * the editor is not locked: the template is there and stays writable, only the scheme in force
		 * has changed - and the canvas may still show the pilot version that no longer exists, so the
		 * data of the diagram is read anew together with the state of the pilot.
		 *
		 * The warning comes before the reload and tells apart the case when the canvas carries changes
		 * that were never published: they are about to be replaced by what the server holds.
		 */
		async handlePilotGone(): Promise<void>
		{
			if (this.isPilotGoneReported)
			{
				return;
			}

			this.isPilotGoneReported = true;
			useToastStore().addWarning(
				Loc.getMessage(
					this.hasUnpublishedChanges
						? 'BIZPROCDESIGNER_EDITOR_PILOT_GONE_UNPUBLISHED_TOAST'
						: 'BIZPROCDESIGNER_EDITOR_PILOT_GONE_TOAST',
				) ?? '',
			);
			this.setPilotState(null);

			try
			{
				await this.refreshDiagramData({ templateId: this.templateId });
			}
			catch (error)
			{
				// The pilot is gone either way; a failed reload only leaves the canvas as it was, and
				// the reason is reported the way every other failed request is.
				handleResponseError(error);
			}
		},
		setBlocksErrorStatus(
			activityErrors: Array<{
				code: string,
				activityName: string,
				message: string,
				messageWithoutPrefix?: string,
			}>,
		)
		{
			this.blockCurrentPublishErrors = {};
			this.blockCurrentPublishErrorMessages = {};

			activityErrors.forEach((error) => {
				const {
					activityName, code, innerActivityName, parameter, message, messageWithoutPrefix,
					templateBlockId, definitionId, portId, fieldId,
				} = error;
				const ownerId = Type.isStringFilled(activityName) ? activityName : definitionId;
				if (!Type.isStringFilled(ownerId)
					|| (!Type.isStringFilled(activityName) && !useTemplateBlocksStore().getDefinition(definitionId)))
				{
					return;
				}

				const usage = this.blocks.find((block) => block.id === activityName
					&& block.activity?.Type === 'NodeSubWorkflowActivity');
				const messages = this.blockCurrentPublishErrorMessages[ownerId] ?? [];
				const hintText = usage ? getUsageErrorHintText(error) : getBlockErrorHintText(error);
				if (hintText !== '' && !messages.includes(hintText))
				{
					messages.push(hintText);
				}
				this.blockCurrentPublishErrorMessages[ownerId] = messages;

				if (!usage && !definitionId && !portId && !fieldId)
				{
					this.blockCurrentPublishErrors[ownerId] = { code };

					return;
				}

				const entry = {
					...error,
					code,
					innerActivityName,
					parameter,
					message,
					messageWithoutPrefix,
					templateBlockId,
				};
				const current = this.blockCurrentPublishErrors[ownerId];
				if (current)
				{
					current.errors.push(entry);
				}
				else
				{
					this.blockCurrentPublishErrors[ownerId] = { ...entry, errors: [entry] };
				}
			});
		},
		clearBlockErrorStatus(blockId: BlockId): void
		{
			delete this.blockCurrentPublishErrors[blockId];
			delete this.blockCurrentPublishErrorMessages[blockId];
		},
		// A usage collects the errors of all its parts, so a part the person has fixed takes away only
		// its own entries; the usage loses its mark with the last of them.
		removePublishErrorEntries(usageIds: Array<BlockId>, isFixed: (entry: Object) => boolean): void
		{
			usageIds.forEach((usageId) => {
				const entries = this.blockCurrentPublishErrors[usageId]?.errors;
				if (!Type.isArray(entries))
				{
					return;
				}

				const errors = entries.filter((entry) => !isFixed(entry));
				if (errors.length === entries.length)
				{
					return;
				}

				if (errors.length === 0)
				{
					this.clearBlockErrorStatus(usageId);

					return;
				}

				this.blockCurrentPublishErrors[usageId] = { ...errors[0], errors };
				this.blockCurrentPublishErrorMessages[usageId] = uniqueHintTexts(
					errors.map((entry) => getUsageErrorHintText(entry)),
				);
			});
		},
		markFragmentNodesForReview(nodes: Array<{ nodeName: string }>): void
		{
			this.fragmentReviewNodeIds = nodes
				.map((node) => node?.nodeName)
				.filter((nodeName) => Type.isStringFilled(nodeName))
			;
		},
		/**
		 * An insertion from the library holds the field for as long as it runs, and every outcome
		 * releases it. A second insertion started meanwhile would cost another request, another write
		 * of up to 200 nodes, another autosave of the draft and another step of the history to undo.
		 */
		startFragmentInsert(fragmentId: number | string): void
		{
			this.insertingFragmentId = fragmentId;
		},
		finishFragmentInsert(): void
		{
			this.insertingFragmentId = null;
		},
		/**
		 * Everything one insertion from the library left on the screen. The warning and the map are
		 * dropped together on purpose: a warning pointing at nodes that are no longer on the scheme
		 * sends the user to a node that does not exist, and a map outlasting its warning would do the
		 * same through the button of the next one.
		 */
		clearFragmentInsertOutcome(): void
		{
			this.fragmentReviewNodeIds = [];
			useToastStore().clearAllOfType(BLOCK_TOAST_TYPES.FRAGMENT_INSERT_OUTCOME);
		},
		// Status only: the save time belongs to publicDraft(), where the draft really
		// reaches the server.
		markSaved(): void
		{
			this.saveStatus = SAVE_STATUSES.SAVED;
		},
		// The AI agent writes the draft on the server itself, so the hint time has to follow
		// that save too — otherwise it keeps showing the previous one until the next local save.
		// The receipt moment stands for the save moment: pull delivery is far shorter than the
		// minute the relative label distinguishes. Status stays untouched: it describes a save
		// made by this editor, not by somebody else.
		markExternalDraftSave(): void
		{
			this.lastSavedAt = Date.now();
			this.lastRecordedChangeAt = this.lastSavedAt;
		},
		// Opens a save run: takes the run id and shows the process, so every save point reports
		// a slow save the same way. The caller passes the id back to updateStatus() once the
		// answer arrives, so a save started later owns the status and this one stays silent.
		beginSaveRun(): number
		{
			this.autosaveRunId++;
			this.saveStatus = SAVE_STATUSES.SAVING;

			return this.autosaveRunId;
		},
		// Boolean facade kept for the save points that report the status themselves. Called with
		// the id from beginSaveRun() it takes part in the same arbitration as autosave(): only
		// the newest run reaches the terminal status. Such a write also retires the runs still
		// in flight: their answer describes an older graph.
		updateStatus(isOnline: boolean, runId: ?number = null): void
		{
			if (Type.isNumber(runId) && this.autosaveRunId !== runId)
			{
				return;
			}

			this.autosaveRunId++;

			if (isOnline)
			{
				this.markSaved();

				return;
			}

			this.saveStatus = SAVE_STATUSES.ERROR;
		},
		updateBlockTimestamp(block)
		{
			this.blockCurrentTimestamps[block.id] = Date.now();
		},
		setDraftId(draftId: number, ignoreWriteLock: boolean = false): void
		{
			if (this.isWriteLocked && !ignoreWriteLock)
			{
				return;
			}

			this.draftId = draftId;
		},
		// Accepts the revision the server confirms: in the answer to a write, in the answer to a
		// version restore and in the agent event. A zero is not news — the server sends it when it has
		// nothing to confirm (an agent event about a draft that is no longer the freshest one), and
		// overwriting a known revision with it would silently drop the protection from a lost write.
		// Never gated by the write lock: a reading tab that stops following the revision would come
		// back to writing with a stale one.
		setDraftRevision(draftRevision: ?number): void
		{
			if (!Type.isNumber(draftRevision) || draftRevision <= 0)
			{
				return;
			}

			this.draftRevision = draftRevision;
		},
		// The event of the agent brought a graph this session could not put on the canvas. Only the
		// revision above was taken in, so the next write has to read the schema before it goes out.
		markSkippedAgentGraph(): void
		{
			this.hasSkippedAgentGraph = true;
		},
		// The canvas now shows the draft of the server as it is: just loaded, or saved with the given scheme.
		rememberTestRunCanvas(signature: ?string = null): void
		{
			this.testRunCanvasBaseline = {
				draftId: this.draftId,
				draftRevision: this.draftRevision,
				signature: signature ?? testRunCanvasSignature(this),
				generation: (this.testRunCanvasBaseline?.generation ?? 0) + 1,
			};
		},
		// The debounce of the autosave lives in the canvas widget, and the release of the lease has to
		// reach it: a change waiting out the delay stands in no queue of the saves yet. Unmounting the
		// canvas passes null — a timer of a widget that is gone flushes nothing.
		setPendingSaveFlush(flush: ?() => void, schedule: ?() => void = null): void
		{
			pendingSaveFlush = flush;
			pendingSaveSchedule = schedule;
		},
		scheduleDraftSave(): void
		{
			if (!this.isWriteLocked)
			{
				pendingSaveSchedule?.();
			}
		},
		flushPendingDraftSave(): void
		{
			pendingSaveFlush?.();
		},
		setBlockCurrentTimestamps(blockCurrentTimestamps: ?TimestampMap): void
		{
			this.blockCurrentTimestamps = { ...blockCurrentTimestamps };
		},
		setConnectionCurrentTimestamps(connectionCurrentTimestamps: ?TimestampMap): void
		{
			this.connectionCurrentTimestamps = { ...connectionCurrentTimestamps };
		},
		setTemplateBlockDefinitions(definitions: Object = {}): void
		{
			const isUsage = (block) => block.activity?.Type === 'NodeSubWorkflowActivity'
				&& Object.hasOwn(definitions ?? {}, block.activity.Properties?.DefinitionId);
			if (this.blocks.some((block) => isUsage(block)))
			{
				// Synchronization writes the projection into usages, so server-owned nodes are detached first.
				this.blocks = this.blocks.map((block) => (isUsage(block) ? Runtime.clone(block) : block));
			}

			useTemplateBlocksStore().setDefinitions(definitions, this.blocks);
			// The scope of a definition the new graph no longer has would leave an empty locked canvas.
			const scopeDefinitionId = this.templateBlockScope?.definitionId;
			if (scopeDefinitionId && !useTemplateBlocksStore().getDefinition(scopeDefinitionId))
			{
				this.exitTemplateBlockScope();
			}
		},
		// The shared JS of bizproc and of the activities reads the template of the editor from the page
		// context, so every change of the id goes through here.
		setTemplateId(templateId: number): void
		{
			this.templateId = templateId;
			Reflection.getClass('BX.Bizproc.EditorTemplateContext')?.set(templateId);
		},
		setDiagramData(diagramData: DiagramData): void
		{
			this.setTemplateId(diagramData.templateId);
			this.documentType = diagramData.documentType;
			this.companyName = diagramData.companyName;
			this.template = diagramData.template;
			this.blocks = withLegacyPoolHeaderAdopted(diagramData.blocks);
			this.canvasBlockOffsetY = getCanvasBlockOffset(this.blocks);
			this.connections = diagramData.connections;
			if (Object.hasOwn(diagramData, 'templateBlocks'))
			{
				this.setTemplateBlockDefinitions(diagramData.templateBlocks);
			}
		},
		// A graph rebuilt on the client - a collapse into a template block, an expansion of one - holds
		// nodes and connections the published version does not have, and nodes whose references were
		// rewritten: they get a current mark, the marks of the gone ones leave with them.
		markRebuiltGraphTimestamps(previousBlocks: Array<Block>, previousConnections: Array<Connection>): void
		{
			const now = Date.now();
			const previousActivities = new Map(
				previousBlocks.map((block) => [block.id, JSON.stringify(block.activity)]),
			);
			const blockIds = new Set(this.blocks.map((block) => block.id));
			Object.keys(this.blockCurrentTimestamps)
				.filter((blockId) => !blockIds.has(blockId))
				.forEach((blockId) => delete this.blockCurrentTimestamps[blockId])
			;
			this.blocks.forEach((block) => {
				if (previousActivities.get(block.id) !== JSON.stringify(block.activity))
				{
					this.blockCurrentTimestamps[block.id] = now;
				}
			});

			const previousConnectionIds = new Set(previousConnections.map((connection) => connection.id));
			const connectionIds = new Set(this.connections.map((connection) => connection.id));
			Object.keys(this.connectionCurrentTimestamps)
				.filter((connectionId) => !connectionIds.has(connectionId))
				.forEach((connectionId) => delete this.connectionCurrentTimestamps[connectionId])
			;
			connectionIds.forEach((connectionId) => {
				if (!previousConnectionIds.has(connectionId))
				{
					this.connectionCurrentTimestamps[connectionId] = now;
				}
			});
		},
		async viewVersion(versionId: number): Promise<boolean>
		{
			if (!this.canViewVersions)
			{
				return false;
			}

			const interruptedReturnToWork = returnToWorkReload;
			diagramReloadGeneration++;
			this.isVersionViewTransitionInProgress = true;
			try
			{
				// The draft is flushed so the canvas does not lose local changes behind the snapshot.
				// In the reading mode there are none to flush, and the draft belongs to somebody else:
				// the forced write would go around the very lock that put the editor here. Neither are there
				// any in the view of another version, and there the forced write would put that version
				// into the draft.
				if (!this.isBusy && !this.isVersionViewMode)
				{
					await this.publicDraft(true);
				}

				const versionHistoryStore = useVersionHistoryStore();
				const viewedVersion = this.isVersionViewMode
					? { id: versionHistoryStore.selectedVersionId, version: versionHistoryStore.selectedVersion }
					: null
				;
				const versionData = await versionHistoryStore.loadVersion(this.templateId, versionId);
				if (versionData === null)
				{
					keepViewedVersion(versionHistoryStore, this.templateId, viewedVersion);
					useToastStore().addWarning(versionHistoryStore.errorMessage ?? '');

					return false;
				}

				this.isVersionViewMode = true;
				this.applyVersionGraph(versionData);
				versionHistoryStore.loadDifferences(this.templateId, versionId);

				return true;
			}
			catch (error)
			{
				handleResponseError(error);

				return false;
			}
			finally
			{
				this.isVersionViewTransitionInProgress = false;
				if (!this.isVersionViewMode && interruptedReturnToWork !== null)
				{
					await interruptedReturnToWork.catch(() => {});
					if (this.isBusy && this.busyLock === null)
					{
						await this.returnToWorkOnFreeTemplate();
					}
				}
			}
		},
		async exitVersionView(): Promise<void>
		{
			if (!this.isVersionViewMode || this.isVersionViewTransitionInProgress)
			{
				return;
			}

			try
			{
				if (await this.reloadDiagram() === false)
				{
					return;
				}
			}
			catch (error)
			{
				handleResponseError(error);

				return;
			}

			this.isVersionViewMode = false;
			useVersionHistoryStore().clearSelection();
		},
		applyVersionGraph(
			versionData: {
				template: ?DiagramTemplate,
				blocks: ?Array<Block>,
				connections: ?Array<Connection>,
			},
		): void
		{
			// A version is read as a whole graph, and its definitions are not the ones the scope was opened on.
			this.exitTemplateBlockScope();
			this.setDiagramData({
				templateId: this.templateId,
				documentType: this.documentType,
				companyName: this.companyName,
				template: versionData?.template ?? {},
				blocks: versionData?.blocks ?? [],
				connections: versionData?.connections ?? [],
				templateBlocks: versionData?.templateBlocks ?? {},
			});

			// Both timestamp maps are rebuilt from the snapshot with equal values: everything in a
			// published version is published, so no block keeps the marker of the graph the user left.
			const now = Date.now();
			const blockTimestamps = Object.fromEntries(this.blocks.map((block) => [block.id, now]));
			const connectionTimestamps = Object.fromEntries(
				this.connections.map((connection) => [connection.id, now]),
			);

			this.setBlockCurrentTimestamps(blockTimestamps);
			this.setConnectionCurrentTimestamps(connectionTimestamps);
			this.blockSavedTimestamps = { ...blockTimestamps };
			this.connectionSavedTimestamps = { ...connectionTimestamps };
			this.blockCurrentPublishErrors = {};
			this.blockCurrentPublishErrorMessages = {};
			// The snapshot of a published version has none of the nodes the last insertion added, so the
			// warning about them would point at a scheme that is no longer on the screen. Leaving the
			// view goes through a reload, which drops the same state on its own.
			this.clearFragmentInsertOutcome();
			this.graphRevision++;
			// The last run values were read against the graph that has just gone.
			useNodeDataInspectorStore().resetLastValues();
			EventEmitter.emit(DIAGRAM_EVENTS.GRAPH_REPLACED);
		},
		async reloadDiagram(): Promise<boolean>
		{
			const generation = ++diagramReloadGeneration;

			return this.refreshDiagramData({
				templateId: this.templateId,
				documentType: this.documentType,
			}, () => generation === diagramReloadGeneration);
		},
		// The three version-history actions below write the template, so a session that may not write
		// must not reach them.
		async restoreVersion(versionId: number): Promise<boolean>
		{
			if (!this.canRestoreVersion)
			{
				return false;
			}

			const shouldSaveDraft = !this.isVersionViewMode;
			this.isRestoreInProgress = true;
			try
			{
				if (shouldSaveDraft)
				{
					await this.publicDraft(true);
				}

				const data = await editorAPI.restoreTemplateVersion({ templateId: this.templateId, versionId });
				await this.applyRestoreResult(data?.draftId, data?.draftRevision, true);

				return true;
			}
			catch (error)
			{
				await this.handleVersionActionError(error);

				return false;
			}
			finally
			{
				this.isRestoreInProgress = false;
			}
		},
		async undoRestore(): Promise<boolean>
		{
			if (this.isEditorReadonly || this.isBusy || this.isRestoreInProgress || !this.canUndoRestore)
			{
				return false;
			}

			this.isRestoreInProgress = true;
			try
			{
				const data = await editorAPI.undoTemplateRestore({ templateId: this.templateId });
				await this.applyRestoreResult(data?.draftId, data?.draftRevision, false);

				return true;
			}
			catch (error)
			{
				await this.handleVersionActionError(error);

				return false;
			}
			finally
			{
				this.isRestoreInProgress = false;
			}
		},
		async discardRestoreBackup(): Promise<boolean>
		{
			if (this.isEditorReadonly || this.isBusy || this.isRestoreInProgress || !this.canUndoRestore)
			{
				return false;
			}

			this.isRestoreInProgress = true;
			try
			{
				await editorAPI.discardTemplateRestoreBackup({ templateId: this.templateId });
				this.canUndoRestore = false;

				return true;
			}
			catch (error)
			{
				await this.handleVersionActionError(error);

				return false;
			}
			finally
			{
				this.isRestoreInProgress = false;
			}
		},
		// The draft the editor writes to is switched before the graph reload and before any
		// autosave can fire: the previous draft is now the backup copy.
		async applyRestoreResult(draftId: ?number, draftRevision: ?number, canUndoRestore: boolean): Promise<void>
		{
			this.setDraftId(draftId ?? 0, true);
			this.setDraftRevision(draftRevision);
			// The restored graph replaces the one the scope was opened on.
			this.exitTemplateBlockScope();
			// The undo bar invites a click, so it appears only when the reload is over: until then every
			// write is locked and the actions offered next to it would silently do nothing.
			this.canUndoRestore = false;

			try
			{
				if (await this.reloadDiagram() === false)
				{
					return;
				}
			}
			catch (error)
			{
				handleResponseError(error);
				this.handleDiagramReloadFailure();

				return;
			}

			this.canUndoRestore = canUndoRestore;
			this.isVersionViewMode = false;
			// The server writes both the restore and its undo into the journal, and neither of them goes
			// through a draft save of this editor: without this the open feed would stay as it was.
			this.lastRecordedChangeAt = Date.now();
			useVersionHistoryStore().clearSelection();
		},
		// The server has already moved on — a restore happened, or the draft was rewritten from
		// elsewhere — while the canvas still shows the graph that was replaced. The editor stays
		// locked past the caller's finally, so no autosave writes the stale graph back: only a page
		// reload gets the user out.
		handleDiagramReloadFailure(): void
		{
			this.isEditorReadonly = true;

			MessageBox.alert(
				Loc.getMessage('BIZPROCDESIGNER_EDITOR_RESTORE_RELOAD_FAILED_MESSAGE') ?? '',
				Loc.getMessage('BIZPROCDESIGNER_EDITOR_RESTORE_RELOAD_FAILED_TITLE') ?? '',
				() => {
					window.location.reload();
				},
				Loc.getMessage('BIZPROCDESIGNER_EDITOR_RESTORE_RELOAD_FAILED_OK') ?? '',
			);
		},
		async handleVersionActionError(error: Error): Promise<void>
		{
			if (await this.handleWriteRejection(error))
			{
				return;
			}

			if (getErrorCode(error) === RESTORE_UNDO_UNAVAILABLE_ERROR_CODE)
			{
				this.canUndoRestore = false;
			}

			useToastStore().addWarning(resolveVersionHistoryErrorMessage(error));
		},
		// Applies incoming agent-graph data to EXISTING blocks: besides Properties/title,
		// the position is applied too. It can change even when Properties did not (the
		// agent shifts a neighboring block when inserting a new one between two) - so
		// coordinates are applied INDEPENDENTLY of the isBlockPropertiesDifferent check.
		// Called only from the agent graph-apply callback (app.js); the agent coordinates
		// must win. The size of an existing block is left alone (see below).
		//
		// Returns the ids of the blocks whose properties differ from the stored ones. The single
		// pass here is the only place that can tell: the blocks are mutated in place, so no diff
		// taken by the caller afterwards would see the previous values.
		updateExistedBlockProperties(newBlocks: Block[]): Set<BlockId>
		{
			if (this.isWriteLocked)
			{
				// Nothing was applied, so nothing changed: the caller reads the returned set.
				return new Set();
			}

			const currentBlockMap: Map<BlockId, Block> = getBlockMap(this.blocks);
			const changedBlockIds: Set<BlockId> = new Set();
			for (const newBlock: Block of newBlocks)
			{
				const currentBlock: ?Block = currentBlockMap.get(newBlock.id);
				if (!currentBlock)
				{
					continue;
				}

				// Compared before anything below is written: node.title is one of the compared
				// fields and the merge overwrites it.
				const isPropertiesDifferent: boolean = isBlockPropertiesDifferent(currentBlock, newBlock);
				if (isPropertiesDifferent)
				{
					changedBlockIds.add(currentBlock.id);
				}

				// Assign a new position/dimensions object so the engine deep-watch
				// (props.blocks → RBush reload) picks up the new coordinate and
				// moves the block. Just in case: apply only when the data is present.
				if (newBlock.position)
				{
					currentBlock.position = { ...newBlock.position };
				}

				// The size of a block that is already on the canvas belongs to the server: it is the
				// side that knows whether this is the same block or a different one, and after a
				// reload the graph is read from storage anyway. So an incoming size is ignored here -
				// a defence against a stale or mistaken server, not a source of truth. A frame is the
				// exception: its rectangle is recomputed from the members it groups on every pass.
				if (newBlock.dimensions && currentBlock.type === NODE_TYPES.FRAME)
				{
					currentBlock.dimensions = { ...newBlock.dimensions };
				}

				// Frame appearance changes independently of Properties, so copy it alongside position and dimensions.
				if (newBlock.node && currentBlock.node)
				{
					for (const key: string of FRAME_STYLE_KEYS)
					{
						if (newBlock.node[key] !== undefined)
						{
							currentBlock.node[key] = copyFrameStyleValue(key, newBlock.node[key]);
						}
					}
				}

				if (
					currentBlock.activity
					&& currentBlock.activity.Properties
					&& newBlock.activity?.Properties
					&& isPropertiesDifferent
				)
				{
					for (const [key: string] of Object.entries(newBlock.activity.Properties))
					{
						// Data comes from the external agent via pull — skip dangerous
						// keys to prevent prototype pollution.
						if (key === '__proto__' || key === 'constructor' || key === 'prototype')
						{
							continue;
						}

						currentBlock.activity.Properties[key] = newBlock.activity.Properties[key];
					}
					currentBlock.node.title = newBlock.node.title;
					currentBlock.activity.ContentBlock = newBlock.activity.ContentBlock;
				}
			}

			return changedBlockIds;
		},
		updateTemplateConstants(event): void
		{
			const { constantsToUpdate, deletedConstantIds } = event.getData();

			if (!this.template.CONSTANTS)
			{
				this.template.CONSTANTS = {};
			}

			let updatedConstants = { ...this.template.CONSTANTS };

			if (Type.isArrayFilled(deletedConstantIds))
			{
				for (const id of deletedConstantIds)
				{
					delete updatedConstants[id];
				}
			}
			updatedConstants = {
				...updatedConstants,
				...constantsToUpdate,
			};

			this.template.CONSTANTS = updatedConstants;
		},
		setSizeAutosizedBlock(blockId: string, width: number, height: number): void
		{
			const blockIndex = this.blocks.findIndex((block) => block.id === blockId);

			if (blockIndex < 0)
			{
				return;
			}

			this.blocks[blockIndex].dimensions.width = width;
			this.blocks[blockIndex].dimensions.height = height;
		},
		async toggleBlockActivation(blockId: BlockId, skipDraft: boolean = false): Promise<void>
		{
			// The switcher of a trigger sits beside the block, outside the top menu the lock hides, so
			// the refusal lives here: the draft behind this action is refused anyway, and the flag flipped
			// locally would leave the published version looking like something it never was.
			if (this.isWriteLocked)
			{
				return;
			}

			const block = this.blocks.find((b) => b.id === blockId);
			if (!block)
			{
				return;
			}

			const newActivatedState = block.activity.Activated === 'Y' ? 'N' : 'Y';
			const actionLabel =	newActivatedState === 'N'
				? (Loc.getMessage('BIZPROCDESIGNER_STORES_DIAGRAM_ACTIVATE_OFF') ?? '')
				: (Loc.getMessage('BIZPROCDESIGNER_STORES_DIAGRAM_ACTIVATE_ON') ?? '')
			;
			const applyChanges = () => {
				block.activity.Activated = newActivatedState;
				this.updateBlockActivityField(blockId, block.activity);
				UI.Notification.Center.notify({
					content: actionLabel,
					autoHideDelay: 4000,
				});
			};

			if (skipDraft)
			{
				applyChanges();

				return;
			}

			try
			{
				applyChanges();
				await this.publicDraft();
			}
			catch (error)
			{
				handleResponseError(error);
			}
		},
		async updateBlockPublishStatus(block: Block): Promise<void>
		{
			this.setBlockCurrentTimestamp(block);
			await this.autosave();
		},
		addBlock(block: Block): void
		{
			this.blocks.push(block);
		},
	},
});
