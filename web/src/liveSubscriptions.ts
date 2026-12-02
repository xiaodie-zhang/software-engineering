import type { SubscriptionFilter } from './types';
import { EVENT_TYPE_LABEL } from './types';

export function describeFilter(filter: SubscriptionFilter): string {
  const types =
    filter.eventTypes.length > 0
      ? filter.eventTypes.map((t) => EVENT_TYPE_LABEL[t]).join('、')
      : '全部类型';
  const parts = [types];
  if (filter.driverNumber != null) parts.push(`车手 #${filter.driverNumber}`);
  if (filter.sessionKey != null) parts.push(`session ${filter.sessionKey}`);
  return parts.join(' · ');
}

export function isFilterCompatible(filter: SubscriptionFilter, sessionKey: number | null): boolean {
  return filter.sessionKey == null || filter.sessionKey === sessionKey;
}

export function deriveDisplayDriver(filters: SubscriptionFilter[]): number | null {
  for (const filter of filters) {
    if (filter.eventTypes.includes('telemetry') && filter.driverNumber != null) {
      return filter.driverNumber;
    }
  }
  return null;
}

export function displayDriverLabel(filters: SubscriptionFilter[]): string | null {
  const driver = deriveDisplayDriver(filters);
  if (driver != null) return `车手 #${driver}`;
  return filters.some((filter) => filter.eventTypes.includes('telemetry')) ? '全部车手' : null;
}
