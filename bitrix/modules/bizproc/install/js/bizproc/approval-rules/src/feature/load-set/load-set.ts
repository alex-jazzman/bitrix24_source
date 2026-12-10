import { type ApprovalRulesState } from '../../const/types';
import { Backend } from '../../infrastructure/service/backend/backend';

/**
 * Everything the editor opens on: the own set of the employee, the sets their heads handed them, both
 * personal switches and the fields of the document type the rules are written for. One call - the
 * editor never opens half-read.
 */
export async function loadState(documentType: string | null = null): Promise<ApprovalRulesState>
{
	return Backend.get(documentType);
}
