import { cityCoordinatesMap } from './geo';
import { ApiClient } from '../api/client';

export interface AgroWeatherInfo {
  temperature: number;
  humidity: number;
  condition: string;
  rainChance: number;
  windSpeedKmh?: number;
  severeAlert?: string | null;
  advisory: string;
  harvestWindow: string;
  source?: string;
  provider?: string;
  disclaimer?: string;
  cachedAt?: string;
}

export const fetchAgroWeather = async (city: string, location?: { lat: number; lng: number } | null): Promise<AgroWeatherInfo | null> => {
  try {
    const coords = location ?? cityCoordinatesMap[city];
    if (!coords) return null;
    const data = await ApiClient.getAgroWeather(city, coords?.lat, coords?.lng);
    if (Number.isFinite(data?.temperature) && !['safe_fallback', 'offline_fallback'].includes(data.source)) {
      return data;
    }
  } catch (error) {
    console.warn('Weather unavailable', error);
  }
  return null;
};
