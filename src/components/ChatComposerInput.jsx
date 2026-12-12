import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Platform, TextInput } from '../primitives';
import { z } from '../theme';

export function ChatComposerInput({ value = '', style, onContentSizeChange, onLayout, ...props }) {
  const input = useRef(null);
  const minimum = z(42), maximum = z(108);
  const [height, setHeight] = useState(minimum);
  const clamp = value => Math.min(maximum, Math.max(minimum, Math.ceil(value)));
  const measureWeb = () => {
    if (Platform.OS !== 'web') return;
    const node = input.current;
    if (!node?.style || typeof node.scrollHeight !== 'number') return;
    const previousScroll = node.scrollTop;
    // Reset first so deleting text also shrinks a previously tall textarea.
    node.style.height = 'auto';
    const contentHeight = node.scrollHeight;
    const next = clamp(contentHeight);
    node.style.height = `${next}px`;
    node.scrollTop = contentHeight <= maximum ? 0
      : node.selectionEnd === node.value.length ? contentHeight : previousScroll;
    setHeight(current => current === next ? current : next);
  };
  useLayoutEffect(() => {
    if (Platform.OS === 'web') measureWeb();
    else if (!value) setHeight(minimum);
  }, [value, minimum, maximum]);
  useEffect(() => {
    if (Platform.OS !== 'web' || !input.current || typeof ResizeObserver === 'undefined') return undefined;
    let width = input.current.clientWidth;
    const observer = new ResizeObserver(entries => {
      const nextWidth = entries[0]?.target?.clientWidth;
      if (nextWidth != null && nextWidth !== width) { width = nextWidth; measureWeb(); }
    });
    observer.observe(input.current);
    return () => observer.disconnect();
  }, [minimum, maximum]);
  return <TextInput
    {...props}
    ref={input}
    value={value}
    multiline
    {...(Platform.OS === 'web' ? {} : { scrollEnabled: height >= maximum })}
    style={[style, { height, minHeight: minimum, maxHeight: maximum, lineHeight: z(20), textAlignVertical: 'top' }]}
    onContentSizeChange={event => {
      if (Platform.OS !== 'web') {
        const next = clamp(event.nativeEvent.contentSize.height);
        setHeight(current => current === next ? current : next);
      }
      onContentSizeChange?.(event);
    }}
    onLayout={event => { measureWeb(); onLayout?.(event); }}
  />;
}
