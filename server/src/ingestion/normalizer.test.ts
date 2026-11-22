import { describe, expect, it } from 'vitest';
import {
  normalizeCarData,
  normalizeLap,
  normalizeLocation,
  normalizePit,
  normalizePosition,
  normalizeRaceControl,
  normalizeWeather,
  parseOpenF1Date,
} from './normalizer.js';

describe('parseOpenF1Date', () => {
  it('解析标准 ISO 时间', () => {
    expect(parseOpenF1Date('2024-05-24T11:30:00+00:00')).toBe(Date.UTC(2024, 4, 24, 11, 30, 0));
  });

  it('微秒精度被截断为毫秒', () => {
    expect(parseOpenF1Date('2024-05-24T11:30:00.123456+00:00')).toBe(
      Date.UTC(2024, 4, 24, 11, 30, 0, 123),
    );
  });

  it('非法日期抛错', () => {
    expect(() => parseOpenF1Date('not-a-date')).toThrow();
  });
});

describe('normalizeCarData', () => {
  it('把 car_data 行映射为 telemetry 事件，n_gear→gear', () => {
    const ev = normalizeCarData({
      session_key: 9159,
      meeting_key: 1236,
      driver_number: 1,
      date: '2024-05-24T11:30:00.000000+00:00',
      speed: 250,
      throttle: 100,
      brake: 0,
      rpm: 11000,
      n_gear: 5,
      drs: 8,
    });
    expect(ev.type).toBe('telemetry');
    expect(ev.sessionKey).toBe(9159);
    expect(ev.meetingKey).toBe(1236);
    expect(ev.driverNumber).toBe(1);
    expect(ev.timestamp).toBe(Date.UTC(2024, 4, 24, 11, 30, 0));
    expect(ev.data).toMatchObject({ speed: 250, throttle: 100, brake: 0, rpm: 11000, gear: 5, drs: 8 });
  });
});

describe('normalizeLocation', () => {
  it('映射 x/y/z 到 location 事件', () => {
    const ev = normalizeLocation({
      session_key: 9159,
      meeting_key: 1236,
      driver_number: 1,
      date: '2024-05-24T11:30:00.000000+00:00',
      x: 100,
      y: 200,
      z: 10,
    });
    expect(ev.type).toBe('location');
    expect(ev.data).toMatchObject({ x: 100, y: 200, z: 10 });
  });
});

describe('normalizeLap', () => {
  it('映射圈速与三个分段', () => {
    const ev = normalizeLap({
      session_key: 9159,
      meeting_key: 1236,
      driver_number: 1,
      lap_number: 5,
      date_start: '2024-05-24T11:30:00.000000+00:00',
      lap_duration: 92.5,
      duration_sector_1: 30.1,
      duration_sector_2: 28.4,
      duration_sector_3: 34.0,
    });
    expect(ev.type).toBe('lap');
    expect(ev.data).toMatchObject({
      lapNumber: 5,
      lapDuration: 92.5,
      sector1: 30.1,
      sector2: 28.4,
      sector3: 34.0,
    });
  });
});

describe('normalizePosition', () => {
  it('映射排名', () => {
    const ev = normalizePosition({
      session_key: 9159,
      meeting_key: 1236,
      driver_number: 1,
      date: '2024-05-24T11:30:00.000000+00:00',
      position: 3,
    });
    expect(ev.type).toBe('position');
    expect(ev.data).toMatchObject({ position: 3 });
  });
});

describe('normalizePit', () => {
  it('映射进站（优先 stop_duration）', () => {
    const ev = normalizePit({
      session_key: 9159,
      meeting_key: 1236,
      driver_number: 1,
      date: '2024-05-24T11:30:00.000000+00:00',
      lap_number: 10,
      stop_duration: 2.7,
      pit_duration: 3.1,
    });
    expect(ev.type).toBe('pit');
    expect(ev.data).toMatchObject({ lapNumber: 10, duration: 2.7 });
  });
});

describe('normalizeWeather', () => {
  it('映射天气，车手为 null', () => {
    const ev = normalizeWeather({
      session_key: 9159,
      meeting_key: 1236,
      date: '2024-05-24T11:30:00.000000+00:00',
      air_temperature: 22.5,
      track_temperature: 30.1,
      humidity: 55,
      wind_speed: 3.2,
      rainfall: 0,
    });
    expect(ev.type).toBe('weather');
    expect(ev.driverNumber).toBeNull();
    expect(ev.data).toMatchObject({
      airTemperature: 22.5,
      trackTemperature: 30.1,
      humidity: 55,
      wind: 3.2,
      rainfall: 0,
    });
  });
});

describe('normalizeRaceControl', () => {
  it('映射赛事控制事件（红旗），车手可为 null', () => {
    const ev = normalizeRaceControl({
      session_key: 9159,
      meeting_key: 1236,
      date: '2024-05-24T11:30:00.000000+00:00',
      category: 'Flag',
      flag: 'RED',
      message: 'RED FLAG',
      driver_number: null,
      lap_number: 20,
    });
    expect(ev.type).toBe('race_control');
    expect(ev.driverNumber).toBeNull();
    expect(ev.data).toMatchObject({ category: 'Flag', flag: 'RED', message: 'RED FLAG', lapNumber: 20 });
  });

  it('带车手的赛事控制事件保留车手编号', () => {
    const ev = normalizeRaceControl({
      session_key: 9159,
      meeting_key: 1236,
      date: '2024-05-24T11:30:00.000000+00:00',
      category: 'SafetyCar',
      flag: 'YELLOW',
      message: 'SAFETY CAR',
      driver_number: 1,
      lap_number: 5,
    });
    expect(ev.driverNumber).toBe(1);
    expect(ev.data).toMatchObject({ category: 'SafetyCar', flag: 'YELLOW' });
  });
});
