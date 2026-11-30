import React from 'react';
import { StyleSheet } from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';
import { keepInside, PLACE_RADIUS_M } from '../place';
import { accent } from '../theme';

export type LatLon = { lat: number; lon: number };
export type PlaceMapProps = {
  /** Where you are (low accuracy, never saved): the circle's center. */
  center: LatLon;
  /** The point you are choosing (always inside the circle). */
  value: LatLon;
  onChange: (p: LatLon) => void;
  height: number;
};

/**
 * A real map (Apple Maps on iPhone, Google Maps on Android) around you: the 5 km circle and a
 * pin you drag, or touch the map to put it there. The pin can never leave the circle.
 */
export function PlaceMap({ center, value, onChange, height }: PlaceMapProps) {
  // Wide enough to show the whole circle with a margin.
  const latDelta = (PLACE_RADIUS_M * 2.6) / 110_574;
  const lonDelta = latDelta / Math.max(0.2, Math.cos((center.lat * Math.PI) / 180));
  const set = (c: { latitude: number; longitude: number }) =>
    onChange(keepInside(center, { lat: c.latitude, lon: c.longitude }));
  return (
    <MapView
      style={[styles.map, { height }]}
      initialRegion={{
        latitude: center.lat,
        longitude: center.lon,
        latitudeDelta: latDelta,
        longitudeDelta: lonDelta,
      }}
      showsUserLocation={false}
      showsPointsOfInterests={false}
      rotateEnabled={false}
      pitchEnabled={false}
      onPress={(e) => set(e.nativeEvent.coordinate)}
    >
      <Circle
        center={{ latitude: center.lat, longitude: center.lon }}
        radius={PLACE_RADIUS_M}
        strokeColor={accent}
        strokeWidth={2}
        fillColor="rgba(91,124,255,0.10)"
      />
      <Marker
        coordinate={{ latitude: value.lat, longitude: value.lon }}
        draggable
        pinColor={accent}
        onDragEnd={(e) => set(e.nativeEvent.coordinate)}
      />
    </MapView>
  );
}

const styles = StyleSheet.create({ map: { alignSelf: 'stretch', borderRadius: 18 } });
