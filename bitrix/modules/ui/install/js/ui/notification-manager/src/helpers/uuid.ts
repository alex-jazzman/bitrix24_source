export default class Uuid
{
	static getV4(): string
	{
		return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replaceAll(/[xy]/g, (char: string): string => {
			const random = Math.trunc(Math.random() * 16);
			const value = char === 'x' ? random : ((random % 4) + 8);

			return value.toString(16);
		});
	}
}
