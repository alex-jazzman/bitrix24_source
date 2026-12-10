export function toAsciiLowerCase(codePoint: number): number
{
	return codePoint >= 65 && codePoint <= 90 ? codePoint + 32 : codePoint;
}
