import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, View } from '../primitives';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Screen already renders the top safe area. Header, transcript and composer
// remain inside this single avoiding view; the offset is only that top inset.
// Android uses resize, never pan, so padding is not combined with window panning.
export function ChatKeyboardFrame({ children }) {
  const insets = useSafeAreaInsets();
  const frame = useRef(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [webHeight, setWebHeight] = useState(null);
  useEffect(() => {
    if (Platform.OS === 'web') {
      const viewport = globalThis.window?.visualViewport;
      if (!viewport) return undefined;
      let active = true;
      const update = () => {
        const typing = ['INPUT', 'TEXTAREA'].includes(globalThis.document?.activeElement?.tagName);
        const covered = typing && window.innerHeight - viewport.height > 80;
        setKeyboardVisible(covered);
        if (!covered) { setWebHeight(null); return; }
        frame.current?.measureInWindow?.((_x, top) => {
          if (active) setWebHeight(Math.max(120, viewport.height + viewport.offsetTop - top));
        });
      };
      viewport.addEventListener('resize', update); viewport.addEventListener('scroll', update);
      document.addEventListener('focusin', update); document.addEventListener('focusout', update);
      update();
      return () => {
        active = false;
        viewport.removeEventListener('resize', update); viewport.removeEventListener('scroll', update);
        document.removeEventListener('focusin', update); document.removeEventListener('focusout', update);
      };
    }
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return <View
    ref={frame}
    testID="friend-chat-keyboard-frame"
    style={[{ flex: 1, minHeight: 0 }, webHeight != null && { flex: 0, height: webHeight }]}
  ><KeyboardAvoidingView
    behavior={Platform.OS === 'web' ? undefined : 'padding'}
    keyboardVerticalOffset={insets.top}
    style={{ flex: 1, minHeight: 0 }}
  >
    <View style={{ flex: 1, minHeight: 0, paddingBottom: keyboardVisible ? 0 : insets.bottom }}>{children}</View>
  </KeyboardAvoidingView></View>;
}
