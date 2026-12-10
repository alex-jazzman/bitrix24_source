type PaginationStateParams = {
	pageSize: number,
	currentPage: number,
	desiredWindowDepth?: number,
};

type PageResult = {
	pageNumber: number,
	rawItemCount: number,
};

type RefreshPageResult = PageResult & {
	items: Array,
};

type LoadingToken = {
	revision: number,
};

export type PageToken = LoadingToken & {
	pageNumber: number,
};

export type RefreshToken = LoadingToken & {
	operationId: number,
	mutationRevision: number,
	pages: Array<RefreshPageResult>,
};

export type RefreshCommit = {
	operationId: number,
	revision: number,
	mutationRevision: number,
	items: Array,
	currentPage: number,
	desiredWindowDepth: number,
	hasMore: boolean,
	retry: boolean,
	error: boolean,
};

export class PlannedSprintPaginationState
{
	constructor(params: PaginationStateParams)
	{
		this.pageSize = Math.max(1, parseInt(params.pageSize, 10) || 1);
		this.currentPage = Math.max(1, parseInt(params.currentPage, 10) || 1);
		this.desiredWindowDepth = Math.max(
			this.currentPage,
			parseInt(params.desiredWindowDepth, 10) || 1,
		);
		this.hasMore = true;
		this.allItemsLoaded = false;
		this.emptyPageRepeatCount = 0;
		this.loadAllRequest = null;
		this.revision = 0;
		this.mutationRevision = 0;
		this.status = 'ready';
		this.activeLoaderTokens = new Set();
		this.currentRefreshToken = null;
		this.pendingRefreshOperationId = null;
		this.automaticRetryOperationId = null;
	}

	beginRefresh(operationId: number): RefreshToken
	{
		this.revision++;
		if (this.automaticRetryOperationId !== operationId)
		{
			this.automaticRetryOperationId = null;
		}

		const token = {
			operationId,
			revision: this.revision,
			mutationRevision: this.mutationRevision,
			pages: [],
		};
		this.currentRefreshToken = token;
		this.pendingRefreshOperationId = null;
		this.status = 'refreshing';
		this.activeLoaderTokens.add(token);

		return token;
	}

	acceptPage(token: RefreshToken, result: RefreshPageResult): void
	{
		if (this.currentRefreshToken !== token)
		{
			return;
		}

		token.pages.push(result);
	}

	completeRefresh(token: RefreshToken): ?RefreshCommit
	{
		this.activeLoaderTokens.delete(token);
		if (this.currentRefreshToken !== token)
		{
			return null;
		}

		this.currentRefreshToken = null;
		if (token.mutationRevision !== this.mutationRevision)
		{
			if (this.automaticRetryOperationId !== token.operationId)
			{
				this.automaticRetryOperationId = token.operationId;
				this.status = 'retry';

				return this.#createRefreshCommit(token, { retry: true });
			}

			this.status = 'error';

			return this.#createRefreshCommit(token, { error: true });
		}

		const lastPage = token.pages.at(-1);
		this.pendingRefreshOperationId = token.operationId;

		return this.#createRefreshCommit(token, {
			currentPage: lastPage?.pageNumber ?? 1,
			hasMore: Boolean(lastPage) && lastPage.rawItemCount >= this.pageSize,
		});
	}

	commitRefresh(commit: RefreshCommit): void
	{
		if (commit.retry || commit.error)
		{
			return;
		}

		this.currentPage = commit.currentPage;
		this.hasMore = commit.hasMore;
		this.allItemsLoaded = !commit.hasMore;
		this.emptyPageRepeatCount = 0;
		this.automaticRetryOperationId = null;
		this.pendingRefreshOperationId = null;
		this.status = 'ready';
	}

	validateRefreshCommit(commit: RefreshCommit): RefreshCommit
	{
		if (commit.retry || commit.error)
		{
			return commit;
		}

		const isCurrent = (
			this.pendingRefreshOperationId === commit.operationId
			&& this.status === 'refreshing'
		);
		const hasCurrentRevision = (
			commit.revision === this.revision
			&& commit.mutationRevision === this.mutationRevision
		);
		if (isCurrent && hasCurrentRevision)
		{
			return commit;
		}

		if (!isCurrent)
		{
			return { ...commit, error: true };
		}

		this.pendingRefreshOperationId = null;
		if (this.automaticRetryOperationId !== commit.operationId)
		{
			this.automaticRetryOperationId = commit.operationId;
			this.status = 'retry';

			return { ...commit, retry: true };
		}

		this.status = 'error';

		return { ...commit, error: true };
	}

	failRefresh(token: RefreshToken): void
	{
		this.activeLoaderTokens.delete(token);
		if (this.currentRefreshToken !== token)
		{
			return;
		}

		this.currentRefreshToken = null;
		this.status = 'error';
	}

	failRefreshOperation(operationId: number): boolean
	{
		const token = this.currentRefreshToken;
		if (token?.operationId === operationId)
		{
			this.failRefresh(token);

			return true;
		}

		if (this.pendingRefreshOperationId !== operationId)
		{
			return false;
		}

		this.pendingRefreshOperationId = null;
		this.status = 'error';

		return true;
	}

	markMutation(): void
	{
		this.mutationRevision++;
		this.revision++;
	}

	isRefreshing(): boolean
	{
		return this.status === 'refreshing' || this.status === 'retry';
	}

	invalidate(): void
	{
		this.revision++;
		this.currentRefreshToken = null;
		this.loadAllRequest = null;
	}

	beginNextPage(): ?PageToken
	{
		if (this.status !== 'ready' || !this.hasMore)
		{
			return null;
		}

		const token = {
			revision: this.revision,
			pageNumber: this.currentPage + 1,
		};
		this.activeLoaderTokens.add(token);

		return token;
	}

	completeNextPage(token: PageToken, result: PageResult): boolean
	{
		this.activeLoaderTokens.delete(token);
		if (token.revision !== this.revision)
		{
			return false;
		}

		this.currentPage = result.pageNumber;
		this.desiredWindowDepth = Math.max(this.desiredWindowDepth, result.pageNumber);
		this.hasMore = result.rawItemCount >= this.pageSize;
		this.allItemsLoaded = !this.hasMore;
		this.emptyPageRepeatCount = result.rawItemCount === 0 ? this.emptyPageRepeatCount + 1 : 0;

		return true;
	}

	failNextPage(token: PageToken): boolean
	{
		this.activeLoaderTokens.delete(token);

		return token.revision === this.revision;
	}

	beginLoadAll(request: Promise): LoadingToken
	{
		const token = { revision: this.revision };
		this.loadAllRequest = request;
		this.activeLoaderTokens.add(token);

		return token;
	}

	completeLoadAll(token: LoadingToken): boolean
	{
		this.activeLoaderTokens.delete(token);
		if (token.revision !== this.revision)
		{
			return false;
		}

		this.loadAllRequest = null;
		this.hasMore = false;
		this.allItemsLoaded = true;

		return true;
	}

	#createRefreshCommit(
		token: RefreshToken,
		options: {
			retry?: boolean,
			error?: boolean,
			currentPage?: number,
			hasMore?: boolean,
		} = {},
	): RefreshCommit
	{
		const uniqueItems = new Map();
		token.pages.forEach(({ items }) => {
			items.forEach((item) => {
				const id = item?.id ?? item?.ID ?? item?.getId?.();
				uniqueItems.set(id ?? item, item);
			});
		});

		return {
			operationId: token.operationId,
			revision: token.revision,
			mutationRevision: token.mutationRevision,
			items: [...uniqueItems.values()],
			currentPage: options.currentPage ?? this.currentPage,
			desiredWindowDepth: this.desiredWindowDepth,
			hasMore: options.hasMore ?? this.hasMore,
			retry: options.retry === true,
			error: options.error === true,
		};
	}
}
