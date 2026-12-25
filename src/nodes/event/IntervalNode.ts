import { EventNode } from '@gravitydock/types';
import type { InputDefinition, OutputDefinition, PropertyDefinition } from '@gravitydock/types';

export class IntervalNode extends EventNode {
    readonly typeId = 'time-interval';
    readonly displayName = 'Interval';
    readonly description = 'Emits the current ISO timestamp repeatedly at a configurable millisecond interval while enabled.';
    readonly category = { name: 'Time', accent: 'amber-400' as any };
    readonly visible = true;

    readonly inputs: InputDefinition[] = [];

    readonly outputs: OutputDefinition[] = [
        { name: 'Time', outputType: 'time:datetime' }
    ];

    readonly properties: PropertyDefinition[] = [
        { name: 'intervalMs', label: 'Interval (ms)', type: 'number' as const, defaultValue: 1000 },
        { name: 'enabled', label: 'Enabled', type: 'boolean' as const, defaultValue: true }
    ];

    private intervalIds: Map<string, ReturnType<typeof setInterval>> = new Map();
    private intervalSettings: Map<string, { intervalMs: number, enabled: boolean }> = new Map();
    static latestEvents: Map<string, { time: string }> = new Map();

    register(nodeId: string, emit: (nodeId: string) => void): void {
        IntervalNode.emitters.set(nodeId, emit);
    }

    unregister(nodeId: string): void {
        const intervalId = this.intervalIds.get(nodeId);
        if (intervalId) {
            clearInterval(intervalId);
            this.intervalIds.delete(nodeId);
        }
        this.intervalSettings.delete(nodeId);
        IntervalNode.latestEvents.delete(nodeId);
        IntervalNode.emitters.delete(nodeId);
    }

    async evaluate(inputs: Record<string, any>, properties: Record<string, any>): Promise<Record<string, any>> {
        const nodeId = properties['_nodeId'];
        const intervalMs = typeof properties['intervalMs'] === 'number' ? properties['intervalMs'] : 1000;
        const enabled = properties['enabled'] !== false && properties['_action'] !== 'unregister';

        if (!nodeId) return {};

        const currentSettings = this.intervalSettings.get(nodeId);
        const settingsChanged = !currentSettings || currentSettings.intervalMs !== intervalMs || currentSettings.enabled !== enabled;

        if (settingsChanged) {
            const existingInterval = this.intervalIds.get(nodeId);
            if (existingInterval) {
                clearInterval(existingInterval);
                this.intervalIds.delete(nodeId);
            }

            this.intervalSettings.set(nodeId, { intervalMs, enabled });
            IntervalNode.latestEvents.delete(nodeId);

            if (enabled) {
                const intervalId = setInterval(() => {
                    const time = new Date().toISOString();
                    IntervalNode.latestEvents.set(nodeId, { time });
                    
                    if (typeof (globalThis as any).gravityDock !== 'undefined' && (globalThis as any).gravityDock.emitEvent) {
                        (globalThis as any).gravityDock.emitEvent(nodeId);
                    } else {
                        const emit = IntervalNode.emitters.get(nodeId);
                        if (emit) emit(nodeId);
                    }
                }, intervalMs);
                this.intervalIds.set(nodeId, intervalId);
            }
        }

        const latestEvent = IntervalNode.latestEvents.get(nodeId);
        IntervalNode.latestEvents.delete(nodeId);
        return {
            'Time': latestEvent ? latestEvent.time : new Date().toISOString()
        };
    }

    static emitters: Map<string, (nodeId: string) => void> = new Map();
}
