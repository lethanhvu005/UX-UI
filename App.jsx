import React, { useEffect, useRef, useState } from 'react';
import { Platform, View } from './src/primitives';
import { ThemeProvider, useTheme } from './src/theme';
import { Btn, Screen, Txt } from './src/ui';
import * as SystemNotifications from 'expo-notifications';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavProvider, StoreProvider, useNav, useStore } from './src/nav';
import { Splash, Onboarding } from './src/screens/Onboarding';
import { Auth, ForgotPassword, ChangePassword } from './src/screens/Auth';
import { Home } from './src/screens/Home';
import { Category } from './src/screens/Category';
import { Chatbot } from './src/screens/Chatbot';
import { Stats } from './src/screens/Stats';
import { Activity, ActivityList, Favorites } from './src/screens/Activity';
import { News, NewsDetail, SavedArticles } from './src/screens/News';
import { MapScreen } from './src/screens/MapScreen';
import { AdminScreen } from './src/screens/Admin';
import { Camera, ScanIntro, ScanResult } from './src/screens/Scan';
import { Handbook, HandbookAll, HandbookItem, HandbookList, WasteGroup } from './src/screens/Handbook';
import { Convert, Gifts, History, Rewards } from './src/screens/Rewards';
import { MyGifts } from './src/screens/MyGifts';
import { LoginHistory, PasscodeSettings, UnlockScreen, Achievements, Chat, CommunityNotifications, EditProfile, Messages, Notifications, Profile, Settings } from './src/screens/Profile';
import { Community, CreatePost } from './src/screens/Community';
import { GameLoading, GameLobby, GamePlay, GameXO, GameDuck, GameSchedule, Games } from './src/screens/Games';

// GreenSteps — prototype based on the design assets in this project. Live Figma parity is not yet verified.
const ROUTES = {
  splash: Splash,
  onboarding: Onboarding,
  login: () => <Auth mode="login" />,
  register: () => <Auth mode="register" />,
  forgotPassword: ForgotPassword,
  changePassword: ChangePassword,
  loginHistory: LoginHistory,
  passcodeSettings: PasscodeSettings,
  home: Home,
  activities: ActivityList,
  savedArticles: SavedArticles,
  myGifts: MyGifts,
  gameXO: GameXO,
  gameDuck: GameDuck,
  gameSchedule: GameSchedule,
  category: Category,
  chatbot: Chatbot,
  stats: Stats,
  activity: Activity,
  favorites: Favorites,
  news: News,
  newsDetail: NewsDetail,
  map: MapScreen,
  scan: ScanIntro,
  camera: Camera,
  scanResult: ScanResult,
  handbook: Handbook,
  handbookAll: HandbookAll,
  handbookList: HandbookList,
  handbookItem: HandbookItem,
  wasteGroup: WasteGroup,
  rewards: Rewards,
  convert: Convert,
  gifts: Gifts,
  history: History,
  profile: Profile,
  settings: Settings,
  admin: AdminScreen,
  editProfile: EditProfile,
  achievements: Achievements,
  notifications: Notifications,
  communityNotifications: CommunityNotifications,
  messages: Messages,
  chat: Chat,
  community: Community,
  createPost: CreatePost,
  games: Games,
  gameLoading: GameLoading,
  gameLobby: GameLobby,
  gamePlay: GamePlay,
};


const PUBLIC = ['splash', 'onboarding', 'login', 'register', 'forgotPassword'];
function Router() {
  const nav = useNav(); const store=useStore();
  useEffect(() => {
    if (!store.sessionKind && !PUBLIC.includes(nav.route.name)) nav.reset('login');
  }, [store.sessionKind, nav.route.name]);
  const [pendingNotification,setPendingNotification]=useState(null);
  const delivered=useRef(null);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let mounted=true;
    const open=response=>{if(mounted)setPendingNotification(response);};
    SystemNotifications.getLastNotificationResponseAsync().then(open).catch(()=>{});
    const subscription=SystemNotifications.addNotificationResponseReceivedListener(open);
    return ()=>{mounted=false;subscription.remove();};
  },[]);
  useEffect(()=>{
    const request=pendingNotification?.notification?.request;
    const data=request?.content?.data;
    if(!store.sessionKind||store.locked||PUBLIC.includes(nav.route.name)||!request?.identifier||delivered.current===request.identifier) return;
    if(data?.route&&ROUTES[data.route]&&!PUBLIC.includes(data.route)) {
      delivered.current=request.identifier;setPendingNotification(null);nav.go(data.route,data.params??{});
      SystemNotifications.clearLastNotificationResponseAsync().catch(()=>{});
    }
  },[pendingNotification,store.sessionKind,store.locked,nav.route.name]);
  const Page=ROUTES[nav.route.name];
  if(store.locked && store.sessionKind==='account') return <UnlockScreen/>;
  if(!Page) return <Screen nav={false}><View style={{flex:1,justifyContent:'center',padding:30}}><Txt s={22} w="700" center>Màn hình không còn khả dụng</Txt><Btn title="Về trang chủ" onPress={()=>nav.reset(store.sessionKind?'home':'login')} style={{marginTop:20}}/></View></Screen>;
  return <View style={{flex:1}}><Page key={nav.route.id}/>{!!store.storageError&&<View accessibilityLiveRegion="assertive" style={{position:'absolute',top:0,left:10,right:10,padding:12,backgroundColor:'#ffe4cb',borderRadius:12,zIndex:99}}><Txt s={12} c="#6d3900">{store.storageError}</Txt><Btn title="Thử lưu lại" onPress={store.retrySave} h={32} s={12} style={{marginTop:6}}/></View>}</View>;
}
function Shell(){
  const store=useStore();
  return <ThemeProvider dark={store.settings.dark}><View style={{flex:1,width:'100%',...(Platform.OS === 'web' ? { minWidth: 0 } : { maxWidth: 480 }),alignSelf:'center',backgroundColor:store.settings.dark?'#101b14':'#fff'}}><NavProvider initial="splash"><Router/></NavProvider></View></ThemeProvider>;
}
class AppBoundary extends React.Component {
  state={error:null,key:0};
  static getDerivedStateFromError(error){return {error};}
  componentDidCatch(error){console.error('GreenSteps screen error:',error);}
  render(){if(this.state.error)return <View style={{flex:1,padding:30,justifyContent:'center',backgroundColor:'#f3f9ef'}}><Txt s={23} w="700" center>Chưa mở được màn hình</Txt><Txt s={14} center style={{marginVertical:18}}>Dữ liệu đã lưu vẫn được giữ lại. Hãy thử mở lại ứng dụng.</Txt><Btn title="Mở lại" onPress={()=>this.setState(s=>({error:null,key:s.key+1}))}/></View>;return <React.Fragment key={this.state.key}>{this.props.children}</React.Fragment>;}
}
export default function App(){
  return <SafeAreaProvider><AppBoundary><StoreProvider><Shell/></StoreProvider></AppBoundary></SafeAreaProvider>;
}
