import React, { createContext, useContext, useMemo, useRef, useState } from 'react';
import {
  Animated,
  GestureResponderHandlers,
  PanResponder,
  StyleProp,
  View,
  ViewStyle,
} from 'react-native';

const DragCtx = createContext<GestureResponderHandlers | null>(null);

/** How far (px) or how fast (px/ms) a pull must go to close the sheet. */
const CLOSE_DISTANCE = 110;
const CLOSE_SPEED = 0.8;

/**
 * A bottom sheet you can pull down to close, like the ones in iOS. Wrap the sheet in it, and its
 * top (grip + title) in <SheetTop>: that part follows the finger downwards; released far or
 * fast enough, the sheet leaves and `onClose` runs, otherwise it springs back. The content below
 * (lists, maps, sliders) keeps its own gestures.
 */
export function DragSheet({
  onClose,
  style,
  children,
}: {
  onClose: () => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const [y] = useState(() => new Animated.Value(0));
  const close = useRef(onClose);
  close.current = onClose;
  const pan = useMemo(
    () =>
      PanResponder.create({
        // Only a clearly downward move takes over (a tap on the close button stays a tap).
        onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_, g) => y.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          if (g.dy > CLOSE_DISTANCE || g.vy > CLOSE_SPEED)
            Animated.timing(y, { toValue: 900, duration: 180, useNativeDriver: true }).start(() =>
              close.current()
            );
          else Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
        },
        onPanResponderTerminate: () =>
          Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start(),
      }),
    [y]
  );
  return (
    <Animated.View style={[style, { transform: [{ translateY: y }] }]}>
      <DragCtx.Provider value={pan.panHandlers}>{children}</DragCtx.Provider>
    </Animated.View>
  );
}

/** The part of a DragSheet you pull: put the grip and the title row in it. */
export function SheetTop({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const handlers = useContext(DragCtx);
  return (
    <View {...handlers} style={style}>
      {children}
    </View>
  );
}
