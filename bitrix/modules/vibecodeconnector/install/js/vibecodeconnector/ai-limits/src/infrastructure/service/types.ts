import { type OperationSelector, type ResetBody, type Scope } from '../../const/types';

export interface LimitsSource
{
	load(scope: Scope, refresh?: boolean): Promise<unknown>;
}

export interface ResetTransport
{
	reset(scope: Scope, body: ResetBody): Promise<unknown>;
	operation(scope: Scope, selector: OperationSelector): Promise<unknown>;
}
