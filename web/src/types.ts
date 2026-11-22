export type Role = 'fan' | 'developer';

export const ROLE_LABEL: Record<Role, string> = {
  fan: '普通用户',
  developer: '开发者',
};

export type EventType =
  | 'telemetry'
  | 'location'
  | 'lap'
  | 'position'
  | 'pit'
  | 'weather'
  | 'race_control';

export const ALL_EVENT_TYPES: EventType[] = [
  'telemetry',
  'location',
  'lap',
  'position',
  'pit',
  'weather',
  'race_control',
];

export const EVENT_TYPE_LABEL: Record<EventType, string> = {
  telemetry: '遥测',
  location: '位置',
  lap: '圈速',
  position: '排名',
  pit: '进站',
  weather: '天气',
  race_control: '赛事事件',
};

export interface SubscriptionFilter {
  eventTypes: EventType[];
  sessionKey?: number;
  meetingKey?: number;
  driverNumber?: number;
}

export interface Subscription {
  id: string;
  label?: string | null;
  filter: SubscriptionFilter;
  createdAt: number;
}

export interface RaceEvent {
  type: EventType;
  sessionKey: number;
  meetingKey: number;
  driverNumber: number | null;
  timestamp: number;
  data: Record<string, number | string | null>;
}

export interface Session {
  session_key: number;
  meeting_key: number;
  session_type: string;
  session_name: string;
  country_name: string;
  circuit_short_name: string;
  date_start: string;
  year: number;
}

export interface Driver {
  driver_number: number;
  full_name: string;
  name_acronym: string;
  team_name: string;
  team_colour: string;
}

export interface Lap {
  session_key: number;
  driver_number: number;
  lap_number: number;
  ts: number;
  lap_duration: number | null;
  sector1: number | null;
  sector2: number | null;
  sector3: number | null;
}
