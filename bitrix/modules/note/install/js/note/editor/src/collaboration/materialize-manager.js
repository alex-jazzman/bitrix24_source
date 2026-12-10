import { getDocumentService } from '../application/document-service';

// Non-destructive sibling of CompactManager: it ships the current markdown + uptoId so the server
// can refresh CONTENT_UPDATED_AT, but never touches the patch journal or the yjsState snapshot.
// Idempotent by a cheap markdown hash so the many work-boundary triggers (typing pause, finishEdit,
// visibilitychange, idle, softReconnect, SPA teardown) collapse to at most one send per change.
export class MaterializeManager
{
	#documentId: number;
	#lastMaterializedHash: string | null;
	#lastMaterializedUpto: number;
	#inFlightKey: string | null;
	#inFlight: Promise<void> | null;

	constructor({ documentId }: { documentId: number })
	{
		this.#documentId = documentId;
		this.#lastMaterializedHash = null;
		this.#lastMaterializedUpto = 0;
		this.#inFlightKey = null;
		this.#inFlight = null;
	}

	async materialize(
		{ getEditorMarkdown, getUptoId }: {
			getEditorMarkdown: () => string | null,
			getUptoId: () => number,
		},
	): Promise<void>
	{
		const markdown = typeof getEditorMarkdown === 'function' ? getEditorMarkdown() : null;
		if (typeof markdown !== 'string')
		{
			return;
		}

		const uptoId = Number(typeof getUptoId === 'function' ? getUptoId() : 0) || 0;
		const hash = this.#cheapHash(markdown);
		if (hash === this.#lastMaterializedHash && uptoId <= this.#lastMaterializedUpto)
		{
			return; // text and cursor unchanged since the last successful materialize
		}

		// The hash above only de-dupes against a FINISHED send. Boundaries love to arrive together — a
		// typing pause, leaving edit mode, the tab going hidden and the provider being torn down all land
		// within the same moment — and without this every one of them would ship the same full markdown
		// over its own request. Joining the in-flight send makes them one. The slot clears in finally, so
		// a failed or locked attempt is retried, and a send for different text/cursor never joins the
		// wrong request.
		const key = `${hash}:${uptoId}`;
		if (this.#inFlight !== null && this.#inFlightKey === key)
		{
			return this.#inFlight;
		}

		this.#inFlightKey = key;
		this.#inFlight = this.#send(markdown, uptoId, hash).finally(() => {
			if (this.#inFlightKey === key)
			{
				this.#inFlightKey = null;
				this.#inFlight = null;
			}
		});

		return this.#inFlight;
	}

	async #send(markdown: string, uptoId: number, hash: string): Promise<void>
	{
		try
		{
			const response = await getDocumentService().materialize({
				documentId: this.#documentId,
				markdown,
				uptoId,
			});

			const data = response;
			if (data?.locked)
			{
				return; // someone else holds the compact lock — skip this tick, retry on the next trigger
			}

			// `applied` is the forward-only guard's answer: it refused this cursor and stored nothing, so
			// remembering the text as materialized would mean never sending it again. A server still on the
			// previous contract answers without the field, where `success` carried that same meaning.
			const applied = data?.applied ?? Boolean(data?.success);
			// Sends with different keys do not join, so two can be in flight at once and their answers can
			// come back in the other order. The cursor check keeps the later answer from rolling the
			// watermark back.
			if (applied && uptoId >= this.#lastMaterializedUpto)
			{
				this.#lastMaterializedHash = hash;
				this.#lastMaterializedUpto = uptoId;
			}
		}
		catch
		{
			// Materialize errors are non-fatal — the next trigger or compaction carries the text.
		}
	}

	// Cheap, non-cryptographic hash (djb2 over char codes, prefixed with length). Only needs to
	// answer "did the markdown change" — collisions across genuinely different text are acceptable.
	#cheapHash(text: string): string
	{
		let hash = 5381;
		for (let i = 0; i < text.length; i++)
		{
			hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
		}

		return `${text.length}:${hash}`;
	}
}
