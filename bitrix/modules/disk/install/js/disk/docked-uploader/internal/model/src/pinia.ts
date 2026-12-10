import { type Pinia } from 'ui.vue3.pinia';

/**
 * The Pinia instance the widget owns.
 *
 * Pinia resolves a no-argument `useStore()` outside a component to the ACTIVE instance,
 * and the active one is page-global: every `app.use(pinia)` re-points it, so a foreign
 * Vue 3 app mounted after the widget would hand the widget's non-component code (pull,
 * transport, ownership, announcer, the enqueue chain) a foreign store. Binding the store
 * accessors to the instance the application registers here keeps them on our own store
 * whoever mounts later; an explicit argument still wins over the binding, which is what
 * the unit tests and Restore.run(pinia) rely on.
 */
let widgetPinia: Pinia | null = null;

export function setWidgetPinia(pinia: Pinia | null): void
{
	widgetPinia = pinia;
}

export function getWidgetPinia(): Pinia | null
{
	return widgetPinia;
}
