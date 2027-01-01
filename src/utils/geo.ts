export interface Coordinates {
  lat: number;
  lng: number;
}

export const cityCoordinatesMap: Record<string, Coordinates> = {
  'Delhi NCR': { lat: 28.6139, lng: 77.209 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Gurugram: { lat: 28.4595, lng: 77.0266 },
  Noida: { lat: 28.5355, lng: 77.391 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Chandigarh: { lat: 30.7333, lng: 76.7794 },
  Karnal: { lat: 29.6857, lng: 76.9905 },
  Lucknow: { lat: 26.8467, lng: 80.9462 },
  Jaipur: { lat: 26.9124, lng: 75.7873 },
  Ahmedabad: { lat: 23.0225, lng: 72.5714 },
  Pune: { lat: 18.5204, lng: 73.8567 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Dehradun: { lat: 30.3165, lng: 78.0322 },
  Rishikesh: { lat: 30.0869, lng: 78.2676 },
  Haridwar: { lat: 29.9457, lng: 78.1642 },
  Mussoorie: { lat: 30.4598, lng: 78.0644 },
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
};

// Haversine formula to calculate distance in km between two GPS coordinates
export const calculateHaversineDistanceKm = (
  coord1: Coordinates,
  coord2: Coordinates
): number => {
  const R = 6371; // Earth radius in km
  const dLat = ((coord2.lat - coord1.lat) * Math.PI) / 180;
  const dLng = ((coord2.lng - coord1.lng) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((coord1.lat * Math.PI) / 180) *
      Math.cos((coord2.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c;

  return Math.round(distance * 10) / 10;
};
