type ProofRecord = { origin: 'upload' | 'selected', objectIds: number[], proof: string };

export class DiskProofTransport
{
	#scopeInput: HTMLInputElement;
	#proofInput: HTMLInputElement;
	#records: ProofRecord[] = [];

	constructor(
		container: HTMLElement,
		ufId: number,
		valueIndex: number,
		signedScope: string,
		fieldNames: { scope: string, proofs: string },
	)
	{
		this.#scopeInput = document.createElement('input');
		this.#scopeInput.type = 'hidden';
		this.#scopeInput.name = `${fieldNames.scope}[${ufId}][${valueIndex}]`;
		this.#scopeInput.value = signedScope;

		this.#proofInput = document.createElement('input');
		this.#proofInput.type = 'hidden';
		this.#proofInput.name = `${fieldNames.proofs}[${ufId}][${valueIndex}]`;
		this.#proofInput.value = '[]';
		container.append(this.#scopeInput, this.#proofInput);
	}

	addUpload(serverFileId: string, proof: string): void
	{
		const objectId = this.#parseObjectId(serverFileId);
		if (objectId !== null && proof.length > 0)
		{
			this.#add({ origin: 'upload', objectIds: [objectId], proof });
		}
	}

	addSelection(serverFileIds: string[], proof: string): void
	{
		const objectIds = serverFileIds.map((id): number | null => this.#parseObjectId(id));
		if (objectIds.length > 0 && objectIds.every((id): boolean => id !== null) && proof.length > 0)
		{
			this.#add({ origin: 'selected', objectIds: objectIds as number[], proof });
		}
	}

	sync(activeIds: Set<string> | null): void
	{
		this.#proofInput.value = JSON.stringify(activeIds === null ? [] : this.#records.filter((record): boolean => {
			return record.objectIds.some((id): boolean => activeIds.has(`n${id}`));
		}));
	}

	destroy(): void
	{
		this.#scopeInput.remove();
		this.#proofInput.remove();
		this.#records = [];
	}

	#add(record: ProofRecord): void
	{
		if (!this.#records.some((existing): boolean => existing.proof === record.proof))
		{
			this.#records.push(record);
		}
	}

	#parseObjectId(serverFileId: string): number | null
	{
		const match = /^n([1-9]\d*)$/.exec(serverFileId);
		const id = match ? Number(match[1]) : 0;

		return Number.isSafeInteger(id) && id > 0 ? id : null;
	}
}
