import React, { forwardRef } from 'react';
import {
  Dimensions as NativeDimensions,
  Platform as NativePlatform,
  Pressable as NativePressable,
  ScrollView as NativeScrollView,
  StyleSheet,
  Text as NativeText,
  TextInput as NativeTextInput,
  useWindowDimensions as useNativeWindowDimensions,
  View as NativeView,
} from 'react-native';
import { LinearGradient as NativeGradient } from 'expo-linear-gradient';
import { useTheme, themeStyle, themeColor } from './theme';
// React Native exposes lazy native-module getters. A wildcard import/export
// can evaluate unused platform modules and crash Expo Go before App mounts.
// Keep this list explicit and limited to the APIs used by the application.
export {
  ActivityIndicator, Alert, Animated, AppState, BackHandler, Easing, FlatList,
  Image, Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, Share,
  StyleSheet, Switch,
} from 'react-native';
const map = (style, dark) => themeStyle(StyleSheet.flatten(style), dark);
export const View = forwardRef(function View({ style, ...props }, ref) {
  const { dark } = useTheme(); return <NativeView ref={ref} {...props} style={map(style,dark)} />;
});
export const Text = forwardRef(function Text({ style, ...props }, ref) {
  const { dark } = useTheme(); return <NativeText ref={ref} maxFontSizeMultiplier={1.5} {...props} style={map(style,dark)} />;
});
export const TextInput = forwardRef(function TextInput({ style, placeholderTextColor, ...props }, ref) {
  const { dark } = useTheme(); return <NativeTextInput ref={ref} {...props} placeholderTextColor={themeColor(placeholderTextColor ?? '#888',dark,'text')} selectionColor="#58b05c" style={[{ color: dark ? '#edf7ef' : '#1e1e1e' },map(style,dark)]} />;
});
export const Pressable = forwardRef(function Pressable({ style, ...props }, ref) {
  const { dark } = useTheme(); return <NativePressable ref={ref} {...props} style={typeof style==='function' ? state=>map(style(state),dark) : map(style,dark)} />;
});
export const ScrollView = forwardRef(function ScrollView({ style, contentContainerStyle, ...props }, ref) {
  const { dark } = useTheme(); return <NativeScrollView ref={ref} {...props} style={map(style,dark)} contentContainerStyle={map(contentContainerStyle,dark)} />;
});
export const LinearGradient = forwardRef(function LinearGradient({ colors, style, ...props }, ref) {
  const { dark } = useTheme(); return <NativeGradient ref={ref} {...props} style={map(style,dark)} colors={colors.map(c=>themeColor(c,dark))} />;
});
// Desktop web uses the browser viewport; preserve the native design width.
const windowSizeForPlatform = d => NativePlatform.OS === 'web' ? d : { ...d, width: Math.min(480,d.width) };
export const Dimensions = { ...NativeDimensions, get: key => { const d=NativeDimensions.get(key); return key === 'window' ? windowSizeForPlatform(d) : d; } };
export function useWindowDimensions() { return windowSizeForPlatform(useNativeWindowDimensions()); }
