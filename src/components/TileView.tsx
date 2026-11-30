import React from 'react';
import { Image, StyleSheet, View, ViewStyle } from 'react-native';
import { colors } from '../theme';
import { formatRatio, Tile } from '../types';

/** Renders a tile with its crop (scale + offset) applied inside a fixed-ratio frame. */
export function TileView({ tile, width, style }: { tile: Tile; width: number; style?: ViewStyle }) {
  const height = width / formatRatio[tile.format];
  return (
    <View style={[styles.frame, { width, height }, style]}>
      <Image
        source={{ uri: tile.uri }}
        resizeMode="cover"
        style={[
          StyleSheet.absoluteFill,
          {
            transform: [
              { translateX: tile.x * width },
              { translateY: tile.y * height },
              { scale: tile.scale },
            ],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', backgroundColor: colors.line, borderRadius: 6 },
});
