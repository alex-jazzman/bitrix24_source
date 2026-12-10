/**
 * The session of the draft of the window «Inputs and outputs of the block».
 *
 * The draft is a copy of the contract, the original a copy of the definition taken when the window opened
 * or last saved. The draft is checked by a dry run of the guarded edit a moment after an edit, and saved
 * the way the former form above the canvas saved it: the guarded edit, one step of the history and the
 * draft of the template on the server. The rules of the contract are not repeated here.
 *
 * The types are written as JSDoc and not as annotations: the entry point of this extension is a `.js`
 * file, so the build runs in the JavaScript mode and hands a `.ts` source straight to the bundler.
 */

import { Loc, Runtime } from 'main.core';
import { computed, getCurrentInstance, onBeforeUnmount, ref, shallowReactive, watch } from 'ui.vue3';
import { useHistory } from 'bizprocdesigner.block-diagram';

import { diagramStore } from '../../../entities/blocks/stores/diagram';
import { useTemplateBlocksStore } from '../../../entities/template-blocks/stores/template-blocks.ts';
import { templateBlocksApi } from '../../../entities/template-blocks/api.ts';
import { inputsForPort } from '../../../entities/template-blocks/lib/input-rules.ts';
import { hasDefaultValue } from '../../../entities/template-blocks/lib/type-compatibility.ts';
import { applyEdit, prepareEdit, saveEditSnapshot } from '../edit.ts';
import { addDeclaredInput, reserveContractInputId } from '../declare-input.ts';
import { cloneDraft, isDirty as isDraftDirty, isStale as isDraftStale, setPortInput } from '../lib/contract-draft.ts';
import { collectContractIssues } from '../lib/contract-issues.ts';

// The dry run clones the definition and walks the graph, so it follows the typing instead of every key.
const ISSUES_DELAY = 300;

/**
 * @typedef {'saved'|'refused'|'stale'|'server-error'} ContractSaveResult
 */

/**
 * @typedef {{
 *   getDefinitionId: () => string,
 *   draft: Object,
 *   original: Object,
 *   isSaving: Object,
 *   isDeclaring: Object,
 *   isReadonly: Object,
 *   isStale: Object,
 *   lifecycle: {generation: number, isActive: boolean},
 *   reload: () => void,
 *   collectIssues: () => void,
 * }} ContractSessionState
 */

/**
 * The path of the former form: the guarded edit, one step of the history, the draft on the server.
 *
 * @param {ContractSessionState} state
 * @param {Object} history
 * @returns {Promise<ContractSaveResult>}
 */
async function saveDraft(state, history)
{
	const { getDefinitionId, draft, isSaving, isReadonly, isStale, reload, collectIssues } = state;
	if (isReadonly.value)
	{
		return 'refused';
	}

	if (isStale.value)
	{
		return 'stale';
	}

	const candidate = prepareEdit(getDefinitionId(), (after) => {
		Object.assign(after, { contract: Runtime.clone(draft.value) });
	});
	if (!applyEdit(candidate))
	{
		collectIssues();

		return 'refused';
	}

	// The edit is applied: the draft is clean from here on, whatever the server answers. The original is
	// taken before the next render, which would otherwise see the own edit as a change made elsewhere.
	reload();
	isSaving.value = true;
	try
	{
		await history.makeSnapshot();
		const isSaved = await saveEditSnapshot(Runtime.clone(diagramStore().diagramData));

		return isSaved ? 'saved' : 'server-error';
	}
	finally
	{
		isSaving.value = false;
	}
}

/**
 * Adds an input to the draft under an id reserved on the server. The answer of the server is dropped when
 * anything it was asked for has changed meanwhile.
 *
 * @param {ContractSessionState} state
 * @param {Object} descriptor
 * @param {() => boolean} isDeclarationActive whether the form of the declaration is still open
 * @returns {Promise<boolean>}
 */
async function declareDraftInput(state, descriptor, isDeclarationActive, options)
{
	const { getDefinitionId, draft, original, isSaving, isDeclaring, isReadonly, lifecycle } = state;
	if (isReadonly.value)
	{
		return false;
	}

	const diagram = diagramStore();
	const generation = lifecycle.generation;
	const definitionId = getDefinitionId();
	const templateId = diagram.templateId;
	const scope = diagram.templateBlockScope;
	const draftState = { contract: Runtime.clone(draft.value) };
	const originalState = Runtime.clone(original.value);
	const declarationOptions = Runtime.clone(options);
	const isCurrent = () => lifecycle.isActive && isDeclarationActive() && lifecycle.generation === generation
		&& getDefinitionId() === definitionId
		&& diagram.templateId === templateId && diagram.templateBlockScope === scope
		&& !diagram.isWriteLocked && !isSaving.value
		&& !isDraftDirty(draft.value, draftState) && !isDraftStale(original.value, originalState)
	;

	isDeclaring.value = true;
	try
	{
		const id = await reserveContractInputId(definitionId, isCurrent);
		if (!id || !isCurrent())
		{
			return false;
		}

		return addDeclaredInput(draft.value, id, descriptor, declarationOptions);
	}
	finally
	{
		if (lifecycle.generation === generation)
		{
			isDeclaring.value = false;
		}
	}
}

function watchIssueChanges(diagram, getDefinitionId, definition, draft, collectIssues)
{
	let issuesTimer = null;
	const collectIssuesLater = () => {
		clearTimeout(issuesTimer);
		issuesTimer = setTimeout(collectIssues, ISSUES_DELAY);
	};
	// Only the draft is walked deep, on every key. The definition is replaced part by part by a guarded
	// edit (`applyEdit`), so a shallow look at its parts sees every change without walking its nodes.
	watch(draft, collectIssuesLater, { deep: true });
	watch([
		() => definition.value?.contract,
		() => definition.value?.blocks,
		() => definition.value?.connections,
	], collectIssuesLater);
	watch(() => diagram.connections, collectIssuesLater, { deep: true });
	watch(() => JSON.stringify(diagram.blocks
		.filter((usage) => usage.activity?.Type === 'NodeSubWorkflowActivity'
			&& usage.activity.Properties?.DefinitionId === getDefinitionId())
		.map((usage) => [usage.id, usage.activity.Properties.InputValues])), collectIssuesLater);

	return () => clearTimeout(issuesTimer);
}

function nativeDefaultState(draft, portId, fieldId)
{
	const descriptor = { ...draft?.Inputs?.[fieldId] };
	Reflect.deleteProperty(descriptor, 'Name');
	Reflect.deleteProperty(descriptor, 'Description');
	const port = draft?.ControlInputs?.find(({ Id }) => Id === portId);
	const settings = port && draft.Inputs?.[fieldId] ? inputsForPort(draft, portId)[fieldId] : null;
	const hasDefault = Boolean(settings) && hasDefaultValue(settings);
	const value = hasDefault
		? settings[Object.hasOwn(settings, 'ValueDefault') ? 'ValueDefault' : 'Default'] : undefined;

	return JSON.stringify([descriptor, settings !== null && settings !== undefined,
		hasDefault, value]);
}

// The session owns full native forms: collapsing a port only unmounts its editor, not its pending value.
function createNativeDefaults(state, diagram)
{
	const jobs = shallowReactive(new Map());
	const keyOf = (portId, fieldId) => `${portId}:${fieldId}`;
	const isCurrent = (job) => state.lifecycle.isActive
		&& state.draft.value === job.draft && !state.isReadonly.value && !state.isStale.value
		&& diagram.templateId === job.templateId && diagram.documentTypeSigned === job.documentTypeSigned
		&& diagram.templateBlockScope === job.scope && state.getDefinitionId() === job.definitionId
		&& nativeDefaultState(state.draft.value, job.portId, job.fieldId) === job.modelKey
		&& jobs.get(job.key) === job;
	const cancel = (job) => {
		jobs.delete(job.key);
		job.xhr?.abort();
	};

	const complete = (job) => {
		if (job.promise)
		{
			return job.promise;
		}

		Object.assign(job.error, { value: false });
		Object.assign(job, { promise: extractNativeDefault(job, isCurrent, cancel, state) });

		return job.promise;
	};

	const pending = (portId, fieldId) => {
		const job = jobs.get(keyOf(portId, fieldId));

		return job && isCurrent(job) ? job : null;
	};

	return {
		pending,
		discard(portId, fieldId)
		{
			const job = jobs.get(keyOf(portId, fieldId));
			if (job)
			{
				cancel(job);
			}
		},
		capture(portId, fieldId, fieldName, property, formData)
		{
			if (state.isReadonly.value || state.isStale.value || !state.lifecycle.isActive)
			{
				return null;
			}
			const previous = pending(portId, fieldId);
			if (previous && JSON.stringify(previous.formData) === JSON.stringify(formData))
			{
				return previous;
			}

			if (previous)
			{
				cancel(previous);
			}

			const job = makeNativeDefaultJob(state, diagram, { portId, fieldId, fieldName, property, formData });
			jobs.set(job.key, job);

			return job;
		},
		complete,
		async completeAll()
		{
			const answers = await Promise.all([...jobs.values()]
				.filter((job) => isCurrent(job)).map((job) => complete(job)));

			return answers.every((answer) => answer) && jobs.size === 0;
		},
		hasPending: () => [...jobs.values()].some((job) => isCurrent(job)),
		clear: () => [...jobs.values()].forEach((job) => cancel(job)),
		prune: () => [...jobs.values()].filter((job) => !isCurrent(job)).forEach((job) => cancel(job)),
		watchKeys: () => [...jobs.values()].map((job) => nativeDefaultState(state.draft.value, job.portId, job.fieldId)),
		errors: () => [...jobs.values()].filter((job) => isCurrent(job) && job.error.value).map((job) => ({
			severity: 'error',
			code: 'InputDefaultExtraction',
			text: Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_INPUT_RULE_DEFAULT_INVALID', {
				'#FIELD#': state.draft.value.Inputs[job.fieldId]?.Name || job.fieldId,
				'#PORT#': state.draft.value.ControlInputs.find(({ Id }) => Id === job.portId)?.Title || job.portId,
			}),
			target: { direction: 'input', portId: job.portId, fieldId: job.fieldId },
		})),
	};
}

function makeNativeDefaultJob(state, diagram, fields)
{
	return {
		...fields,
		property: Runtime.clone(fields.property),
		formData: Runtime.clone(fields.formData),
		key: `${fields.portId}:${fields.fieldId}`,
		draft: state.draft.value,
		definitionId: state.getDefinitionId(),
		scope: diagram.templateBlockScope,
		templateId: diagram.templateId,
		documentTypeSigned: diagram.documentTypeSigned,
		modelKey: nativeDefaultState(state.draft.value, fields.portId, fields.fieldId),
		error: ref(false),
		promise: null,
	};
}

async function extractNativeDefault(job, isCurrent, cancel, state)
{
	try
	{
		const answer = await templateBlocksApi.extractInputDefault({
			templateId: job.templateId,
			documentTypeSigned: job.documentTypeSigned,
			property: job.property,
			fieldName: job.fieldName,
			formData: job.formData,
		}, {
			onRequestStart: (xhr) => {
				Object.assign(job, { xhr });
				if (!isCurrent(job))
				{
					xhr.abort();
				}
			},
			timeoutSec: 30,
		});
		if (!isCurrent(job))
		{
			return false;
		}

		if (!answer || !Object.hasOwn(answer, 'value'))
		{
			Object.assign(job.error, { value: true });

			return false;
		}

		Object.assign(job, { canonicalKey: JSON.stringify(answer.value) });
		cancel(job);
		const field = inputsForPort(state.draft.value, job.portId)[job.fieldId];
		setPortInput(state.draft.value, job.portId, job.fieldId, {
			Required: field.Required ?? false, Default: answer.value,
		});

		return true;
	}
	catch
	{
		if (isCurrent(job))
		{
			Object.assign(job.error, { value: true });
		}

		return false;
	}
	finally
	{
		Object.assign(job, { promise: null });
	}
}

async function completePendingForms(pendingInputs, nativeDefaults)
{
	for (const [probe, complete] of pendingInputs)
	{
		if (probe() && !await complete())
		{
			return false;
		}
	}

	return nativeDefaults.completeAll();
}

function declareWithNativeDefaults(state, nativeDefaults, descriptor, isDeclarationActive, options)
{
	if (!nativeDefaults.hasPending())
	{
		return declareDraftInput(state, descriptor, isDeclarationActive, options);
	}
	const generation = state.lifecycle.generation;

	return nativeDefaults.completeAll().then((complete) => {
		if (!complete || state.lifecycle.generation !== generation)
		{
			return false;
		}

		return declareDraftInput(state, descriptor, isDeclarationActive, options);
	});
}

/**
 * @param {() => string} getDefinitionId
 */
export function useContractSession(getDefinitionId)
{
	const diagram = diagramStore();
	const definitions = useTemplateBlocksStore();
	const history = useHistory();

	const draft = ref(null);
	const original = ref(null);
	const isSaving = ref(false);
	const isDeclaring = ref(false);
	const draftIssues = ref([]);
	let nativeDefaults = null;
	const issues = computed(() => [...draftIssues.value, ...(nativeDefaults?.errors() ?? [])]);
	// A reservation of an id is answered by the server later; a reload or an unmount in between makes
	// the answer belong to a draft that is gone.
	const lifecycle = { generation: 0, isActive: true };
	// Forms holding what the person typed and the draft has not got yet, such as the declaration of an input:
	// whether a form holds any, and how it hands that to the draft.
	const pendingInputs = new Map();

	const definition = computed(() => definitions.getDefinition(getDefinitionId()));
	const isDirty = computed(() => draft.value !== null && isDraftDirty(draft.value, original.value));
	const isStale = computed(() => original.value !== null && isDraftStale(original.value, definition.value));
	const isReadonly = computed(() => diagram.isWriteLocked || isSaving.value || isDeclaring.value);

	function collectIssues()
	{
		if (lifecycle.isActive && draft.value !== null)
		{
			draftIssues.value = collectContractIssues({ definitionId: getDefinitionId(), draft: draft.value });
		}
	}

	/**
	 * The reservation asked for meanwhile is left to the server: its answer is dropped, and the session is
	 * editable again at once instead of waiting for it.
	 */
	function cancelDeclaration()
	{
		lifecycle.generation++;
		isDeclaring.value = false;
	}

	function reload()
	{
		cancelDeclaration();
		nativeDefaults?.clear();
		const copy = cloneDraft(definition.value);
		draft.value = copy.draft;
		original.value = copy.original;
		draftIssues.value = [];
	}

	const state = {
		getDefinitionId,
		draft,
		original,
		isSaving,
		isDeclaring,
		isReadonly,
		isStale,
		lifecycle,
		reload,
		collectIssues,
	};
	nativeDefaults = createNativeDefaults(state, diagram);
	watch(() => [isReadonly.value, isStale.value, diagram.templateId, diagram.documentTypeSigned,
		diagram.templateBlockScope, nativeDefaults.watchKeys()], nativeDefaults.prune, { flush: 'sync' });

	watch(getDefinitionId, reload, { immediate: true });
	const cancelIssues = watchIssueChanges(diagram, getDefinitionId, definition, draft, collectIssues);
	// The usages may already lack what the contract asks of them: the footer tells it from the opening on.
	collectIssues();

	if (getCurrentInstance())
	{
		onBeforeUnmount(() => {
			cancelIssues();
			lifecycle.isActive = false;
			lifecycle.generation++;
			nativeDefaults.clear();
		});
	}

	return {
		draft,
		original,
		isDirty,
		isStale,
		isReadonly,
		isSaving,
		isDeclaring,
		issues,
		reload,
		cancelDeclaration,
		pendingNativeDefault: nativeDefaults.pending,
		discardNativeDefault: nativeDefaults.discard,
		captureNativeDefault: nativeDefaults.capture,
		completeNativeDefault: nativeDefaults.complete,
		nativeDefaultError: (portId, fieldId) => nativeDefaults.pending(portId, fieldId)?.error.value ?? false,
		/**
		 * @param {() => boolean} probe whether the form holds what leaving the window would drop
		 * @param {() => Promise<boolean>} complete hands what the form holds to the draft, false if it could not
		 * @returns {() => void} the release of the probe
		 */
		holdPendingInput: (probe, complete = async () => false) => {
			pendingInputs.set(probe, complete);

			return () => pendingInputs.delete(probe);
		},
		/** @returns {boolean} */
		hasPendingInput: () => nativeDefaults.hasPending() || [...pendingInputs.keys()].some((probe) => probe()),
		/**
		 * Hands to the draft what the forms hold, form by form, and stops at the first that could not.
		 *
		 * @returns {Promise<boolean>}
		 */
		completePendingInputs: () => completePendingForms(pendingInputs, nativeDefaults),
		/** @returns {Promise<ContractSaveResult>} */
		save: async () => (await nativeDefaults.completeAll() ? saveDraft(state, history) : 'refused'),
		/**
		 * @param {Object} descriptor
		 * @param {() => boolean} isDeclarationActive
		 * @returns {Promise<boolean>}
		 */
		declareInput: (descriptor, isDeclarationActive = () => true, options = {}) => {
			return declareWithNativeDefaults(state, nativeDefaults, descriptor, isDeclarationActive, options);
		},
	};
}
