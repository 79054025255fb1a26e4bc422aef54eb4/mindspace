import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';
import { keepInside, PLACE_RADIUS_M } from '../place';
import { accent } from '../theme';
import { PlaceRadar } from './PlaceRadar';

export type LatLon = { lat: number; lon: number };
export type PlaceMapProps = {
  /** Where you are (low accuracy, never saved): the circle's center. */
  center: LatLon;
  /** The point you are choosing (always inside the circle). */
  value: LatLon;
  /** `spot`: the name of the place when one was touched on the map (a café, a monument). */
  onChange: (p: LatLon, spot?: string) => void;
  /** False until you put the pin yourself (it is never put on your position for you). */
  showPin?: boolean;
  height: number;
  width: number;
};

/**
 * A real map (Apple Maps on iPhone, Google Maps on Android) around you: the 5 km circle and a
 * pin you drag, or touch the map to put it there. The pin can never leave the circle.
 */
export function PlaceMap(props: PlaceMapProps) {
  const { center, value, onChange, showPin = true, height, width } = props;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  // A map that has not shown anything after a few seconds (no network, no map service…): the
  // radar takes over, so a point can always be chosen.
  useEffect(() => {
    if (ready) return;
    const t = setTimeout(() => setFailed(true), 4000);
    return () => clearTimeout(t);
  }, [ready]);
  if (failed && !ready) return <PlaceRadar {...props} />;
  // Wide enough to show the whole circle with a margin.
  const latDelta = (PLACE_RADIUS_M * 2.6) / 110_574;
  const lonDelta = latDelta / Math.max(0.2, Math.cos((center.lat * Math.PI) / 180));
  const set = (c: { latitude: number; longitude: number }, spot?: string) => {
    const p = { lat: c.latitude, lon: c.longitude };
    const inside = keepInside(center, p);
    // A place outside the circle: the pin stops at the edge, so it is not that place any more.
    onChange(inside, inside === p ? spot : undefined);
  };
  return (
    <MapView
      // An explicit size: a map created with a width of 0 can stay blank.
      style={[styles.map, { height, width }]}
      onMapReady={() => setReady(true)}
      initialRegion={{
        latitude: center.lat,
        longitude: center.lon,
        latitudeDelta: latDelta,
        longitudeDelta: lonDelta,
      }}
      showsUserLocation={false}
      // Places help choose a spot that means something (a café, a park, a monument).
      showsPointsOfInterests
      rotateEnabled={false}
      pitchEnabled={false}
      onPress={(e) => set(e.nativeEvent.coordinate)}
      // A place touched on the map: the pin goes there and takes its name.
      onPoiClick={(e) =>
        set(e.nativeEvent.coordinate, e.nativeEvent.name?.split('\n')[0].trim() || undefined)
      }
    >
      <Circle
        center={{ latitude: center.lat, longitude: center.lon }}
        radius={PLACE_RADIUS_M}
        strokeColor={accent}
        strokeWidth={2}
        fillColor="rgba(91,124,255,0.10)"
      />
      {showPin && (
        <Marker
          coordinate={{ latitude: value.lat, longitude: value.lon }}
          draggable
          pinColor={accent}
          onDragEnd={(e) => set(e.nativeEvent.coordinate)}
        />
      )}
    </MapView>
  );
}

const styles = StyleSheet.create({ map: { alignSelf: 'center', borderRadius: 18 } });
