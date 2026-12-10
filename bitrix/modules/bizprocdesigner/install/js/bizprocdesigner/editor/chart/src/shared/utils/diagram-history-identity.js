type Item = { id: string };
type Block = Item;
type Connection = Item & {
	sourceBlockId: string,
	targetBlockId: string,
	sourcePortId: string,
	targetPortId: string,
};

export type HistoryIdentitySnapshot = {
	blocks: Array<{ id: string, key: string }>,
	connections: Array<{
		id: string,
		key: string,
		sourceKey: string,
		targetKey: string,
		sourcePortId: string,
		targetPortId: string,
	}>,
};

type Classification = 'rename' | 'unchanged' | 'structural';

const IDENTITIES = new WeakMap();

function signature(connection: Connection, blockKeys: Map<string, string>): string
{
	return JSON.stringify([
		blockKeys.get(connection.sourceBlockId),
		blockKeys.get(connection.targetBlockId),
		connection.sourcePortId,
		connection.targetPortId,
	]);
}

function sameKeys(left: Array<{ key: string }>, right: Array<{ key: string }>): boolean
{
	const rightKeys = new Set(right.map(({ key }) => key));

	return left.length === right.length
		&& rightKeys.size === right.length
		&& left.every(({ key }) => rightKeys.has(key));
}

class DiagramHistoryIdentity
{
	#nextKey = 0;
	#blockObjects = new WeakMap();
	#connectionObjects = new WeakMap();
	#blockIds = new Map();
	#connectionIds = new Map();
	#blocks = new Map();
	#connections: Array<Connection> = [];
	#connectionSignatures = new Map();
	#restored: HistoryIdentitySnapshot | null = null;

	#newKey(): string
	{
		this.#nextKey += 1;

		return `history:${this.#nextKey}`;
	}

	reconcile(blocks: Array<Block>, connections: Array<Connection>): void
	{
		const restoredBlocks = new Map(this.#restored?.blocks.map(({ id, key }) => [id, key]) ?? []);
		const restoredConnections = new Map(this.#restored?.connections.map(({ id, key }) => [id, key]) ?? []);
		const nextBlockIds = new Map();
		const nextBlocks = new Map();

		for (const block of blocks)
		{
			const key = restoredBlocks.get(block.id)
				?? this.#blockObjects.get(block)
				?? this.#blockIds.get(block.id)
				?? this.#newKey();
			this.#blockObjects.set(block, key);
			nextBlockIds.set(block.id, key);
			nextBlocks.set(key, block);
		}

		const previousBySignature = new Map();
		const previousIdsByKey = new Map([...this.#blockIds].map(([id, key]) => [key, id]));
		const renamedKeys = new Set(
			[...nextBlockIds]
				.filter(([id, key]) => previousIdsByKey.has(key) && previousIdsByKey.get(key) !== id)
				.map(([, key]) => key),
		);
		for (const [key, connectionSignature] of this.#connectionSignatures)
		{
			const matches = previousBySignature.get(connectionSignature) ?? [];
			matches.push(key);
			previousBySignature.set(connectionSignature, matches);
		}

		const nextConnectionIds = new Map();
		const nextConnectionSignatures = new Map();
		const usedKeys = new Set();
		for (const connection of connections)
		{
			const connectionSignature = signature(connection, nextBlockIds);
			const matchingKeys = previousBySignature.get(connectionSignature) ?? [];
			const endpointRenamed = renamedKeys.has(nextBlockIds.get(connection.sourceBlockId))
				|| renamedKeys.has(nextBlockIds.get(connection.targetBlockId));
			const matchingKey = endpointRenamed ? matchingKeys.find((key) => !usedKeys.has(key)) : undefined;
			const candidate = restoredConnections.get(connection.id)
				?? this.#connectionObjects.get(connection)
				?? this.#connectionIds.get(connection.id)
				?? matchingKey;
			const key = candidate !== undefined && !usedKeys.has(candidate) ? candidate : this.#newKey();
			this.#connectionObjects.set(connection, key);
			nextConnectionIds.set(connection.id, key);
			nextConnectionSignatures.set(key, connectionSignature);
			usedKeys.add(key);
		}

		this.#blockIds = nextBlockIds;
		this.#connectionIds = nextConnectionIds;
		this.#blocks = nextBlocks;
		this.#connections = connections;
		this.#connectionSignatures = nextConnectionSignatures;
		this.#restored = null;
	}

	capture(): HistoryIdentitySnapshot
	{
		return {
			blocks: [...this.#blocks].map(([key, { id }]) => ({ id, key })),
			connections: this.#connections.map((connection) => ({
				id: connection.id,
				key: this.#connectionObjects.get(connection),
				sourceKey: this.#blockIds.get(connection.sourceBlockId),
				targetKey: this.#blockIds.get(connection.targetBlockId),
				sourcePortId: connection.sourcePortId,
				targetPortId: connection.targetPortId,
			})),
		};
	}

	restore(snapshot: HistoryIdentitySnapshot): void
	{
		this.#restored = snapshot;
		for (const { key } of [...snapshot.blocks, ...snapshot.connections])
		{
			const number = Number(key.slice('history:'.length));
			if (key.startsWith('history:') && Number.isInteger(number))
			{
				this.#nextKey = Math.max(this.#nextKey, number);
			}
		}
	}

	resolveBlock(key: string): Block | null
	{
		return this.#blocks.get(key) ?? null;
	}

	classify(before: HistoryIdentitySnapshot, after: HistoryIdentitySnapshot): Classification
	{
		if (!sameKeys(before.blocks, after.blocks) || !sameKeys(before.connections, after.connections))
		{
			return 'structural';
		}

		const afterConnections = new Map(after.connections.map((connection) => [connection.key, connection]));
		if (before.connections.some((connection) => {
			const current = afterConnections.get(connection.key);

			return current?.sourceKey !== connection.sourceKey
				|| current?.targetKey !== connection.targetKey
				|| current?.sourcePortId !== connection.sourcePortId
				|| current?.targetPortId !== connection.targetPortId;
		}))
		{
			return 'structural';
		}

		const afterBlocks = new Map(after.blocks.map((block) => [block.key, block.id]));

		return before.blocks.some((block) => afterBlocks.get(block.key) !== block.id) ? 'rename' : 'unchanged';
	}
}

export function createDiagramHistoryIdentity(): DiagramHistoryIdentity
{
	return new DiagramHistoryIdentity();
}

export function getDiagramHistoryIdentity(diagramStore: Object): DiagramHistoryIdentity
{
	let identity = IDENTITIES.get(diagramStore);
	if (identity === undefined)
	{
		identity = createDiagramHistoryIdentity();
		IDENTITIES.set(diagramStore, identity);
	}

	return identity;
}
