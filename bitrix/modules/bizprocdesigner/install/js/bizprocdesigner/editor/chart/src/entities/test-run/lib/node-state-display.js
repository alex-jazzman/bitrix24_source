import { MIN_RUNNING_DISPLAY_MS, TEST_RUN_NODE_STATES, type TestRunNodeState } from '../constants';

type NodeStates = { [blockId: string]: TestRunNodeState };

export type NodeStateChange = {
	blockId: string;
	state: TestRunNodeState;
	// A skip is a new attempt of the node that never started: there is no running to play for it.
	skipped?: boolean;
};

export class NodeStateDisplay
{
	#onChange: (states: NodeStates) => void;
	#actual: NodeStates = {};
	#displayed: NodeStates = {};
	#runningSince: { [blockId: string]: number } = {};
	#holdTimers: Map<string, number> = new Map();
	#queue: string[] = [];
	// Nodes whose last attempt has a start in the traces: only those may be played as running.
	#recordedStarts: Set<string> = new Set();
	#queueTimer: number | null = null;
	#isChanged: boolean = false;

	constructor(onChange: (states: NodeStates) => void)
	{
		this.#onChange = onChange;
	}

	apply(changes: NodeStateChange[], canReplay: boolean): void
	{
		// the journal repeats a trace of a node (a second close comes after the next node starts)
		const newChanges = changes.filter(({ blockId, state }) => state !== this.#displayed[blockId]);

		changes.forEach(({ blockId, state, skipped }) => {
			if (state === TEST_RUN_NODE_STATES.RUNNING)
			{
				this.#recordStart(blockId);
			}
			else if (skipped === true)
			{
				this.#recordedStarts.delete(blockId);
				this.#queue = this.#queue.filter((queuedBlockId) => queuedBlockId !== blockId);
			}

			this.#actual[blockId] = state;
		});

		new Set(newChanges.map(({ blockId }) => blockId)).forEach((blockId) => {
			this.#showActual(blockId, canReplay);
		});

		this.#playNext();
		this.#publish();
	}

	settle(): void
	{
		this.#clearTimers();
		Object.entries(this.#actual).forEach(([blockId, state]) => this.#display(blockId, state));
		this.#isChanged = true;
		this.#publish();
	}

	reset(): void
	{
		this.#clearTimers();
		this.#actual = {};
		this.#displayed = {};
		this.#runningSince = {};
		this.#recordedStarts.clear();
		this.#isChanged = true;
		this.#publish();
	}

	/**
	 * A new execution of a node already shown running starts its own minimum, and the hold of the close of
	 * the previous execution has nothing left to show.
	 */
	#recordStart(blockId: string): void
	{
		this.#recordedStarts.add(blockId);
		if (this.#displayed[blockId] !== TEST_RUN_NODE_STATES.RUNNING || this.#queue.includes(blockId))
		{
			return;
		}

		clearTimeout(this.#holdTimers.get(blockId));
		this.#holdTimers.delete(blockId);
		this.#runningSince[blockId] = Date.now();
	}

	#showActual(blockId: string, canReplay: boolean): void
	{
		const state = this.#actual[blockId];
		if (!this.#recordedStarts.has(blockId) && state !== TEST_RUN_NODE_STATES.RUNNING)
		{
			clearTimeout(this.#holdTimers.get(blockId));
			this.#holdTimers.delete(blockId);
			this.#display(blockId, state);

			return;
		}

		if (this.#queue.includes(blockId))
		{
			return;
		}

		if (this.#displayed[blockId] === TEST_RUN_NODE_STATES.RUNNING)
		{
			this.#holdRunning(blockId);

			return;
		}

		if (canReplay && (this.#isReplaying() || state !== TEST_RUN_NODE_STATES.RUNNING))
		{
			this.#queue.push(blockId);

			return;
		}

		this.#display(blockId, state);
	}

	#holdRunning(blockId: string): void
	{
		clearTimeout(this.#holdTimers.get(blockId));
		this.#holdTimers.delete(blockId);

		if (this.#actual[blockId] === TEST_RUN_NODE_STATES.RUNNING)
		{
			return;
		}

		const remaining = this.#runningSince[blockId] + MIN_RUNNING_DISPLAY_MS - Date.now();
		if (remaining <= 0)
		{
			this.#display(blockId, this.#actual[blockId]);

			return;
		}

		this.#holdTimers.set(blockId, setTimeout(() => {
			this.#holdTimers.delete(blockId);
			this.#display(blockId, this.#actual[blockId]);
			this.#publish();
		}, remaining));
	}

	#playNext(): void
	{
		if (this.#queueTimer !== null || this.#queue.length === 0)
		{
			return;
		}

		const blockId = this.#queue.shift();
		this.#display(blockId, TEST_RUN_NODE_STATES.RUNNING);

		this.#queueTimer = setTimeout(() => {
			this.#queueTimer = null;
			this.#holdRunning(blockId);
			this.#playNext();
			this.#publish();
		}, MIN_RUNNING_DISPLAY_MS);
	}

	#isReplaying(): boolean
	{
		return this.#queueTimer !== null || this.#queue.length > 0;
	}

	#display(blockId: string, state: TestRunNodeState): void
	{
		if (state === TEST_RUN_NODE_STATES.RUNNING && this.#displayed[blockId] !== TEST_RUN_NODE_STATES.RUNNING)
		{
			this.#runningSince[blockId] = Date.now();
		}

		this.#isChanged ||= this.#displayed[blockId] !== state;
		this.#displayed[blockId] = state;
		if (state !== TEST_RUN_NODE_STATES.RUNNING)
		{
			this.#recordedStarts.delete(blockId);
		}
	}

	#publish(): void
	{
		if (!this.#isChanged)
		{
			return;
		}

		this.#isChanged = false;
		this.#onChange({ ...this.#displayed });
	}

	#clearTimers(): void
	{
		this.#holdTimers.forEach((timerId) => clearTimeout(timerId));
		this.#holdTimers.clear();
		clearTimeout(this.#queueTimer);
		this.#queueTimer = null;
		this.#queue = [];
	}
}
