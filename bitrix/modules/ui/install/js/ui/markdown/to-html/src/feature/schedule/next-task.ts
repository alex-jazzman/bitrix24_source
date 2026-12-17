/**
 * Resolves in a task of its own, so the page can paint and handle input before the work goes on.
 * Not setTimeout: a hidden tab throttles timer chains down to one per second or even per minute.
 */
export function nextTask(): Promise<void>
{
	return new Promise((resolve) => {
		const channel = new MessageChannel();
		channel.port1.onmessage = (): void => {
			channel.port1.close();
			resolve();
		};
		channel.port2.postMessage(null);
	});
}
