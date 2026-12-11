import React, { createContext, useContext } from 'react';
import { Dimensions, Platform } from 'react-native';

// Thiết kế Figma dùng khung iPhone 14 Plus rộng 428pt. z() quy đổi kích thước theo màn hình thật.
const { width } = Dimensions.get('window');
const scale = Math.min(width, 480) / 428;
export const z = n => Math.round(n * scale * 10) / 10;

export const C = {
  green: '#58b05c',
  greenDark: '#4c862d',
  greenDeep: '#2e7d32',
  greenNav: '#3c9440',
  greenText: '#255d28',
  greenLight: '#edf8e8',
  greenSoft: '#d9efde',
  greenPale: '#e8f5e9',
  lime: '#5f9e00',
  navy: '#1a3f76',
  blue: '#2d528b',
  white: '#ffffff',
  black: '#000000',
  text: '#1e1e1e',
  grey: '#7f7f7f',
  greyLight: '#dadada',
  red: '#e92030',
  yellow: '#facd49',
  bg: '#fdfdfd',
};

export const shadow = (y = 4, blur = 4, opacity = 0.25) => Platform.select({
  ios: { shadowColor: '#000', shadowOffset: { width: 0, height: y }, shadowOpacity: opacity, shadowRadius: blur / 2 },
  default: { elevation: Math.max(1, Math.round(blur / 1.5)) },
});

export const ThemeContext = createContext(false);
export const ThemeProvider = ({ dark, children }) => React.createElement(ThemeContext.Provider, { value: !!dark }, children);
export const useTheme = () => ({ dark: useContext(ThemeContext) });
function rgb(color) {
  if (typeof color !== 'string') return null;
  if (color === 'white') return [255,255,255,1];
  if (color === 'black') return [0,0,0,1];
  if (/^#[0-9a-f]{3}$/i.test(color)) return [...color.slice(1)].map(x => parseInt(x+x,16)).concat(1);
  if (/^#[0-9a-f]{6}$/i.test(color)) return [1,3,5].map(i => parseInt(color.slice(i,i+2),16)).concat(1);
  const m = /^rgba?\(([^)]+)\)$/.exec(color);
  if (m) { const parts=m[1].split(',').map(Number); return [parts[0],parts[1],parts[2],parts[3]??1]; }
  return null;
}
export function themeColor(color, dark, role = 'background') {
  if (!dark) return color;
  const c=rgb(color); if(!c) return color;
  const [r,g,b,a]=c; if(a < 0.65) return color;
  const lum=(r*.2126+g*.7152+b*.0722)/255;
  const spread=Math.max(r,g,b)-Math.min(r,g,b);
  if(role==='text') {
    if(lum < .25 && spread < 50) return '#edf7ef';
    if(lum < .5 && g>r*1.15 && g>b*1.1) return '#8cdb98';
    if(lum < .4 && b>r*1.2) return '#9fbee8';
    if(lum < .65 && spread < 35) return '#b4c4b8';
    return color;
  }
  if(role==='border') return lum > .65 ? '#415348' : color;
  if(lum > .9 && spread < 35) return '#18251e';
  if(lum > .7 && spread < 40) return '#24362b';
  if(lum > .68 && g>=r && g>b) return '#263e2b';
  if(lum > .75) return '#344132';
  return color;
}
export function themeStyle(style, dark, text = false) {
  if(!dark || !style) return style;
  if(Array.isArray(style)) return style.map(x => themeStyle(x,dark,text));
  if(typeof style !== 'object') return style;
  const result={...style};
  for(const key of Object.keys(result)) {
    if(key==='backgroundColor') result[key]=themeColor(result[key],dark);
    else if(key==='color') result[key]=themeColor(result[key],dark,'text');
    else if(key.includes('border') && key.endsWith('Color')) result[key]=themeColor(result[key],dark,'border');
  }
  return result;
}
