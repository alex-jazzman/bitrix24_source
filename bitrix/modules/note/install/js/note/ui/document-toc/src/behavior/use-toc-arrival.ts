import { onBeforeUnmount, ref, watch, type Ref } from 'ui.vue3';

/**
 * Whether a popup of the rail may move to its new place, rather than be put there. One that comes into view is put
 * in its place at once and only fades in: it moves only from a place it was seen in. The move is let in two frames
 * after it is shown, once its first place has been drawn.
 */
export function useTocArrival(shown: Ref<boolean>): Ref<boolean>
{
	const moving = ref(false);
	let frame = 0;
	const cancel = (): void => {
		window.cancelAnimationFrame(frame);
	};

	watch(shown, (value: boolean) => {
		cancel();
		moving.value = false;
		if (value)
		{
			frame = window.requestAnimationFrame(() => {
				frame = window.requestAnimationFrame(() => {
					moving.value = shown.value;
				});
			});
		}
	}, { immediate: true });
	onBeforeUnmount(cancel);

	return moving;
}
