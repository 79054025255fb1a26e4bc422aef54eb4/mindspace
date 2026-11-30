import React, { useContext } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { PagerContext } from '../store';

/**
 * A panel over a brain (selected image, room size…) where a slip of the finger must never
 * change page. A gesture that never activates but that the pages are told to wait for: as long
 * as the finger is on the panel, the pages stay put. Buttons and sliders inside work as usual.
 */
export function PagerShield({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { gesture: pager } = useContext(PagerContext);
  const shield = usePanGesture({
    runOnJS: true,
    disableReanimated: true,
    manualActivation: true,
    block: pager,
  });
  return (
    <GestureDetector gesture={shield}>
      <View style={style} collapsable={false}>
        {children}
      </View>
    </GestureDetector>
  );
}
