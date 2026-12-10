import { Loc } from 'main.core';
import { ref, type VueRefValue } from 'ui.vue3';

import { debugBarApi, projectTraceLabels } from '../../../entities/debug-bar/api';
import { DEBUG_BAR_CONFIG, DEBUG_BAR_ERROR_MESSAGES } from '../../../entities/debug-bar/index.js';
import { type DebugTraceSchema, type TestRunNodeSnapshot } from '../../../entities/debug-bar/types';
import { useToastStore } from '../../../shared/stores';
import { handleResponseError } from '../../../shared/utils';

type TracePageRequest = {
	sessionId: number,
	page: number,
	setLoading: (isLoading: boolean) => void,
	apply: (response: DebugTraceSchema[] | null) => void,
};

type TraceReader = {
	select: (sessionId: number | null) => void,
	read: (request: TracePageRequest) => Promise<void>,
};

/**
 * Reads the journal of the selected session page by page. Only the answers of the last selection land:
 * a session selected later makes the earlier ones stale. The traces of a protected session are labelled
 * by the node snapshot read before its first page.
 */
function createTraceReader(isProtectedSession: (sessionId: number) => boolean): TraceReader
{
	let selection = 0;
	let isProtected = false;
	let nodeSnapshot: TestRunNodeSnapshot | null = null;

	async function fetchPage(
		sessionId: number,
		page: number,
		isCurrent: () => boolean,
	): Promise<DebugTraceSchema[] | null>
	{
		if (page === 1 && isProtected)
		{
			// the journal is read without labels rather than not at all
			const snapshot = await debugBarApi.getNodeSnapshot(sessionId).catch(() => null);
			if (!isCurrent())
			{
				return null;
			}

			nodeSnapshot = snapshot;
		}

		const response = await debugBarApi.loadTraces({ debugSessionId: sessionId, page });

		return response && isProtected ? projectTraceLabels(response, nodeSnapshot) : response;
	}

	return {
		select(sessionId: number | null): void
		{
			selection++;
			isProtected = sessionId !== null && isProtectedSession(sessionId);
			nodeSnapshot = null;
		},
		async read({ sessionId, page, setLoading, apply }: TracePageRequest): Promise<void>
		{
			const readSelection = selection;
			const isCurrent = (): boolean => readSelection === selection;
			setLoading(true);

			try
			{
				const response = await fetchPage(sessionId, page, isCurrent);
				if (isCurrent())
				{
					apply(response);
				}
			}
			catch (error)
			{
				handleResponseError(error);
			}
			finally
			{
				if (isCurrent())
				{
					setLoading(false);
				}
			}
		},
	};
}

export function useDebugTraces(
	isProtectedSession: (sessionId: number) => boolean = () => false,
): {traces: VueRefValue}
{
	const traces = ref([]);
	const isLoadingTraces = ref(false);
	const isLoadingMoreTraces = ref(false);
	const currentTracesPage = ref(1);
	const hasMoreTraces = ref(false);
	const currentSessionId = ref(null);
	const traceReader = createTraceReader(isProtectedSession);
	const toastStore = useToastStore();

	async function loadTraces(sessionId: number): Promise<void>
	{
		if (!sessionId)
		{
			return;
		}

		traceReader.select(sessionId);
		currentSessionId.value = sessionId;
		currentTracesPage.value = 1;
		// a further page of the previous selection still on its way will not land any more
		isLoadingMoreTraces.value = false;

		await traceReader.read({
			sessionId,
			page: 1,
			setLoading: (isLoading: boolean): void => {
				isLoadingTraces.value = isLoading;
			},
			apply: (response: DebugTraceSchema[] | null): void => {
				if (response)
				{
					traces.value = response;
					hasMoreTraces.value = response.length >= DEBUG_BAR_CONFIG.DEFAULT_TRACES_PAGE_SIZE;
				}
				else
				{
					traces.value = [];
					hasMoreTraces.value = false;
					toastStore.addWarning(Loc.getMessage(DEBUG_BAR_ERROR_MESSAGES.TRACES_ERROR));
				}
			},
		});
	}

	async function loadMoreTraces(): Promise<void>
	{
		if (!currentSessionId.value || isLoadingMoreTraces.value)
		{
			return;
		}

		const nextPage = currentTracesPage.value + 1;

		await traceReader.read({
			sessionId: currentSessionId.value,
			page: nextPage,
			setLoading: (isLoading: boolean): void => {
				isLoadingMoreTraces.value = isLoading;
			},
			apply: (response: DebugTraceSchema[] | null): void => {
				if (response && response.length > 0)
				{
					traces.value = [...traces.value, ...response];
					currentTracesPage.value = nextPage;
					hasMoreTraces.value = response.length >= DEBUG_BAR_CONFIG.DEFAULT_TRACES_PAGE_SIZE;
				}
				else
				{
					hasMoreTraces.value = false;
				}
			},
		});
	}

	function clearTraces()
	{
		traceReader.select(null);
		traces.value = [];
		isLoadingTraces.value = false;
		isLoadingMoreTraces.value = false;
		currentTracesPage.value = 1;
		hasMoreTraces.value = false;
		currentSessionId.value = null;
	}

	return {
		traces,
		isLoadingTraces,
		isLoadingMoreTraces,
		hasMoreTraces,
		loadTraces,
		loadMoreTraces,
		clearTraces,
	};
}
