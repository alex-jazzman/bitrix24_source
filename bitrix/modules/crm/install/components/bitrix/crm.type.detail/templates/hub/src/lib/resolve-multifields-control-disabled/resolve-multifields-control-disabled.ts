// The multifields switch needs the schema of the type only to be turned on, so it is locked only when
// the server reports the schema as not ready and the saved setting is off. savedFlag is the committed
// snapshot, not the value on screen: switching the flag off locks the switch only once that is saved.
// An absent param (an older server) never locks it.
export function resolveMultifieldsControlDisabled(schemaReady: boolean | undefined, savedFlag: boolean): boolean
{
	return schemaReady === false && !savedFlag;
}
