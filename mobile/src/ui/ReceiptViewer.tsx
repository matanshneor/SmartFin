/**
 * A receipt, shown inside the app on a dark screen (the site's
 * `receipt-viewer.js`): two fingers zoom in, the ✕ closes.
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line } from 'react-native-svg';

import { T } from './T';

/** `loading`: the address is on its way. `error`: a sentence to say instead of the image. */
export type ReceiptState = { kind: 'loading' } | { kind: 'ready'; url: string } | { kind: 'error'; message: string };

export function ReceiptViewer({
  state, failedText, onRetry, onClose,
}: {
  state: ReceiptState | null;
  /** What to say when the address arrived and the image itself did not load. */
  failedText: string;
  onRetry: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [broken, setBroken] = useState(false);
  const url = state?.kind === 'ready' ? state.url : '';
  useEffect(() => setBroken(false), [url]);

  const message = state?.kind === 'error' ? state.message : broken ? failedText : '';

  return (
    <Modal visible={state !== null} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View accessibilityViewIsModal accessibilityLabel="קבלה" style={{ flex: 1, direction: 'rtl', backgroundColor: '#0B0906' }}>
        {state?.kind === 'loading' ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color="#FFFFFF" accessibilityLabel="טוען" />
          </View>
        ) : message ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 18 }}>
            <T center weight="medium" accessibilityRole="alert" style={{ color: '#FFFFFF', fontSize: 16 }}>{message}</T>
            <Pressable
              accessibilityRole="button" onPress={onRetry}
              style={({ pressed }) => ({
                minHeight: 46, paddingHorizontal: 22, borderRadius: 23, justifyContent: 'center',
                borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.5)', opacity: pressed ? 0.6 : 1,
              })}>
              <T weight="semibold" style={{ color: '#FFFFFF', fontSize: 15 }}>לנסות שוב</T>
            </Pressable>
          </View>
        ) : url ? (
          // The scroll view is what zooms: the image stays one plain image.
          // Left to right, whatever the screen's direction: zoomed in from
          // the other side, the picture was scrolled out of sight
          <ScrollView
            maximumZoomScale={4} minimumZoomScale={1} bouncesZoom
            showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false}
            style={{ direction: 'ltr' }} contentContainerStyle={{ width, height }}>
            <Image
              accessibilityLabel="הקבלה המצורפת"
              source={{ uri: url }} resizeMode="contain" onError={() => setBroken(true)}
              style={{ width, height }}
            />
          </ScrollView>
        ) : null}

        <Pressable
          accessibilityRole="button" accessibilityLabel="סגירה" onPress={onClose} hitSlop={8}
          style={({ pressed }) => ({
            position: 'absolute', top: insets.top + 8, end: 16, width: 44, height: 44, borderRadius: 22,
            alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0, 0, 0, 0.55)',
            borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.25)', opacity: pressed ? 0.6 : 1,
          })}>
          <Svg width={18} height={18} viewBox="0 0 24 24" stroke="#FFFFFF" strokeWidth={2.5} strokeLinecap="round">
            <Line x1="6" y1="6" x2="18" y2="18" />
            <Line x1="18" y1="6" x2="6" y2="18" />
          </Svg>
        </Pressable>
      </View>
    </Modal>
  );
}
