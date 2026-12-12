import type { MessageKey } from './i18n/messages';
import type { TFunction } from './i18n/store';
import type { SubscriptionFilter } from './types';

export function describeFilter(filter: SubscriptionFilter, t: TFunction): string {
  const types =
    filter.eventTypes.length > 0
      ? filter.eventTypes
          .map((type) => t(`eventType.${type}` as MessageKey))
          .join(t('common.listSeparator'))
      : t('common.allTypes');
  const parts = [types];
  if (filter.driverNumber != null) parts.push(t('common.driverNumber', { n: filter.driverNumber }));
  if (filter.sessionKey != null) parts.push(t('common.session', { n: filter.sessionKey }));
  return parts.join(' · ');
}

export function isFilterCompatible(filter: SubscriptionFilter, sessionKey: number | null): boolean {
  return filter.sessionKey == null || filter.sessionKey === sessionKey;
}

export type SubscriptionMatchStatus = 'inactive' | 'active-matching' | 'active-not-matching';

/** 订阅在当前回放场次下的状态：未激活 / 激活且匹配 / 激活但不匹配。 */
export function subscriptionMatchStatus(
  filter: SubscriptionFilter,
  active: boolean,
  sessionKey: number | null,
): SubscriptionMatchStatus {
  if (!active) return 'inactive';
  return isFilterCompatible(filter, sessionKey) ? 'active-matching' : 'active-not-matching';
}

export function deriveDisplayDriver(filters: SubscriptionFilter[]): number | null {
  for (const filter of filters) {
    if (filter.eventTypes.includes('telemetry') && filter.driverNumber != null) {
      return filter.driverNumber;
    }
  }
  return null;
}

export function displayDriverLabel(filters: SubscriptionFilter[], t: TFunction): string | null {
  const driver = deriveDisplayDriver(filters);
  if (driver != null) return t('live.driverLabel', { n: driver });
  return filters.some((filter) => filter.eventTypes.includes('telemetry')) ? t('live.allDrivers') : null;
}
